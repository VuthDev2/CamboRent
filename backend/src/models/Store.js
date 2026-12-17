const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    logo: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    location: {
      address: { type: String, default: '' },
      city: { type: String, default: '' },
      coordinates: {
        lat: { type: Number, default: 0 },
        lng: { type: Number, default: 0 }
      }
    },
    contactInfo: {
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      website: { type: String, default: '' }
    },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'pending' },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    commissionRate: { type: Number, default: 10 }, // Platform takes 10% by default

    // Booking and cancellation rules (see BR-2 and BR-7).
    cancellationPolicy: { type: String, enum: ['flexible', 'moderate', 'strict'], default: 'moderate' },
    responseWindowHours: { type: Number, default: 12, min: 1, max: 72 },
    paymentWindowHours: { type: Number, default: 2, min: 1, max: 48 },
    instantBookEnabled: { type: Boolean, default: false },
    bankDetails: {
      accountName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      bankName: { type: String, default: '' }
    },
    // Stripe Connect
    stripeAccountId: { type: String, default: '' },
    stripeChargesEnabled: { type: Boolean, default: false },
    // Subscription Model (SaaS)
    subscriptionPlan: { type: String, enum: ['free_trial', 'pro', 'premium'], default: 'free_trial' },
    subscriptionStatus: { type: String, enum: ['active', 'past_due', 'cancelled', 'trial'], default: 'trial' },
    subscriptionExpiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }, // 30 day free trial
    // Liability & Insurance
    insuranceDocumentUrl: { type: String, default: '' },
    agreedToTerms: { type: Boolean, required: true, default: false }
  },
  { timestamps: true }
);

// Indexes
storeSchema.index({ ownerId: 1 });
storeSchema.index({ status: 1 });
storeSchema.index({ 'location.city': 1 });

module.exports = mongoose.model('Store', storeSchema);
