const mongoose = require('mongoose');

// Append-only history of every booking state change.
// Entries are written, never edited.
const bookingEventSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    action: {
      type: String,
      enum: ['created', 'status_change', 'payment', 'refund', 'note'],
      default: 'status_change',
    },
    from: { type: String, default: '' },
    to: { type: String, default: '' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: {
      type: String,
      enum: ['customer', 'vendor', 'admin', 'system'],
      default: 'system',
    },
    reason: { type: String, default: '' },
    meta: { type: Object, default: {} },
  },
  { timestamps: true }
);

bookingEventSchema.index({ bookingId: 1, createdAt: 1 });

// Keep the log immutable.
bookingEventSchema.pre('findOneAndUpdate', function (next) {
  next(new Error('Booking events are immutable.'));
});

module.exports = mongoose.model('BookingEvent', bookingEventSchema);
