const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: function() { return this.authProvider === 'local'; }, select: false },
    phone: { type: String, default: '' },
    role: { type: String, enum: ['customer', 'admin', 'store_owner'], default: 'customer' },
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    avatar: { type: String, default: '' },
    idDocumentUrl: { type: String, default: '' },
    selfieUrl: { type: String, default: '' },
    idType: { type: String, enum: ['national_id', 'passport', 'driving_license'], default: 'national_id' },
    idStatus: { type: String, enum: ['unverified', 'pending', 'verified', 'rejected'], default: 'unverified' },
    idVerified: { type: Boolean, default: false },
    idRejectionReason: { type: String, default: '' },
    idVerifiedAt: { type: Date, default: null },
    idVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    phoneVerified: { type: Boolean, default: false },
    phoneOtpCode: { type: String, default: undefined },
    phoneOtpExpires: { type: Date, default: undefined },
    isActive: { type: Boolean, default: true },
    strikes: { type: Number, default: 0 },
    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, default: undefined },
    emailVerificationExpires: { type: Date, default: undefined },
    resetPasswordToken: { type: String, default: undefined },
    resetPasswordExpires: { type: Date, default: undefined },
    authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
    googleId: { type: String, sparse: true, unique: true },
    refreshToken: { type: String, select: false },
  },
  { timestamps: true }
);

// Performance Indexes
// Admin: filter users by role
userSchema.index({ role: 1 });
// Admin: filter active/inactive users
userSchema.index({ isActive: 1 });
// Admin: filter users by KYC verification status
userSchema.index({ idStatus: 1 });
// Auth: look up email verification tokens quickly
userSchema.index({ emailVerificationToken: 1 }, { sparse: true });
// Auth: look up password reset tokens quickly
userSchema.index({ resetPasswordToken: 1 }, { sparse: true });

// Mongoose 8+ async pre-save without next()
userSchema.pre('save', async function () {
  if (!this.isModified('passwordHash')) return;
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

userSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.refreshToken;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
