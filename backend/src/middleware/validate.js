const { body, param, query, validationResult } = require('express-validator');

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: 'Validation error', errors: errors.array() });
  }
  next();
};

const registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  handleValidation,
];

const loginRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidation,
];

const verifyEmailRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('code').matches(/^\d{6}$/).withMessage('Verification code must be 6 digits'),
  handleValidation,
];

const resendVerificationRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  handleValidation,
];

const forgotPasswordRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  handleValidation,
];

const resetPasswordRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('otp').matches(/^\d{6}$/).withMessage('OTP must be 6 digits'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  handleValidation,
];

const verifyResetOtpRules = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('otp').matches(/^\d{6}$/).withMessage('OTP must be 6 digits'),
  handleValidation,
];

const changePasswordRules = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  handleValidation,
];

const createVehicleRules = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('brand').trim().notEmpty().withMessage('Brand is required'),
  body('model').trim().notEmpty().withMessage('Model is required'),
  body('year').isInt({ min: 1900, max: 2100 }).withMessage('Valid year is required'),
  body('type').isIn(['Car', 'SUV', 'Van', 'Truck', 'Motorcycle', 'Bike', 'E-Bike', 'Tuk-Tuk']).withMessage('Invalid vehicle type'),
  body('fuel').isIn(['Petrol', 'Diesel', 'Hybrid', 'Electric', 'N/A']).withMessage('Invalid fuel type'),
  body('transmission').isIn(['Automatic', 'Manual']).withMessage('Invalid transmission'),
  body('seats').isInt({ min: 1 }).withMessage('Seats must be at least 1'),
  body('location').trim().notEmpty().withMessage('Location is required'),
  body('pricing').isObject().withMessage('Pricing is required'),
  body('pricing.hour').optional().isFloat({ min: 0 }),
  body('pricing.day').optional().isFloat({ min: 0 }),
  body('pricing.week').optional().isFloat({ min: 0 }),
  body('pricing.month').optional().isFloat({ min: 0 }),
  body('pricing.year').optional().isFloat({ min: 0 }),
  handleValidation,
];

const mongoIdRule = (field = 'id') => [
  param(field).isMongoId().withMessage(`Invalid ${field}`),
  handleValidation,
];

const createBookingRules = [
  body('vehicleId').isMongoId().withMessage('Valid vehicle ID is required'),
  body('startDate').isISO8601().withMessage('Valid start date is required'),
  body('endDate').isISO8601().withMessage('Valid end date is required'),
  body('rentalType').isIn(['hour', 'day', 'week', 'month', 'year']).withMessage('Invalid rental type'),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('promoCode').optional().trim(),
  body('notes').optional().trim(),
  body('paymentMethod').optional().isIn(['online', 'pay_at_store']).withMessage('Invalid payment method'),
  handleValidation,
];

const createPaymentRules = [
  body('bookingId').isMongoId().withMessage('Valid booking ID is required'),
  body('method').isIn(['Card', 'PayPal', 'Cash', 'ABA Pay', 'Wing', 'pay_at_store']).withMessage('Invalid payment method'),
  handleValidation,
];

const createReviewRules = [
  body('bookingId').isMongoId().withMessage('Valid booking ID is required'),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('comment').optional().trim(),
  handleValidation,
];

const createPromotionRules = [
  body('code').trim().notEmpty().withMessage('Code is required'),
  body('discountType').isIn(['percent', 'fixed']).withMessage('Discount type must be percent or fixed'),
  body('value').isFloat({ min: 0 }).withMessage('Value must be a positive number'),
  body('minAmount').optional().isFloat({ min: 0 }),
  body('maxUses').optional().isInt({ min: 1 }),
  body('expiresAt').optional().isISO8601(),
  handleValidation,
];

const updateUserRules = [
  body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
  body('phone').optional().trim(),
  body('avatar').optional().trim(),
  body('role').optional().isIn(['customer', 'admin']).withMessage('Invalid role'),
  body('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
  handleValidation,
];

const updateBookingStatusRules = [
  body('status').isIn(['pending', 'pending_approval', 'confirmed', 'active', 'cancelled', 'completed']).withMessage('Invalid status'),
  handleValidation,
];

const applyForStoreRules = [
  body('name').trim().notEmpty().withMessage('Store name is required'),
  body('description').optional().trim(),
  body('contactInfo.phone').optional().trim(),
  body('contactInfo.email').optional().isEmail().withMessage('Invalid contact email'),
  body('contactInfo.website').optional().trim(),
  body('location.address').optional().trim(),
  body('location.city').optional().trim(),
  body('bankDetails.accountName').optional().trim(),
  body('bankDetails.accountNumber').optional().trim(),
  body('bankDetails.bankName').optional().trim(),
  body('agreedToTerms')
    .custom((val) => val === true || val === 'true')
    .withMessage('You must agree to the terms and conditions.'),
  handleValidation,
];

const updateStoreRules = [
  body('name').optional().trim().notEmpty().withMessage('Store name cannot be empty'),
  body('description').optional({ checkFalsy: true }).trim(),
  body('contactInfo.phone').optional({ checkFalsy: true }).trim(),
  body('contactInfo.email').optional({ checkFalsy: true }).isEmail().withMessage('Invalid contact email'),
  body('contactInfo.website').optional({ checkFalsy: true }).trim(),
  body('location.address').optional({ checkFalsy: true }).trim(),
  body('location.city').optional({ checkFalsy: true }).trim(),
  body('bankDetails.accountName').optional({ checkFalsy: true }).trim(),
  body('bankDetails.accountNumber').optional({ checkFalsy: true }).trim(),
  body('bankDetails.bankName').optional({ checkFalsy: true }).trim(),
  handleValidation,
];

module.exports = {
  registerRules,
  loginRules,
  verifyEmailRules,
  resendVerificationRules,
  forgotPasswordRules,
  verifyResetOtpRules,
  resetPasswordRules,
  changePasswordRules,
  createVehicleRules,
  createBookingRules,
  createPaymentRules,
  createReviewRules,
  createPromotionRules,
  updateUserRules,
  updateBookingStatusRules,
  applyForStoreRules,
  updateStoreRules,
  mongoIdRule,
};
