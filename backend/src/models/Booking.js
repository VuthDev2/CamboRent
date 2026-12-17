const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    userId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    vehicleId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    storeId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: false },
    startDate:     { type: Date, required: true },
    endDate:       { type: Date, required: true },
    rentalType:    { type: String, enum: ['hour', 'day', 'week', 'month', 'year'], required: true },
    quantity:      { type: Number, required: true, min: 1 }, // number of vehicles
    totalPrice:    { type: Number, required: true, min: 0 },
    status: {
      type: String,
      // Old values are kept so existing bookings and screens stay valid.
      enum: [
        'pending', 'pending_approval', 'confirmed', 'active', 'cancelled', 'completed',
        'requested', 'awaiting_payment', 'declined', 'expired', 'no_show',
        'cancelled_by_customer', 'cancelled_by_vendor', 'disputed', 'resolved',
      ],
      default: 'pending',
    },

    // Price and commission snapshot, frozen when the booking is created.
    rentalSubtotal:   { type: Number, default: 0 },
    commissionRate:   { type: Number, default: null },
    commissionAmount: { type: Number, default: 0 },
    vendorAmount:     { type: Number, default: 0 },

    // Cancellation policy copy, frozen when the booking is created.
    cancellationPolicy: {
      preset: { type: String, default: '' },
      label:  { type: String, default: '' },
      tiers:  [{ minHours: Number, percent: Number, _id: false }],
    },
    responseWindowHours: { type: Number, default: 12 },
    paymentWindowHours:  { type: Number, default: 2 },
    responseDeadline:    { type: Date, default: null },
    paymentDeadline:     { type: Date, default: null },

    // Cancellation and refund trail.
    cancelledBy:        { type: String, enum: ['customer', 'vendor', 'admin', 'system', ''], default: '' },
    cancellationReason: { type: String, default: '' },
    refundAmount:       { type: Number, default: 0 },
    refundedAt:         { type: Date, default: null },

    paymentMethod: { type: String, enum: ['online', 'pay_at_store'], default: 'online' },
    paymentStatus: { type: String, enum: ['unpaid', 'partially_paid', 'paid', 'refunded'], default: 'unpaid' },
    paymentType:   { type: String, enum: ['full', 'deposit'], default: 'full' },
    amountPaid:    { type: Number, default: 0 },
    balanceDue:    { type: Number, default: 0 },
    notes:         { type: String, default: '' },
    promoCode:     { type: String, default: '' },
    discount:      { type: Number, default: 0 },
    documents:     [{
      url: { type: String, required: true },
      originalName: { type: String, required: true },
    }],
    // Delivery & Pickup (Cambodia Hotels / Airports)
    deliveryType: { type: String, enum: ['pickup_at_store', 'hotel_delivery', 'airport_pickup'], default: 'pickup_at_store' },
    deliveryDetails: {
      hotelName: { type: String, default: '' },
      roomNumber: { type: String, default: '' },
      flightNumber: { type: String, default: '' },
      arrivalTime: { type: String, default: '' },
      dropoffAddress: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    deliveryFee: { type: Number, default: 0 },

    // Security Deposit (Anti-Theft / Guarantee)
    depositStatus: { type: String, enum: ['pending', 'held_cash', 'held_passport', 'held_digital', 'refunded', 'retained_damages'], default: 'pending' },
    depositMethod: { type: String, enum: ['cash_at_store', 'original_passport', 'online_khqr', 'none'], default: 'cash_at_store' },
    depositAmount: { type: Number, default: 0 },

    // Pre-rental & Post-rental Damage Inspection Checklists
    handoverInspection: {
      odometer: { type: Number, default: 0 },
      fuelLevel: { type: String, enum: ['empty', '1/4', '1/2', '3/4', 'full'], default: 'full' },
      photos: [{ type: String }],
      notes: { type: String, default: '' },
      checkedAt: { type: Date, default: null },
      checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
    returnInspection: {
      odometer: { type: Number, default: 0 },
      fuelLevel: { type: String, enum: ['empty', '1/4', '1/2', '3/4', 'full'], default: 'full' },
      photos: [{ type: String }],
      notes: { type: String, default: '' },
      damagesFound: { type: Boolean, default: false },
      repairCost: { type: Number, default: 0 },
      checkedAt: { type: Date, default: null },
      checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
  },
  { timestamps: true }
);

// Performance Indexes
// Fetch all bookings for a user (dashboard, history)
bookingSchema.index({ userId: 1, createdAt: -1 });
// Fetch all bookings for a vehicle (admin, availability check)
bookingSchema.index({ vehicleId: 1, status: 1 });
// Fetch all bookings for a specific store
bookingSchema.index({ storeId: 1, createdAt: -1 });
// Filter bookings by status (admin panel)
bookingSchema.index({ status: 1, createdAt: -1 });
// Filter bookings by payment status
bookingSchema.index({ paymentStatus: 1 });
// Compound: user + status (user's active/pending bookings)
bookingSchema.index({ userId: 1, status: 1 });
// Date range queries (availability)
bookingSchema.index({ startDate: 1, endDate: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
