const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Refund = require('../models/Refund');
const Notification = require('../models/Notification');
const BookingEvent = require('../models/BookingEvent');
const ledgerService = require('../services/ledgerService');
const { quoteRefund, round2 } = require('../utils/cancellationPolicy');

// GET /api/v1/refunds/quote/:bookingId
// Returns the refund amount for the stored cancellation policy. No money moves.
const getRefundQuote = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isVendor = req.user.role === 'store_owner' &&
      booking.storeId && booking.storeId.toString() === String(req.user.storeId);
    if (!isOwner && !isVendor && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const quote = quoteRefund({
      totalPrice: booking.totalPrice,
      policy: booking.cancellationPolicy,
      pickupAt: booking.startDate,
    });

    const alreadyRefunded = round2(booking.refundAmount || 0);
    const remaining = round2((booking.amountPaid || 0) - alreadyRefunded);
    const refundable = Math.max(0, Math.min(quote.refundAmount, remaining));

    res.json({
      ...quote,
      alreadyRefunded,
      remainingPaid: remaining,
      refundable,
      policy: booking.cancellationPolicy || null,
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/refunds  (admin)
const createRefund = async (req, res, next) => {
  try {
    const { bookingId, amount, reason = '', status = 'processed', gatewayRef = '' } = req.body;
    if (!bookingId) return res.status(400).json({ message: 'bookingId is required.' });

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    const paid = Number(booking.amountPaid) || 0;
    const alreadyRefunded = round2(booking.refundAmount || 0);
    const remaining = round2(paid - alreadyRefunded);
    if (remaining <= 0) {
      return res.status(400).json({ message: 'This booking has no refundable amount left.' });
    }

    let refundAmount = amount === undefined || amount === null
      ? quoteRefund({
          totalPrice: booking.totalPrice,
          policy: booking.cancellationPolicy,
          pickupAt: booking.startDate,
        }).refundAmount
      : round2(amount);

    refundAmount = Math.min(refundAmount, remaining);
    if (refundAmount <= 0) {
      return res.status(400).json({ message: 'The refund amount must be more than zero.' });
    }

    const payment = await Payment.findOne({ bookingId: booking._id, status: 'succeeded' })
      .sort({ createdAt: -1 });

    const refund = await Refund.create({
      bookingId: booking._id,
      paymentId: payment ? payment._id : null,
      userId: booking.userId,
      amount: refundAmount,
      reason,
      policyPreset: (booking.cancellationPolicy && booking.cancellationPolicy.preset) || '',
      status: ['pending', 'processed', 'failed'].includes(status) ? status : 'processed',
      requestedBy: req.user._id,
      processedBy: status === 'processed' ? req.user._id : null,
      processedAt: status === 'processed' ? new Date() : null,
      gatewayRef,
    });

    if (refund.status === 'processed') {
      await ledgerService.recordRefund(booking, refund);

      const newRefunded = round2(alreadyRefunded + refundAmount);
      booking.refundAmount = newRefunded;
      booking.refundedAt = new Date();
      if (newRefunded >= paid) {
        booking.paymentStatus = 'refunded';
        await Payment.updateMany(
          { bookingId: booking._id, status: 'succeeded' },
          { $set: { status: 'refunded' } }
        );
      }
      await booking.save();
    }

    await BookingEvent.create({
      bookingId: booking._id,
      action: 'refund',
      from: booking.status,
      to: booking.status,
      actorId: req.user._id,
      actorRole: 'admin',
      reason,
      meta: { refundId: refund._id, amount: refundAmount, status: refund.status },
    });

    await Notification.create({
      userId: booking.userId,
      title: 'Refund Recorded',
      message: `A refund of ${refundAmount} USD has been recorded for your booking.`,
      type: 'booking',
      link: '/customer/bookings',
    });

    res.status(201).json({ refund, booking });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/refunds/booking/:bookingId
const getBookingRefunds = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.bookingId).select('userId storeId');
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });

    const isOwner = booking.userId.toString() === req.user._id.toString();
    const isVendor = req.user.role === 'store_owner' &&
      booking.storeId && booking.storeId.toString() === String(req.user.storeId);
    if (!isOwner && !isVendor && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const refunds = await Refund.find({ bookingId: booking._id }).sort({ createdAt: -1 });
    res.json({ refunds });
  } catch (err) {
    next(err);
  }
};

module.exports = { getRefundQuote, createRefund, getBookingRefunds };
