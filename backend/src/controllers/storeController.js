const storeService = require('../services/storeService');
const Vehicle = require('../models/Vehicle');
const Store = require('../models/Store');

// POST /api/v1/stores/apply
exports.applyForStore = async (req, res, next) => {
  try {
    const store = await storeService.applyForStore({
      userId: req.user._id,
      user: req.user,
      body: req.body,
    });

    res.status(201).json({
      message: 'Store application submitted successfully. Pending admin approval.',
      store,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/stores/my-store
exports.getMyStore = async (req, res, next) => {
  try {
    const store = await storeService.getMyStore(req.user);
    res.json({ store });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/stores/my-store
exports.updateMyStore = async (req, res, next) => {
  try {
    const store = await storeService.updateMyStore(req.user, req.body);
    res.json({ message: 'Store updated successfully.', store });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/stores/profile/:slug
exports.getStoreProfilePublic = async (req, res, next) => {
  try {
    const store = await Store.findOne({ slug: req.params.slug })
      .populate('ownerId', 'name avatar email phone')
      .lean();
      
    if (!store) {
      return res.status(404).json({ message: 'Store not found or not active.' });
    }

    // Fallback contact info from owner if not explicitly set on store
    if (store.ownerId) {
      if (!store.contactInfo) store.contactInfo = {};
      if (!store.contactInfo.phone && store.ownerId.phone) {
        store.contactInfo.phone = store.ownerId.phone;
      }
      if (!store.contactInfo.email && store.ownerId.email) {
        store.contactInfo.email = store.ownerId.email;
      }
    }

    const vehicles = await Vehicle.find({ storeId: store._id, available: true })
      .sort({ storePriority: -1, rating: -1, createdAt: -1 })
      .lean();

    // Fallback store location city from first vehicle if store location city is empty
    if ((!store.location || !store.location.city) && vehicles.length > 0) {
      const vLoc = vehicles.find((v) => v.location)?.location;
      if (vLoc) {
        if (!store.location) store.location = {};
        store.location.city = vLoc;
      }
    }

    // Compute category counts for store fleet
    const counts = {
      all: vehicles.length,
      car: vehicles.filter((v) => ['Car', 'Sedan', 'SUV', 'Van', 'Truck'].includes(v.type)).length,
      motorcycle: vehicles.filter((v) => ['Motorcycle', 'Scooter'].includes(v.type)).length,
      bike: vehicles.filter((v) => ['Bike', 'E-Bike'].includes(v.type)).length,
      electric: vehicles.filter((v) => v.fuel === 'Electric' || v.type === 'E-Bike').length,
    };

    res.json({ store, vehicles, counts });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/stores
exports.getPublicStores = async (req, res, next) => {
  try {
    const stores = await Store.find({ status: 'approved' })
      .select('name slug description logo coverImage rating reviewCount location')
      .sort({ rating: -1, reviewCount: -1, createdAt: -1 })
      .lean();

    res.json({ stores });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/stores/onboarding-link
exports.generateStripeOnboardingLink = async (req, res, next) => {
  try {
    const store = await Store.findOne({ ownerId: req.user._id });
    if (!store) return res.status(404).json({ message: 'Store not found' });

    const stripeUtil = require('../utils/stripe');
    
    // Create Stripe Account if not exists
    if (!store.stripeAccountId) {
      const accountId = await stripeUtil.createVendorAccount(req.user.email);
      store.stripeAccountId = accountId;
      await store.save();
    }

    // Return URL can be the frontend settings page
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:4200';
    const returnUrl = `${frontendUrl}/vendor/settings?stripe=success`;
    const refreshUrl = `${frontendUrl}/vendor/settings?stripe=refresh`;

    const accountLink = await stripeUtil.createAccountLink(
      store.stripeAccountId,
      returnUrl,
      refreshUrl
    );

    res.json({ url: accountLink });
  } catch (error) {
    next(error);
  }
};
