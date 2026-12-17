const Store = require('../models/Store');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');

/**
 * Generate a URL-safe slug from a store name.
 * Appends a short random suffix to guarantee uniqueness without a DB round-trip.
 */
const generateSlug = (name) => {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
};

/**
 * Submit a new store application.
 */
const applyForStore = async ({ userId, user, body }) => {
  const { name, description, location, contactInfo, bankDetails, agreedToTerms } = body;

  if (!agreedToTerms) {
    const err = new Error('You must agree to the terms and conditions.');
    err.statusCode = 400;
    throw err;
  }

  if (user.storeId) {
    const err = new Error('You have already applied for or own a store.');
    err.statusCode = 409;
    throw err;
  }

  // Generate a unique slug
  let slug = generateSlug(name);
  let attempts = 0;
  while (await Store.exists({ slug })) {
    slug = generateSlug(name);
    if (++attempts > 5) {
      const err = new Error('Could not generate a unique store slug. Try a different name.');
      err.statusCode = 409;
      throw err;
    }
  }

  const store = await Store.create({
    ownerId: userId,
    name,
    slug,
    description,
    location,
    contactInfo,
    bankDetails,
    agreedToTerms,
    status: 'pending',
  });

  // Promote user role & link store
  await User.findByIdAndUpdate(userId, {
    role: 'store_owner',
    storeId: store._id,
  });

  return store;
};

/**
 * Get the store belonging to the currently authenticated user.
 */
const getMyStore = async (user) => {
  if (!user.storeId) {
    const err = new Error('No store found for this user.');
    err.statusCode = 404;
    throw err;
  }

  const store = await Store.findById(user.storeId);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }

  return store;
};

/**
 * Update editable fields of the authenticated user's own store.
 * Owners cannot change status, commissionRate, or stripe fields.
 */
const updateMyStore = async (user, updates) => {
  const store = await Store.findById(user.storeId);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }

  if (store.ownerId.toString() !== user._id.toString()) {
    const err = new Error('You are not the owner of this store.');
    err.statusCode = 403;
    throw err;
  }

  const allowedFields = [
    'name', 'description', 'logo', 'coverImage',
    'location', 'contactInfo', 'bankDetails', 'insuranceDocumentUrl',
  ];

  allowedFields.forEach((field) => {
    if (updates[field] !== undefined) {
      store[field] = updates[field];
    }
  });

  // Booking rules the vendor can change, inside platform limits.
  if (['flexible', 'moderate', 'strict'].includes(updates.cancellationPolicy)) {
    store.cancellationPolicy = updates.cancellationPolicy;
  }
  if (updates.responseWindowHours !== undefined) {
    store.responseWindowHours = Math.min(72, Math.max(1, Number(updates.responseWindowHours) || 12));
  }
  if (updates.paymentWindowHours !== undefined) {
    store.paymentWindowHours = Math.min(48, Math.max(1, Number(updates.paymentWindowHours) || 2));
  }

  // Re-generate slug if name changed
  if (updates.name && updates.name !== store.name) {
    let slug = generateSlug(updates.name);
    let attempts = 0;
    while (await Store.exists({ slug, _id: { $ne: store._id } })) {
      slug = generateSlug(updates.name);
      if (++attempts > 5) {
        const err = new Error('Could not generate a unique slug for the new name.');
        err.statusCode = 409;
        throw err;
      }
    }
    store.slug = slug;
  }

  await store.save();
  return store;
};

// ─── Admin-only operations ──────────────────────────────────────────────────

/**
 * List all stores with optional status filter and pagination.
 */
const listStores = async ({ status, page = 1, limit = 20 }) => {
  const filter = {};
  if (status) filter.status = status;

  const skip = (page - 1) * limit;

  const [stores, total] = await Promise.all([
    Store.find(filter)
      .populate('ownerId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Store.countDocuments(filter),
  ]);

  if (stores.length > 0) {
    const storeIds = stores.map((s) => s._id);
    const vehicleCounts = await Vehicle.aggregate([
      { $match: { storeId: { $in: storeIds } } },
      { $group: { _id: '$storeId', count: { $sum: 1 } } },
    ]);
    const countMap = {};
    vehicleCounts.forEach((vc) => {
      countMap[vc._id.toString()] = vc.count;
    });
    stores.forEach((s) => {
      s.vehicleCount = countMap[s._id.toString()] || 0;
    });
  }

  return { stores, total, page, totalPages: Math.ceil(total / limit) };
};

/**
 * Get a single store by ID (admin view — includes all fields).
 */
const getStoreById = async (id) => {
  const store = await Store.findById(id).populate('ownerId', 'name email phone');
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }
  return store;
};

/**
 * Approve a pending store application.
 */
const approveStore = async (id) => {
  const store = await Store.findById(id);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }
  if (store.status === 'approved') {
    const err = new Error('Store is already approved.');
    err.statusCode = 409;
    throw err;
  }

  store.status = 'approved';
  await store.save();
  return store;
};

/**
 * Reject a store application with an optional reason.
 */
const rejectStore = async (id, reason) => {
  const store = await Store.findById(id);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }

  store.status = 'rejected';
  await store.save();
  return { store, reason };
};

/**
 * Suspend an active/approved store.
 */
const suspendStore = async (id) => {
  const store = await Store.findById(id);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }

  store.status = 'suspended';
  await store.save();
  return store;
};

/**
 * Admin update — allows changing commission rate, status, and any field.
 */
const adminUpdateStore = async (id, updates) => {
  const store = await Store.findById(id);
  if (!store) {
    const err = new Error('Store not found.');
    err.statusCode = 404;
    throw err;
  }

  const allowedFields = [
    'name', 'description', 'logo', 'coverImage',
    'location', 'contactInfo', 'bankDetails',
    'status', 'commissionRate', 'insuranceDocumentUrl',
    'stripeAccountId', 'stripeOnboardingComplete',
  ];

  allowedFields.forEach((field) => {
    if (updates[field] !== undefined) {
      store[field] = updates[field];
    }
  });

  await store.save();
  return store;
};

module.exports = {
  applyForStore,
  getMyStore,
  updateMyStore,
  listStores,
  getStoreById,
  approveStore,
  rejectStore,
  suspendStore,
  adminUpdateStore,
};
