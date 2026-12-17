const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const Store = require('../models/Store');
const BookingEvent = require('../models/BookingEvent');
const ledgerService = require('../services/ledgerService');

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

// POST /api/v1/vendor/vehicles
exports.createVehicle = async (req, res, next) => {
  try {
    const {
      name, brand, model, year, type, fuel, transmission,
      seats, location, pricing, description, features, available,
    } = req.body;

    // SaaS Tier Limits
    if (req.store) {
      if (req.store.subscriptionPlan === 'pro' || req.store.subscriptionPlan === 'free_trial') {
        const vehicleCount = await Vehicle.countDocuments({ storeId: req.user.storeId });
        if (vehicleCount >= 10) {
          return res.status(403).json({ message: 'Vehicle limit reached. Please upgrade to the Premium plan.' });
        }
      }
    }

    // Strict tenant isolation: force storeId to the current user's store
    const vehicle = new Vehicle({
      storeId: req.user.storeId,
      storePlan: req.store ? req.store.subscriptionPlan : 'free_trial',
      storePriority: (req.store && req.store.subscriptionPlan === 'premium') ? 100 : 0,
      name, brand, model, year, type, fuel, transmission,
      seats, location, pricing, description, features, available,
    });

    if (vehicle.available && req.store && req.store.subscriptionStatus === 'past_due') {
      return res.status(403).json({ message: 'Cannot make vehicle available. Subscription is past due.' });
    }

    await vehicle.save();
    
    res.status(201).json({ vehicle });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/vendor/vehicles
exports.getVehicles = async (req, res, next) => {
  try {
    // Tenant isolation: only fetch vehicles for this store
    const vehicles = await Vehicle.find({ storeId: req.user.storeId }).sort({ createdAt: -1 });
    res.json({ vehicles, total: vehicles.length, page: 1, totalPages: 1 });
  } catch (err) {
    next(err);
  }
};

// PUT /api/v1/vendor/vehicles/:id
exports.updateVehicle = async (req, res, next) => {
  try {
    // Tenant isolation: Ensure the vehicle belongs to this store before updating
    const vehicle = await Vehicle.findOne({ _id: req.params.id, storeId: req.user.storeId });
    if (!vehicle) {
      return res.status(404).json({ message: 'Vehicle not found or you do not have permission.' });
    }

    const {
      name, brand, model, year, type, fuel, transmission,
      seats, location, pricing, description, features, available,
    } = req.body;

    if (name) vehicle.name = name;
    if (brand) vehicle.brand = brand;
    if (model) vehicle.model = model;
    if (year) vehicle.year = year;
    if (type) vehicle.type = type;
    if (fuel) vehicle.fuel = fuel;
    if (transmission) vehicle.transmission = transmission;
    if (seats) vehicle.seats = seats;
    if (location) vehicle.location = location;
    if (pricing) vehicle.pricing = pricing;
    if (description) vehicle.description = description;
    if (features) vehicle.features = features;
    if (available !== undefined) {
      if (available === true && req.store && req.store.subscriptionStatus === 'past_due') {
        return res.status(403).json({ message: 'Cannot make vehicle available. Subscription is past due.' });
      }
      vehicle.available = available;
    }

    await vehicle.save();

    res.json({ vehicle });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/vendor/bookings
exports.getBookings = async (req, res, next) => {
  try {
    // Tenant isolation: Only get bookings for vehicles owned by this store
    const bookings = await Booking.find({ storeId: req.user.storeId })
      .populate('vehicleId', 'name brand type image')
      .populate('userId', 'name email phone')
      .sort({ createdAt: -1 });
      
    res.json({ bookings, total: bookings.length, page: 1, totalPages: 1 });
  } catch (err) {
    next(err);
  }
};

// PUT /api/v1/vendor/bookings/:id/status
exports.updateBookingStatus = async (req, res, next) => {
  try {
    const { status, reason = '' } = req.body;
    const allowedStatuses = ['confirmed', 'active', 'completed', 'cancelled'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status update.' });
    }

    // Tenant isolation: Ensure the booking belongs to this store
    const booking = await Booking.findOne({ _id: req.params.id, storeId: req.user.storeId });
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found or access denied.' });
    }

    const previousStatus = booking.status;
    booking.status = status;

    // Accepting a request starts the payment window.
    if (
      ['confirmed', 'awaiting_payment'].includes(status) &&
      previousStatus !== status &&
      !booking.paymentDeadline
    ) {
      const windowHours = booking.paymentWindowHours || 2;
      booking.paymentDeadline = new Date(Date.now() + windowHours * 3600000);
    }

    // Vendor cancellations are marked so the refund rule can see them.
    if (status === 'cancelled') {
      booking.cancelledBy = 'vendor';
      booking.cancellationReason = reason;
    }

    await booking.save();

    await BookingEvent.create({
      bookingId: booking._id,
      action: 'status_change',
      from: previousStatus,
      to: status,
      actorId: req.user._id,
      actorRole: 'vendor',
      reason,
      meta: { cancelledBy: status === 'cancelled' ? 'vendor' : undefined },
    }).catch(() => {});

    res.json({ message: `Booking status updated to ${status}`, booking });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/vendor/customers
exports.getCustomers = async (req, res, next) => {
  try {
    let storeId = req.user.storeId;
    if (!storeId && req.user.role === 'admin') {
      const firstStore = await Store.findOne();
      storeId = firstStore ? firstStore._id : null;
    }

    if (!storeId) {
      return res.json({ customers: [], total: 0, page: 1, totalPages: 1, users: [] });
    }
    
    // Aggregate unique customers for this store
    const bookings = await Booking.find({ storeId })
      .populate('userId', 'name email phone avatar createdAt')
      .populate('vehicleId', 'name brand model year images type')
      .sort({ createdAt: -1 })
      .lean();

    const customerMap = new Map();
    bookings.forEach((b) => {
      if (!b.userId) return;
      const uid = b.userId._id.toString();
      if (!customerMap.has(uid)) {
        customerMap.set(uid, {
          _id: uid,
          name: b.userId.name || 'Renter',
          email: b.userId.email || '',
          phone: b.userId.phone || 'N/A',
          avatar: b.userId.avatar || '',
          isActive: true,
          role: 'customer',
          stats: {
            totalBookings: 0,
            totalSpent: 0,
            activeBookings: 0,
            completedBookings: 0,
            lastBookingDate: b.startDate || b.createdAt,
          },
          lastBookingDate: b.startDate || b.createdAt,
          recentBookings: [],
          createdAt: b.userId.createdAt || b.createdAt,
        });
      }

      const cust = customerMap.get(uid);
      cust.stats.totalBookings += 1;
      if (['active', 'confirmed', 'pending'].includes(b.status)) {
        cust.stats.activeBookings = (cust.stats.activeBookings || 0) + 1;
      }
      if (b.status === 'completed') {
        cust.stats.completedBookings = (cust.stats.completedBookings || 0) + 1;
      }
      if (['completed', 'active', 'confirmed'].includes(b.status)) {
        cust.stats.totalSpent += b.totalPrice || 0;
      }

      if (cust.recentBookings.length < 5) {
        const vehicleTitle = b.vehicleId
          ? `${b.vehicleId.brand || ''} ${b.vehicleId.model || b.vehicleId.name || ''}`.trim()
          : 'Rental Vehicle';
        cust.recentBookings.push({
          _id: b._id,
          bookingCode: b._id.toString().slice(-6).toUpperCase(),
          vehicleName: vehicleTitle || 'Rental Vehicle',
          vehicleImage: b.vehicleId?.images?.[0] || '',
          startDate: b.startDate,
          endDate: b.endDate,
          status: b.status,
          totalPrice: b.totalPrice || 0,
          createdAt: b.createdAt,
        });
      }
    });

    const customers = Array.from(customerMap.values());
    res.json({ customers, total: customers.length, page: 1, totalPages: 1, users: customers });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/vendor/analytics
exports.getAnalytics = async (req, res, next) => {
  try {
    const storeId = req.user.storeId;
    
    // Aggregate bookings for this store
    const bookings = await Booking.find({ storeId });
    
    const totalBookings = bookings.length;
    const completedBookings = bookings.filter(b => b.status === 'completed').length;
    
    const grossRevenue = bookings
      .filter(b => ['completed', 'active', 'confirmed'].includes(b.status))
      .reduce((sum, b) => sum + b.totalPrice, 0);

    // Platform fee calculation (using store's commission rate)
    const commissionRate = req.store?.commissionRate || 10;
    const platformFee = grossRevenue * (commissionRate / 100);
    const netPayout = grossRevenue - platformFee;

    res.json({
      summary: {
        totalBookings,
        completedBookings,
        grossRevenue,
        platformFee,
        netPayout,
        commissionRate
      }
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/vendor/earnings
// Real earnings from the money ledger. If the store has no ledger earning
// entries yet (bookings made before the ledger existed), fall back to the
// commission snapshot frozen on each booking and mark source as 'bookings'.
exports.getEarnings = async (req, res, next) => {
  try {
    const storeId = req.user.storeId;
    if (!storeId) {
      return res.json({
        balance: { available: 0, pending: 0, paidOut: 0, commission: 0, currency: 'USD' },
        rows: [], payouts: [], source: 'bookings',
      });
    }

    const ledger = await ledgerService.getVendorEarnings(storeId).catch(() => null);
    if (ledger) {
      return res.json(ledger);
    }

    const store = req.store || (await Store.findById(storeId).lean());
    const storeRate = Number(store?.commissionRate ?? 10) || 0;
    const bookings = await Booking.find({ storeId })
      .populate('vehicleId', 'name brand model images image')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    let available = 0;
    let pending = 0;
    let commissionTotal = 0;
    const rows = [];

    for (const b of bookings) {
      const paid = b.paymentStatus === 'paid' || b.paymentStatus === 'partially_paid';
      const isCompleted = b.status === 'completed';
      if (!paid && !isCompleted) continue;
      if (b.paymentStatus === 'refunded') continue;

      const subtotal = Number(b.rentalSubtotal) || 0;
      const base = subtotal > 0
        ? subtotal
        : Math.max(0, (Number(b.totalPrice) || 0) - (Number(b.deliveryFee) || 0) - (Number(b.depositAmount) || 0));
      const rate = b.commissionRate !== undefined && b.commissionRate !== null
        ? Number(b.commissionRate) : storeRate;
      const commission = Number(b.commissionAmount) > 0
        ? round2(b.commissionAmount) : round2((base * rate) / 100);
      const net = Number(b.vendorAmount) > 0 ? round2(b.vendorAmount) : round2(base - commission);
      const date = b.startDate || b.createdAt || new Date(0);

      if (isCompleted) available = round2(available + net);
      else if (net > 0) pending = round2(pending + net);
      commissionTotal = round2(commissionTotal + commission);

      const vehicle = b.vehicleId && typeof b.vehicleId === 'object' ? b.vehicleId : {};
      const user = b.userId && typeof b.userId === 'object' ? b.userId : {};
      rows.push({
        id: String(b._id),
        date: new Date(date).toISOString(),
        customerName: user.name || 'Customer',
        vehicleName: vehicle.name || [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Vehicle',
        vehicleImage: vehicle.images?.[0] || vehicle.image || '',
        gross: round2(net + commission),
        commission,
        net,
        refunded: round2(b.refundAmount || 0),
        status: b.status || '',
        paymentStatus: b.paymentStatus || '',
        paymentMethod: b.paymentMethod || '',
        bucket: isCompleted ? 'available' : 'pending',
      });
    }

    rows.sort((a, c) => new Date(c.date) - new Date(a.date));
    res.json({
      balance: { available, pending, paidOut: 0, commission: commissionTotal, currency: 'USD' },
      rows, payouts: [], source: 'bookings',
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/vendor/subscribe
exports.subscribe = async (req, res, next) => {
  try {
    const { plan, paymentMethod = 'Card' } = req.body;
    if (!['pro', 'premium'].includes(plan)) {
      return res.status(400).json({ message: 'Invalid subscription plan.' });
    }

    const price = plan === 'premium' ? 90 : 50;

    // Simulate payment intent creation / Stripe charge here
    // In production, this would integrate with Stripe/ABA Payway

    const store = req.store;
    store.subscriptionPlan = plan;
    store.subscriptionStatus = 'active';
    // Extend expiry by 30 days
    store.subscriptionExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    
    await store.save();

    // Update all existing vehicles for this store with new plan and priority
    const priority = plan === 'premium' ? 100 : 0;
    await Vehicle.updateMany(
      { storeId: store._id },
      { $set: { storePlan: plan, storePriority: priority, available: true } } // Auto re-enable vehicles
    );

    res.json({ message: `Successfully upgraded to ${plan.toUpperCase()} plan!`, store });
  } catch (err) {
    next(err);
  }
};
