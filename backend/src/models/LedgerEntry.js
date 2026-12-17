const mongoose = require('mongoose');

// Append-only money ledger. Balances are derived from these entries.
// Positive amounts add money to the account; negative amounts take money away.
const ledgerEntrySchema = new mongoose.Schema(
  {
    // Unique idempotency key, for example "booking:abc:payment:123:commission".
    key: { type: String, required: true, unique: true },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    refundId: { type: mongoose.Schema.Types.ObjectId, ref: 'Refund', default: null },
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    type: {
      type: String,
      required: true,
      enum: [
        'customer_payment',
        'commission',
        'vendor_earning',
        'refund',
        'commission_reversal',
        'vendor_reversal',
        'payout',
        'adjustment',
      ],
    },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    description: { type: String, default: '' },
    meta: { type: Object, default: {} },
  },
  { timestamps: true }
);

ledgerEntrySchema.index({ bookingId: 1 });
ledgerEntrySchema.index({ storeId: 1, type: 1 });
ledgerEntrySchema.index({ storeId: 1, createdAt: -1 });

ledgerEntrySchema.pre('findOneAndUpdate', function (next) {
  next(new Error('Ledger entries are immutable.'));
});
ledgerEntrySchema.pre('deleteOne', function (next) {
  next(new Error('Ledger entries cannot be deleted.'));
});

module.exports = mongoose.model('LedgerEntry', ledgerEntrySchema);
