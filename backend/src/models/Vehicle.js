const mongoose = require('mongoose');

const pricingSchema = new mongoose.Schema(
  {
    hour:  { type: Number, default: 0 },
    day:   { type: Number, default: 0 },
    week:  { type: Number, default: 0 },
    month: { type: Number, default: 0 },
    year:  { type: Number, default: 0 },
  },
  { _id: false }
);

const vehicleSchema = new mongoose.Schema(
  {
    name:         { type: String, required: true, trim: true },
    storeId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: false }, // Set required: true later when fully migrated
    brand:        { type: String, required: true, trim: true },
    model:        { type: String, required: true, trim: true },
    year:         { type: Number, required: true },
    type:         { type: String, required: true, enum: ['Car', 'Sedan', 'SUV', 'Van', 'Truck', 'Motorcycle', 'Scooter', 'Bike', 'E-Bike', 'Tuk-Tuk'] },
    fuel:         { type: String, required: true, enum: ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'N/A'] },
    transmission: { type: String, required: true, enum: ['Automatic', 'Manual'] },
    seats:        { type: Number, required: true },
    location:     { type: String, required: true },
    description:  { type: String, default: '' },
    images:       [{ type: String }],
    available:    { type: Boolean, default: true },
    instantBook:  { type: Boolean, default: true }, // Recommendation 4
    rating:       { type: Number, default: 0, min: 0, max: 5 },
    trips:        { type: Number, default: 0 },
    pricing:      { type: pricingSchema, required: true },
    weekendRate:  { type: Number, default: 0 }, // Dynamic Pricing
    features:     [{ type: String }],
    stockCount:   { type: Number, default: 1 },
    securityDeposit: { type: Number, default: 0 },
    hasGpsTracking: { type: Boolean, default: true }, // Anti-theft GPS tracking
    gpsImei:      { type: String, default: '' },
    licensePlate: { type: String, default: '' },
    requiresPassportOrDeposit: { type: Boolean, default: true },
    depositOptions: [{ type: String, enum: ['cash', 'passport', 'aba_transfer'], default: 'cash' }],
    storePlan:    { type: String, enum: ['free_trial', 'pro', 'premium'], default: 'free_trial' }, // Denormalized for info
    storePriority: { type: Number, default: 0 }, // 100 for premium, 0 for others. Used for fast sorting.
  },
  { timestamps: true }
);

// Performance Indices
vehicleSchema.index({ type: 1, available: 1 });
vehicleSchema.index({ storeId: 1 });
vehicleSchema.index({ 'pricing.day': 1 });
vehicleSchema.index({ rating: -1 });
vehicleSchema.index({ name: 'text', brand: 'text', model: 'text', location: 'text' });

module.exports = mongoose.model('Vehicle', vehicleSchema);
