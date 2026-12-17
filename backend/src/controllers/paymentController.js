const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const { sendBookingConfirmationEmail } = require('../utils/emailService');
const telegramService = require('../services/telegramService');
const ledgerService = require('../services/ledgerService');
const BookingEvent = require('../models/BookingEvent');
const {
  buildPurchase,
  requestKhqr,
  checkTransaction,
  generateTranId,
  env,
} = require('../utils/payway');

let stripe = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
}

// POST /api/payments
const createPayment = async (req, res, next) => {
  try {
    const { bookingId, method, paymentType = 'full' } = req.body;

    const booking = await Booking.findById(bookingId)
      .populate('vehicleId', 'name images')
      .populate('userId', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    if (booking.userId._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied.' });
    }

    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Booking is already paid.' });
    }

    let status = 'pending';
    let transactionId = '';

    const amountToCharge = paymentType === 'deposit' ? booking.totalPrice / 2 : booking.totalPrice;

    if (stripe && method === 'Card') {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amountToCharge * 100),
        currency: 'usd',
        metadata: { bookingId: booking._id.toString(), paymentType },
        description: `Cambo Rent - ${booking.vehicleId?.name || 'Vehicle'} rental (${paymentType})`,
      });
      status = 'succeeded';
      transactionId = paymentIntent.id;
    } else {
      // Cash / mock mode (no Stripe key, or non-card method)
      status = 'succeeded';
      transactionId = generateTranId();
    }

    const payment = await Payment.create({
      bookingId,
      userId: req.user._id,
      amount: amountToCharge,
      method,
      status,
      paymentType,
      transactionId,
    });

    if (status === 'succeeded') {
      const newAmountPaid = (booking.amountPaid || 0) + amountToCharge;
      const balanceDue = booking.totalPrice - newAmountPaid;
      const newPaymentStatus = newAmountPaid >= booking.totalPrice ? 'paid' : 'partially_paid';
      const newBookingStatus = 'pending';

      await Booking.findByIdAndUpdate(bookingId, {
        paymentStatus: newPaymentStatus,
        status: newBookingStatus,
        amountPaid: newAmountPaid,
        balanceDue: balanceDue,
        paymentType: paymentType === 'deposit' ? 'deposit' : booking.paymentType,
      });

      booking.status = newBookingStatus;
      booking.paymentStatus = newPaymentStatus;
      booking.amountPaid = newAmountPaid;
      booking.balanceDue = balanceDue;

      // Record money movement once (safe to retry).
      await ledgerService.recordPayment(booking, payment);
      await BookingEvent.create({
        bookingId: booking._id,
        action: 'payment',
        from: booking.status,
        to: newBookingStatus,
        actorId: booking.userId?._id || payment.userId,
        actorRole: 'customer',
        meta: { paymentId: payment._id, amount: payment.amount },
      }).catch(() => {});

      const user = booking.userId;
      const vehicle = booking.vehicleId;
      await sendBookingConfirmationEmail(
        user.email,
        user.name,
        { ...booking.toObject(), vehicle }
      );

      // Telegram alert
      telegramService.notifyPaymentSuccess({
        payment,
        booking,
        vehicle,
        user
      }).catch(() => {});
    }

    res.status(201).json({ payment });
  } catch (err) {
    next(err);
  }
};

// GET /api/payments (admin: all | customer: own)
const getPayments = async (req, res, next) => {
  try {
    let filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    if (req.user.role === 'store_owner' && req.user.storeId) {
      const storeBookings = await Booking.find({ storeId: req.user.storeId }).select('_id');
      const storeBookingIds = storeBookings.map((b) => b._id);
      filter = { bookingId: { $in: storeBookingIds } };
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [payments, total, stats] = await Promise.all([
      Payment.find(filter)
        .populate({
          path: 'bookingId',
          select: 'rentalType startDate endDate totalPrice vehicleId',
          populate: { path: 'vehicleId', select: 'name' },
        })
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Payment.countDocuments(filter),
      Payment.aggregate([
        { $match: filter },
        { 
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amount: { $sum: '$amount' }
          }
        }
      ])
    ]);

    let totalRevenue = 0;
    let totalPending = 0;
    let totalFailed = 0;
    let totalRefunded = 0;

    stats.forEach(stat => {
      if (stat._id === 'succeeded') totalRevenue += stat.amount;
      if (stat._id === 'pending') totalPending += stat.count;
      if (stat._id === 'failed') totalFailed += stat.count;
      if (stat._id === 'refunded') totalRefunded += stat.count;
    });

    res.json({ 
      payments, 
      total, 
      page, 
      totalPages: Math.ceil(total / limit),
      stats: {
        totalRevenue,
        totalPending,
        totalFailed,
        totalRefunded
      }
    });
  } catch (err) {
    next(err);
  }
};

// Shared: mark a payment (by tran_id) succeeded and confirm its booking.
const markPaid = async (tranId) => {
  const payment = await Payment.findOne({ transactionId: tranId });
  if (!payment) return { payment: null };
  if (payment.status !== 'succeeded') {
    payment.status = 'succeeded';
    await payment.save();
  }

  const existingBooking = await Booking.findById(payment.bookingId);
  const newAmountPaid = (existingBooking.amountPaid || 0) + payment.amount;
  const balanceDue = existingBooking.totalPrice - newAmountPaid;
  const newPaymentStatus = newAmountPaid >= existingBooking.totalPrice ? 'paid' : 'partially_paid';
  const newBookingStatus = 'pending';

  const booking = await Booking.findByIdAndUpdate(
    payment.bookingId,
    { 
      paymentStatus: newPaymentStatus, 
      status: newBookingStatus,
      amountPaid: newAmountPaid,
      balanceDue: balanceDue,
      paymentType: payment.paymentType === 'deposit' ? 'deposit' : existingBooking.paymentType
    },
    { new: true }
  )
    .populate('vehicleId')
    .populate('userId', 'name email');

  // Idempotent ledger write: the payment key stops double entries.
  if (booking) {
    await ledgerService.recordPayment(booking, payment).catch((err) => {
      console.error('[ledger] payment entry failed:', err.message);
    });
    await BookingEvent.create({
      bookingId: booking._id,
      action: 'payment',
      from: existingBooking.status,
      to: booking.status,
      actorId: payment.userId,
      actorRole: 'customer',
      meta: { paymentId: payment._id, amount: payment.amount },
    }).catch(() => {});
  }

  if (booking?.userId?.email) {
    try {
      await sendBookingConfirmationEmail(booking.userId.email, booking.userId.name, {
        ...booking.toObject(),
        vehicle: booking.vehicleId,
      });
    } catch (e) {
      // Confirmation email is best-effort; never block payment reconciliation.
    }
  }

  // Telegram alert for ABA PayWay / card reconciliation
  if (booking) {
    telegramService.notifyPaymentSuccess({
      payment,
      booking,
      vehicle: booking.vehicleId,
      user: booking.userId,
    }).catch(() => {});
  }

  return { payment, booking };
};

// POST /api/payments/payway/create  { bookingId }
// Returns the signed fields + action URL the browser posts to ABA PayWay.
const createPaywayForm = async (req, res, next) => {
  try {
    const { bookingId, paymentType = 'full' } = req.body;

    const booking = await Booking.findById(bookingId)
      .populate('vehicleId', 'name')
      .populate('userId', 'name email phone');
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    if (
      booking.userId._id.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Booking is already paid.' });
    }

    const tranId = generateTranId();

    const amountToCharge = paymentType === 'deposit' ? booking.totalPrice / 2 : booking.totalPrice;

    // Record a pending ABA Pay payment keyed by tran_id so the callback/confirm
    // step can reconcile it later.
    await Payment.findOneAndUpdate(
      { bookingId, status: 'pending' },
      {
        bookingId,
        userId: req.user._id,
        amount: amountToCharge,
        method: 'ABA Pay',
        status: 'pending',
        paymentType,
        transactionId: tranId,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const nameParts = (booking.userId.name || 'Customer').trim().split(/\s+/);
    const firstname = nameParts[0] || 'Customer';
    const lastname = nameParts.slice(1).join(' ') || '-';

    const frontend = (env('FRONTEND_URL') || 'http://localhost:4200').replace(/\/+$/, '');
    const backend = (env('BACKEND_URL') || 'http://localhost:5001').replace(/\/+$/, '');

    const payload = buildPurchase({
      tranId,
      amount: amountToCharge,
      items: [
        {
          name: booking.vehicleId?.name || 'Vehicle Rental',
          quantity: 1,
          price: Number(amountToCharge),
        },
      ],
      firstname,
      lastname,
      email: booking.userId.email || '',
      phone: booking.userId.phone || '',
      returnUrl: `${backend}/api/v1/payments/payway/callback`,
      continueSuccessUrl: `${frontend}/payment/return?tran_id=${tranId}`,
      cancelUrl: `${frontend}/customer/bookings`,
    });

    res.json(payload);
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/payway/callback  (server-to-server push from ABA PayWay)
// Public. ABA cannot reach a localhost URL, so this only fires in a deployed
// environment; we re-verify via check-transaction rather than trusting the body.
const paywayCallback = async (req, res) => {
  try {
    const tranId = req.body.tran_id || req.body.tranId;
    if (tranId) {
      const { approved } = await checkTransaction(tranId).catch(() => ({ approved: false }));
      if (approved) await markPaid(tranId);
    }
  } catch (e) {
    // Swallow — always ACK so ABA does not retry indefinitely.
  }
  res.json({ status: 'ok' });
};

// POST /api/payments/payway/confirm  { tranId }
// Called by the success page after the ABA redirect to reconcile the payment.
const confirmPaywayTransaction = async (req, res, next) => {
  try {
    const { tranId } = req.body;
    if (!tranId) return res.status(400).json({ message: 'tranId is required.' });

    const payment = await Payment.findOne({ transactionId: tranId });
    if (!payment) return res.status(404).json({ message: 'Payment not found.' });
    if (
      payment.userId.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (payment.status === 'succeeded') return res.json({ paid: true });

    const { approved } = await checkTransaction(tranId);
    if (!approved) return res.json({ paid: false });

    await markPaid(tranId);
    res.json({ paid: true });
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/payway/qr  { bookingId }
// Returns a KHQR (image + string) for the booking so the app can render it
// in-page. Also records a pending ABA Pay payment keyed by tran_id.
const createPaywayQr = async (req, res, next) => {
  try {
    const { bookingId, paymentType = 'full' } = req.body;

    const booking = await Booking.findById(bookingId)
      .populate('vehicleId', 'name')
      .populate('userId', 'name email phone');
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });
    if (
      booking.userId._id.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Booking is already paid.' });
    }

    const tranId = generateTranId();

    const amountToCharge = paymentType === 'deposit' ? booking.totalPrice / 2 : booking.totalPrice;

    await Payment.findOneAndUpdate(
      { bookingId, status: 'pending' },
      {
        bookingId,
        userId: req.user._id,
        amount: amountToCharge,
        method: 'ABA Pay',
        status: 'pending',
        paymentType,
        transactionId: tranId,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const nameParts = (booking.userId.name || 'Customer').trim().split(/\s+/);
    const firstname = nameParts[0] || 'Customer';
    const lastname = nameParts.slice(1).join(' ') || '-';

    const data = await requestKhqr({
      tranId,
      amount: amountToCharge,
      items: [
        {
          name: booking.vehicleId?.name || 'Vehicle Rental',
          quantity: 1,
          price: Number(amountToCharge),
        },
      ],
      firstname,
      lastname,
      email: booking.userId.email || '',
      phone: booking.userId.phone || '',
    });

    if (!data.qrImage && !data.qrString) {
      console.error('PAYWAY REJECTED:', JSON.stringify(data));
      const code = data?.status?.code ? ` (code ${data.status.code})` : '';
      return res.status(502).json({
        message: `${data?.status?.message || 'Could not generate a QR from PayWay.'}${code}`,
      });
    }

    res.json({
      tranId,
      bookingId: booking._id,
      amount: amountToCharge,
      qrImage: data.qrImage || '',
      qrString: data.qrString || '',
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/payway/mark-paid  { tranId }
// DEMO/manual confirmation — marks the payment paid without a live ABA charge
// (used for testing when no ABA payer simulator is available). In production
// this must be driven by the callback webhook or check-transaction instead.
const markPaywayPaid = async (req, res, next) => {
  try {
    const { tranId } = req.body;
    if (!tranId) return res.status(400).json({ message: 'tranId is required.' });

    const payment = await Payment.findOne({ transactionId: tranId });
    if (!payment) return res.status(404).json({ message: 'Payment not found.' });
    if (
      payment.userId.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    await markPaid(tranId);
    res.json({ paid: true });
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/stripe/create-checkout-session
const createStripeCheckoutSession = async (req, res, next) => {
  try {
    const { bookingId, paymentType = 'full' } = req.body;

    const booking = await Booking.findById(bookingId)
      .populate('vehicleId', 'name storeId')
      .populate('userId', 'name email phone');
      
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    if (booking.userId._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (booking.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'Booking is already paid.' });
    }

    const amountToCharge = paymentType === 'deposit' ? booking.totalPrice / 2 : booking.totalPrice;
    
    const Store = require('../models/Store');
    const store = await Store.findById(booking.vehicleId.storeId);
    
    if (!store || !store.stripeAccountId || !store.stripeChargesEnabled) {
      return res.status(400).json({ message: 'This vendor cannot accept payments via Stripe yet.' });
    }

    const frontend = (process.env.FRONTEND_URL || 'http://localhost:4200').trim();
    const amountCents = Math.round(amountToCharge * 100);
    const commissionRate = store.commissionRate || 10;
    const applicationFeeCents = Math.round(amountCents * (commissionRate / 100));

    const tranId = `cs_${Date.now()}`;
    await Payment.findOneAndUpdate(
      { bookingId, status: 'pending' },
      {
        bookingId,
        userId: req.user._id,
        amount: amountToCharge,
        method: 'Stripe',
        status: 'pending',
        paymentType,
        transactionId: tranId,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: { name: booking.vehicleId?.name || 'Vehicle Rental' },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: applicationFeeCents,
        transfer_data: { destination: store.stripeAccountId },
      },
      mode: 'payment',
      success_url: `${frontend}/payment/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontend}/customer/bookings`,
      client_reference_id: bookingId,
      customer_email: booking.userId.email,
      metadata: { bookingId: booking._id.toString(), paymentType, tranId }
    });

    await Payment.updateOne({ transactionId: tranId }, { transactionId: session.id });
    res.json({ id: session.id, url: session.url });
  } catch (err) {
    next(err);
  }
};

// POST /api/payments/stripe/confirm
const confirmStripeTransaction = async (req, res, next) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ message: 'sessionId is required.' });

    const payment = await Payment.findOne({ transactionId: sessionId });
    if (!payment) return res.status(404).json({ message: 'Payment not found.' });

    if (payment.status === 'succeeded') return res.json({ paid: true });

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status === 'paid') {
      await markPaid(sessionId);
      return res.json({ paid: true });
    }

    res.json({ paid: false });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createPayment,
  getPayments,
  createPaywayForm,
  createPaywayQr,
  markPaywayPaid,
  paywayCallback,
  confirmPaywayTransaction,
  createStripeCheckoutSession,
  confirmStripeTransaction,
};
