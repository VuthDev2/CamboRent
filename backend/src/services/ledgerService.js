const LedgerEntry = require('../models/LedgerEntry');
const { round2 } = require('../utils/cancellationPolicy');

const DEFAULT_COMMISSION_RATE = 10;

const rentalBase = (booking) => {
  if (booking.rentalSubtotal !== undefined && booking.rentalSubtotal !== null) {
    return Number(booking.rentalSubtotal) || 0;
  }
  return round2(
    (Number(booking.totalPrice) || 0) -
    (Number(booking.deliveryFee) || 0) -
    (Number(booking.depositAmount) || 0)
  );
};

// Split a paid amount into rental, commission and vendor part.
const splitPayment = (booking, amount) => {
  const base = rentalBase(booking);
  const total = Number(booking.totalPrice) || 0;
  const rate = booking.commissionRate !== undefined && booking.commissionRate !== null
    ? Number(booking.commissionRate)
    : DEFAULT_COMMISSION_RATE;

  // Only the rental part carries commission. Delivery and deposit do not.
  const rentalPart = total > 0 ? round2(base * (Number(amount) / total)) : 0;
  const commission = round2(rentalPart * rate / 100);
  const vendorEarning = round2(rentalPart - commission);

  return { rentalPart, commission, vendorEarning, rate };
};

/**
 * Write ledger entries. Each entry has a unique key, so calling this twice
 * with the same payment or refund never duplicates money.
 */
const post = async (entries) => {
  const valid = (entries || []).filter((entry) => entry && entry.key && entry.type);
  if (!valid.length) return;

  await LedgerEntry.bulkWrite(
    valid.map((entry) => ({
      updateOne: {
        filter: { key: entry.key },
        update: {
          $setOnInsert: {
            key: entry.key,
            bookingId: entry.bookingId || null,
            paymentId: entry.paymentId || null,
            refundId: entry.refundId || null,
            storeId: entry.storeId || null,
            type: entry.type,
            amount: round2(entry.amount),
            currency: entry.currency || 'USD',
            description: entry.description || '',
            meta: entry.meta || {},
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );
};

// Record a successful customer payment: money in, commission, vendor earning.
const recordPayment = async (booking, payment) => {
  if (!booking || !payment) return null;

  const amount = Number(payment.amount) || 0;
  if (amount <= 0) return null;

  const { commission, vendorEarning, rate } = splitPayment(booking, amount);
  const baseKey = `booking:${booking._id}:payment:${payment._id}`;

  await post([
    {
      key: `${baseKey}:customer`,
      bookingId: booking._id,
      paymentId: payment._id,
      storeId: booking.storeId,
      type: 'customer_payment',
      amount,
      description: 'Customer payment received',
    },
    {
      key: `${baseKey}:commission`,
      bookingId: booking._id,
      paymentId: payment._id,
      storeId: booking.storeId,
      type: 'commission',
      amount: -commission,
      description: `Platform commission (${rate}%)`,
      meta: { commissionRate: rate },
    },
    {
      key: `${baseKey}:vendor`,
      bookingId: booking._id,
      paymentId: payment._id,
      storeId: booking.storeId,
      type: 'vendor_earning',
      amount: vendorEarning,
      description: 'Vendor earning for this payment',
    },
  ]);

  return { commission, vendorEarning, rate };
};

// Record a refund and reverse commission and vendor earning proportionally.
const recordRefund = async (booking, refund) => {
  if (!booking || !refund) return null;

  const amount = Number(refund.amount) || 0;
  if (amount <= 0) return null;

  const { commission, vendorEarning, rate } = splitPayment(booking, amount);
  const baseKey = `booking:${booking._id}:refund:${refund._id}`;

  await post([
    {
      key: `${baseKey}:refund`,
      bookingId: booking._id,
      refundId: refund._id,
      storeId: booking.storeId,
      type: 'refund',
      amount: -amount,
      description: refund.reason || 'Customer refund',
    },
    {
      key: `${baseKey}:commission_reversal`,
      bookingId: booking._id,
      refundId: refund._id,
      storeId: booking.storeId,
      type: 'commission_reversal',
      amount: commission,
      description: `Commission returned (${rate}%)`,
      meta: { commissionRate: rate },
    },
    {
      key: `${baseKey}:vendor_reversal`,
      bookingId: booking._id,
      refundId: refund._id,
      storeId: booking.storeId,
      type: 'vendor_reversal',
      amount: -vendorEarning,
      description: 'Vendor earning reversed by refund',
    },
  ]);

  return { commission, vendorEarning, rate };
};

// Derive a store balance from the ledger. Nothing is ever edited directly.
const getStoreBalance = async (storeId) => {
  if (!storeId) return { available: 0, pending: 0, paidOut: 0, currency: 'USD' };

  const rows = await LedgerEntry.aggregate([
    { $match: { storeId: storeId } },
    { $group: { _id: '$type', total: { $sum: '$amount' } } },
  ]);

  const totals = rows.reduce((acc, row) => {
    acc[row._id] = round2(row.total);
    return acc;
  }, {});

  const earning = totals.vendor_earning || 0;
  const reversal = totals.vendor_reversal || 0;
  const payout = totals.payout || 0;

  return {
    available: round2(earning + reversal + payout),
    pending: 0,
    paidOut: round2(Math.abs(payout)),
    currency: 'USD',
  };
};

const getBookingEntries = async (bookingId) =>
  LedgerEntry.find({ bookingId }).sort({ createdAt: 1 }).lean();

/**
 * Vendor earnings summary derived from the ledger (source of truth).
 * Available = vendor earnings from completed trips + payouts sent (negative)
 * + adjustments. Pending = vendor earnings from paid but not yet completed
 * trips. PaidOut = money already sent out. If the ledger has no earning
 * entries yet (legacy bookings), balances stay 0 and the caller falls back
 * to booking snapshots. Returns null when there is no ledger data at all.
 */
const getVendorEarnings = async (storeId) => {
  if (!storeId) return null;

  const [entries, bookings] = await Promise.all([
    LedgerEntry.find({ storeId }).sort({ createdAt: 1 }).lean(),
    require('../models/Booking')
      .find({ storeId })
      .populate('userId', 'name email')
      .populate('vehicleId', 'name brand model images image')
      .lean(),
  ]);

  const hasEarningEntries = entries.some(
    (e) => e.type === 'vendor_earning' || e.type === 'vendor_reversal'
  );
  if (!hasEarningEntries) return null;

  const bookingById = new Map(bookings.map((b) => [String(b._id), b]));
  const completedIds = new Set(
    bookings.filter((b) => b.status === 'completed').map((b) => String(b._id))
  );

  // Per-booking money split from the ledger, joined to booking display data.
  const byBooking = new Map();
  const ensure = (bookingId) => {
    const key = String(bookingId);
    if (!byBooking.has(key)) {
      byBooking.set(key, {
        gross: 0, commission: 0, net: 0, refunded: 0, paid: false, lastAt: null,
      });
    }
    return byBooking.get(key);
  };

  let payoutTotal = 0;
  let adjustmentTotal = 0;
  const payouts = [];

  for (const e of entries) {
    const amount = Number(e.amount) || 0;
    const at = e.createdAt ? new Date(e.createdAt).toISOString() : null;
    switch (e.type) {
      case 'customer_payment':
        if (e.bookingId) { const r = ensure(e.bookingId); r.gross = round2(r.gross + amount); r.paid = true; r.lastAt = at || r.lastAt; }
        break;
      case 'commission':
        if (e.bookingId) { const r = ensure(e.bookingId); r.commission = round2(r.commission - amount); r.lastAt = at || r.lastAt; }
        break;
      case 'vendor_earning':
        if (e.bookingId) { const r = ensure(e.bookingId); r.net = round2(r.net + amount); r.lastAt = at || r.lastAt; }
        break;
      case 'vendor_reversal':
        if (e.bookingId) { const r = ensure(e.bookingId); r.net = round2(r.net + amount); r.lastAt = at || r.lastAt; }
        break;
      case 'commission_reversal':
        if (e.bookingId) { const r = ensure(e.bookingId); r.commission = round2(r.commission - amount); r.lastAt = at || r.lastAt; }
        break;
      case 'refund':
        if (e.bookingId) { const r = ensure(e.bookingId); r.refunded = round2(r.refunded - amount); r.lastAt = at || r.lastAt; }
        break;
      case 'payout':
        payoutTotal = round2(payoutTotal + amount);
        payouts.push({
          id: String(e._id), date: at, amount: round2(Math.abs(amount)),
          description: e.description || '',
        });
        break;
      case 'adjustment':
        adjustmentTotal = round2(adjustmentTotal + amount);
        break;
      default:
        break;
    }
  }

  let available = 0;
  let pending = 0;
  let totalCommission = 0;
  const rows = [];

  for (const [bookingId, money] of byBooking.entries()) {
    if (!money.paid && money.net === 0 && money.gross === 0) continue;
    const b = bookingById.get(bookingId);
    if (!b) continue;
    const isCompleted = completedIds.has(bookingId);
    if (isCompleted) available = round2(available + money.net);
    else if (money.net > 0) pending = round2(pending + money.net);
    totalCommission = round2(totalCommission + money.commission);

    const vehicle = b.vehicleId && typeof b.vehicleId === 'object' ? b.vehicleId : {};
    const user = b.userId && typeof b.userId === 'object' ? b.userId : {};
    rows.push({
      id: bookingId,
      date: money.lastAt || (b.startDate ? new Date(b.startDate).toISOString() : (b.createdAt ? new Date(b.createdAt).toISOString() : new Date(0).toISOString())),
      customerName: user.name || 'Customer',
      vehicleName: vehicle.name || [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Vehicle',
      vehicleImage: vehicle.images?.[0] || vehicle.image || '',
      gross: money.gross,
      commission: money.commission,
      net: money.net,
      refunded: money.refunded,
      status: b.status || '',
      paymentStatus: b.paymentStatus || '',
      paymentMethod: b.paymentMethod || '',
      bucket: isCompleted ? 'available' : 'pending',
    });
  }

  available = round2(available + payoutTotal + adjustmentTotal);
  payouts.sort((a, b2) => new Date(b2.date || 0) - new Date(a.date || 0));
  rows.sort((a, b2) => new Date(b2.date) - new Date(a.date));

  return {
    balance: {
      available,
      pending,
      paidOut: round2(Math.abs(payoutTotal)),
      commission: totalCommission,
      currency: 'USD',
    },
    rows,
    payouts,
    source: 'ledger',
  };
};

module.exports = {
  DEFAULT_COMMISSION_RATE,
  rentalBase,
  splitPayment,
  post,
  recordPayment,
  recordRefund,
  getStoreBalance,
  getBookingEntries,
  getVendorEarnings,
};
