const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');
const Store = require('../models/Store');
const Promotion = require('../models/Promotion');
const Notification = require('../models/Notification');
const BookingEvent = require('../models/BookingEvent');
const { calculatePrice } = require('../utils/pricingCalculator');
const { snapshotPolicy, quoteRefund, round2 } = require('../utils/cancellationPolicy');
const availabilityService = require('./availabilityService');
const telegramService = require('./telegramService');
const { generateAgreementHtml } = require('./agreementService');

const BLOCKING_STATUSES = ['pending', 'pending_approval', 'awaiting_payment', 'confirmed', 'active'];

// Write one history row for a booking change. Never throws into the main flow.
const logEvent = async (bookingId, payload) => {
  try {
    await BookingEvent.create({ bookingId, ...payload });
  } catch (err) {
    console.error('[booking-event] failed to write event:', err.message);
  }
};

class BookingService {
  async createBooking(userId, data) {
    const {
      vehicleId,
      startDate,
      endDate,
      rentalType,
      durationUnits,
      quantity,
      notes,
      promoCode,
      paymentMethod,
      deliveryType = 'pickup_at_store',
      deliveryDetails = {},
      depositMethod = 'cash_at_store',
    } = data;

    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) throw new Error('Vehicle not found.');
    if (!vehicle.available) throw new Error('Vehicle is not available.');

    const user = await require('../models/User').findById(userId);
    if (!user) throw new Error('User not found.');

    const store = await Store.findById(vehicle.storeId).populate('ownerId', 'email name contactInfo');

    if (paymentMethod === 'pay_at_store') {
      const activePayAtStoreCount = await Booking.countDocuments({
        userId,
        paymentMethod: 'pay_at_store',
        status: { $in: ['pending', 'confirmed', 'active'] }
      });
      if (activePayAtStoreCount >= 3) {
        throw new Error('You cannot have more than 3 active pay-at-store bookings. Please complete or cancel existing ones.');
      }
    }

    // A vendor can close dates (maintenance, personal use).
    if (await availabilityService.hasVendorBlock(vehicle._id, startDate, endDate)) {
      throw new Error('The vehicle is not available for the selected dates.');
    }

    // Check for overlapping bookings using aggregation to sum quantities
    const overlapPipeline = [
      {
        $match: {
          vehicleId: vehicle._id,
          status: { $in: BLOCKING_STATUSES },
          $or: [
            { startDate: { $lte: new Date(endDate) }, endDate: { $gte: new Date(startDate) } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          totalBooked: { $sum: '$quantity' },
        },
      },
    ];

    const overlapResult = await Booking.aggregate(overlapPipeline);
    const totalCurrentlyBooked = overlapResult.length > 0 ? overlapResult[0].totalBooked : 0;

    if (totalCurrentlyBooked + quantity > (vehicle.stockCount || 1)) {
      throw new Error(`Only ${vehicle.stockCount - totalCurrentlyBooked} vehicles available for the selected period.`);
    }

    const rentalSubtotal = calculatePrice(vehicle.pricing, rentalType, durationUnits, quantity);
    let totalPrice = rentalSubtotal;
    // Add security deposit
    const depositAmount = (vehicle.securityDeposit || 0) * quantity;
    totalPrice += depositAmount;
    let discount = 0;

    // Delivery fee in Cambodia (e.g. hotel delivery: $3, airport pickup: $5)
    let deliveryFee = 0;
    if (deliveryType === 'hotel_delivery') deliveryFee = 3;
    if (deliveryType === 'airport_pickup') deliveryFee = 5;

    if (promoCode) {
      const promo = await Promotion.findOne({ code: promoCode.toUpperCase(), active: true });
      if (promo) {
        const now = new Date();
        let isValidPromo = true;

        if (promo.validFrom && promo.validFrom > now) isValidPromo = false;
        if (promo.expiresAt && promo.expiresAt < now) isValidPromo = false;
        if (promo.maxUses && promo.usedCount >= promo.maxUses) isValidPromo = false;
        if (totalPrice < promo.minAmount) isValidPromo = false;

        // Calculate rental days
        const startDateObj = new Date(startDate);
        const endDateObj = new Date(endDate);
        const timeDiff = Math.abs(endDateObj.getTime() - startDateObj.getTime());
        const rentalDays = Math.ceil(timeDiff / (1000 * 3600 * 24)) || 1;

        if (promo.minDays > 1 && rentalDays < promo.minDays) isValidPromo = false;

        if (promo.isForNewUsersOnly) {
          const pastBookingsCount = await Booking.countDocuments({
            userId,
            status: { $nin: ['cancelled'] }
          });
          if (pastBookingsCount > 0) isValidPromo = false;
        }

        if (isValidPromo) {
          discount = promo.discountType === 'percent'
            ? (totalPrice * promo.value) / 100
            : promo.value;
          discount = Math.min(discount, totalPrice);
          await Promotion.findByIdAndUpdate(promo._id, { $inc: { usedCount: 1 } });
        }
      }
    }

    // Freeze money and policy rules on the booking.
    const commissionRate = store && store.commissionRate !== undefined
      ? store.commissionRate
      : 10;
    const commissionBase = Math.max(0, rentalSubtotal - discount);
    const commissionAmount = round2(commissionBase * commissionRate / 100);
    const policy = snapshotPolicy(store && store.cancellationPolicy);
    const responseWindowHours = (store && store.responseWindowHours) || 12;
    const paymentWindowHours = (store && store.paymentWindowHours) || 2;
    const now = new Date();

    const booking = await Booking.create({
      userId,
      vehicleId,
      storeId: vehicle.storeId,
      startDate,
      endDate,
      rentalType,
      durationUnits,
      quantity,
      rentalSubtotal,
      totalPrice: totalPrice + deliveryFee - discount,
      discount,
      commissionRate,
      commissionAmount,
      vendorAmount: round2(commissionBase - commissionAmount),
      cancellationPolicy: policy,
      responseWindowHours,
      paymentWindowHours,
      responseDeadline: new Date(now.getTime() + responseWindowHours * 3600000),
      notes: notes || '',
      promoCode: promoCode || '',
      paymentMethod: paymentMethod || 'online',
      deliveryType,
      deliveryDetails,
      deliveryFee,
      depositMethod,
      depositAmount,
      depositStatus: 'pending',
      status: 'pending',
    });

    await logEvent(booking._id, {
      action: 'created',
      from: '',
      to: booking.status,
      actorId: userId,
      actorRole: 'customer',
      meta: { totalPrice: booking.totalPrice, commissionRate, commissionAmount },
    });

    // Notify the Store Owner
    if (store && store.ownerId) {
      await Notification.create({
        userId: store.ownerId._id,
        title: 'New Booking Request',
        message: `A new booking has been placed for ${vehicle.brand} ${vehicle.model} by ${user.name}.`,
        type: 'booking',
        link: '/vendor/bookings'
      });

      // Optionally send email
      try {
        const { sendBookingConfirmationEmail } = require('../utils/emailService');
        await sendBookingConfirmationEmail({ email: store.ownerId.email, name: store.ownerId.name }, booking);
      } catch (err) {
        console.error('Failed to send vendor email:', err);
      }
    }

    // Still notify Admin
    await Notification.create({
      userId: null,
      title: 'New Booking (Platform)',
      message: `A new booking has been placed for ${vehicle.brand} ${vehicle.model}.`,
      type: 'booking',
      link: '/admin/bookings'
    });

    // Real-time Telegram Alert to Cambodia fleet operations
    telegramService.notifyNewBooking({ booking, vehicle, user, store }).catch(() => {});

    return booking;
  }

  async getBookings(userId, isAdmin, query) {
    const filter = isAdmin ? {} : { userId };
    if (query.status) filter.status = query.status;

    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const skip = (page - 1) * limit;

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate('userId', 'name email phone idVerified')
        .populate('vehicleId', 'name brand model year type location images pricing storeId')
        .populate('storeId', 'name slug logo banner address phone rating')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Booking.countDocuments(filter),
    ]);

    return { bookings, total, page, totalPages: Math.ceil(total / limit) };
  }

  async getBookingById(id, userId, isAdmin) {
    const booking = await Booking.findById(id)
      .populate('userId', 'name email phone idVerified')
      .populate('vehicleId')
      .populate('storeId', 'name slug logo banner address phone rating');

    if (!booking) throw new Error('Booking not found.');

    if (!isAdmin && booking.userId._id.toString() !== userId.toString()) {
      throw new Error('Access denied.');
    }

    return booking;
  }

  async cancelBooking(id, userId, isAdmin, options = {}) {
    const booking = await Booking.findById(id);
    if (!booking) throw new Error('Booking not found.');

    if (!isAdmin && booking.userId.toString() !== userId.toString()) {
      throw new Error('Access denied.');
    }

    if (!['pending', 'pending_approval', 'requested', 'awaiting_payment', 'confirmed'].includes(booking.status)) {
      throw new Error('Cannot cancel this booking.');
    }

    const actorRole = isAdmin ? 'admin' : (options.actorRole || 'customer');
    const cancelledBy = isAdmin ? 'admin' : (options.cancelledBy || 'customer');

    // Quote before the status change, using the policy frozen on the booking.
    const quote = quoteRefund({
      totalPrice: booking.totalPrice,
      policy: booking.cancellationPolicy,
      pickupAt: booking.startDate,
    });

    const previousStatus = booking.status;
    booking.status = 'cancelled';
    booking.cancelledBy = cancelledBy;
    booking.cancellationReason = options.reason || '';
    await booking.save();

    await logEvent(booking._id, {
      action: 'status_change',
      from: previousStatus,
      to: 'cancelled',
      actorId: userId,
      actorRole,
      reason: options.reason || '',
      meta: { cancelledBy, refundQuote: quote },
    });

    // If the booking was currently active, make the vehicle available again
    await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: true });

    if (isAdmin) {
      await Notification.create({
        userId: booking.userId,
        title: 'Booking Cancelled',
        message: 'Your booking has been cancelled by an administrator.',
        type: 'booking',
        link: '/customer/bookings'
      });
    } else {
      await Notification.create({
        userId: null,
        title: 'Booking Cancelled',
        message: 'A customer has cancelled their booking.',
        type: 'booking',
        link: '/admin/bookings'
      });
    }

    return booking;
  }

  async updateBookingStatus(id, status, options = {}) {
    const previous = await Booking.findById(id).select('status paymentDeadline paymentWindowHours');
    if (!previous) throw new Error('Booking not found.');

    const updates = { status };
    // Accepting a request starts the payment window.
    if (
      ['confirmed', 'awaiting_payment'].includes(status) &&
      previous.status !== status &&
      !previous.paymentDeadline
    ) {
      const windowHours = previous.paymentWindowHours || 2;
      updates.paymentDeadline = new Date(Date.now() + windowHours * 3600000);
    }

    const booking = await Booking.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });
    if (!booking) throw new Error('Booking not found.');

    await logEvent(booking._id, {
      action: 'status_change',
      from: previous.status,
      to: status,
      actorId: options.actorId || null,
      actorRole: options.actorRole || 'admin',
      reason: options.reason || '',
    });

    // Update vehicle availability if the admin changes status manually
    if (status === 'confirmed' || status === 'active') {
      const now = new Date();
      if (booking.startDate <= now && booking.endDate > now) {
        await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: false });
      }
    } else if (status === 'completed' || status === 'cancelled') {
      await Vehicle.findByIdAndUpdate(booking.vehicleId, { available: true });
    }

    await Notification.create({
      userId: booking.userId,
      title: 'Booking Status Updated',
      message: `Your booking status is now: ${status.replace('_', ' ')}.`,
      type: 'booking',
      link: '/customer/bookings'
    });

    return booking;
  }

  async markBalancePaid(id) {
    const booking = await Booking.findById(id);
    if (!booking) throw new Error('Booking not found.');
    if (booking.paymentStatus !== 'partially_paid' && booking.paymentStatus !== 'unpaid') {
      throw new Error('Booking cannot be marked as paid from this state.');
    }

    booking.amountPaid = booking.totalPrice;
    booking.balanceDue = 0;
    booking.paymentStatus = 'paid';
    await booking.save();

    return booking;
  }

  async uploadBookingDocuments(id, files) {
    const booking = await Booking.findById(id);
    if (!booking) throw new Error('Booking not found.');

    const newDocs = files.map(file => ({
      url: file.path,
      originalName: file.originalname,
    }));

    booking.documents.push(...newDocs);
    await booking.save();

    return booking;
  }

  // Pre-rental handover inspection (odometer, fuel level, scratch photos)
  async recordHandoverInspection(bookingId, adminId, { odometer, fuelLevel, photos, notes }) {
    const booking = await Booking.findById(bookingId).populate('vehicleId userId');
    if (!booking) throw new Error('Booking not found.');

    booking.handoverInspection = {
      odometer: Number(odometer) || 0,
      fuelLevel: fuelLevel || 'full',
      photos: photos || [],
      notes: notes || '',
      checkedAt: new Date(),
      checkedBy: adminId,
    };
    booking.status = 'active';
    await booking.save();

    await logEvent(booking._id, {
      action: 'status_change',
      from: 'confirmed',
      to: 'active',
      actorId: adminId,
      actorRole: 'admin',
      meta: { inspection: 'handover' },
    });

    const inspector = await require('../models/User').findById(adminId);
    telegramService.notifyInspectionCompleted({
      booking,
      vehicle: booking.vehicleId,
      type: 'handover',
      inspection: booking.handoverInspection,
      inspectorName: inspector?.name || 'Staff'
    }).catch(() => {});

    return booking;
  }

  // Post-rental return inspection (odometer, fuel, damages, deposit settlement)
  async recordReturnInspection(bookingId, adminId, { odometer, fuelLevel, photos, notes, damagesFound, repairCost }) {
    const booking = await Booking.findById(bookingId).populate('vehicleId userId');
    if (!booking) throw new Error('Booking not found.');

    booking.returnInspection = {
      odometer: Number(odometer) || 0,
      fuelLevel: fuelLevel || 'full',
      photos: photos || [],
      notes: notes || '',
      damagesFound: !!damagesFound,
      repairCost: Number(repairCost) || 0,
      checkedAt: new Date(),
      checkedBy: adminId,
    };

    if (damagesFound && repairCost > 0) {
      booking.depositStatus = 'retained_damages';
    } else {
      booking.depositStatus = 'refunded';
    }
    booking.status = 'completed';
    await booking.save();

    await logEvent(booking._id, {
      action: 'status_change',
      from: 'active',
      to: 'completed',
      actorId: adminId,
      actorRole: 'admin',
      meta: { inspection: 'return', damagesFound: !!damagesFound },
    });

    // Release vehicle back into available fleet
    if (booking.vehicleId) {
      await Vehicle.findByIdAndUpdate(booking.vehicleId._id, { available: true });
    }

    const inspector = await require('../models/User').findById(adminId);
    telegramService.notifyInspectionCompleted({
      booking,
      vehicle: booking.vehicleId,
      type: 'return',
      inspection: booking.returnInspection,
      inspectorName: inspector?.name || 'Staff'
    }).catch(() => {});

    return booking;
  }

  // History of a booking. Visible to the customer, the store owner and admin.
  async getBookingEvents(id, user) {
    const booking = await Booking.findById(id).select('userId storeId');
    if (!booking) throw new Error('Booking not found.');

    const isOwner = booking.userId.toString() === user._id.toString();
    const isVendor = user.role === 'store_owner' &&
      booking.storeId && booking.storeId.toString() === String(user.storeId);
    if (!isOwner && !isVendor && user.role !== 'admin') {
      throw new Error('Access denied.');
    }

    return BookingEvent.find({ bookingId: booking._id })
      .sort({ createdAt: 1 })
      .populate('actorId', 'name role')
      .lean();
  }

  // Money entries of a booking. Only the store owner and admin can see them.
  async getBookingLedger(id, user) {
    const booking = await Booking.findById(id).select('storeId userId');
    if (!booking) throw new Error('Booking not found.');

    const isVendor = user.role === 'store_owner' &&
      booking.storeId && booking.storeId.toString() === String(user.storeId);
    if (!isVendor && user.role !== 'admin') {
      throw new Error('Access denied.');
    }

    return require('./ledgerService').getBookingEntries(booking._id);
  }

  // Generate official bilingual contract HTML (Khmer + English)
  async getRentalAgreementHtml(bookingId, userId, isAdmin) {
    const booking = await Booking.findById(bookingId)
      .populate('userId')
      .populate('vehicleId')
      .populate('storeId');

    if (!booking) throw new Error('Booking not found.');

    if (!isAdmin && booking.userId._id.toString() !== userId.toString()) {
      throw new Error('Access denied.');
    }

    return generateAgreementHtml({
      booking,
      vehicle: booking.vehicleId,
      user: booking.userId,
      store: booking.storeId
    });
  }
}

module.exports = new BookingService();
