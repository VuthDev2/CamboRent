const mongoose = require('mongoose');

// Manual date block set by a vendor (maintenance, personal use).
const availabilityBlockSchema = new mongoose.Schema(
  {
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, default: 'manual_block' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

availabilityBlockSchema.index({ vehicleId: 1, startDate: 1, endDate: 1 });
availabilityBlockSchema.index({ storeId: 1, startDate: 1 });

module.exports = mongoose.model('AvailabilityBlock', availabilityBlockSchema);
