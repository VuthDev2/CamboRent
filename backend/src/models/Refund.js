const mongoose = require('mongoose');

const refundSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD' },
    reason: { type: String, default: '' },
    // Cancellation policy preset used to calculate this refund.
    policyPreset: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'processed', 'failed'],
      default: 'pending',
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    processedAt: { type: Date, default: null },
    gatewayRef: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

refundSchema.index({ bookingId: 1 });
refundSchema.index({ userId: 1, createdAt: -1 });
refundSchema.index({ status: 1 });

module.exports = mongoose.model('Refund', refundSchema);
