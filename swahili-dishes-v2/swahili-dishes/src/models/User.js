'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const ROLES = ['customer', 'staff', 'manager', 'admin', 'superadmin'];
const LOYALTY_TIERS = ['shell', 'coral', 'sultan'];

const addressSchema = new mongoose.Schema({
  label: { type: String, maxlength: 50 },
  street: { type: String, required: true, maxlength: 200 },
  area: { type: String, required: true, maxlength: 100 },
  city: { type: String, default: 'Nairobi', maxlength: 100 },
  instructions: { type: String, maxlength: 300 },
  coordinates: {
    lat: Number,
    lng: Number,
  },
  isDefault: { type: Boolean, default: false },
}, { _id: true });

const userSchema = new mongoose.Schema({
  // ── Identity
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name too long'],
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name too long'],
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    maxlength: 254,
  },
  phone: {
    type: String,
    trim: true,
    match: [/^\+?[0-9]{10,15}$/, 'Invalid phone number'],
    maxlength: 16,
  },
  avatar: {
    url: String,
    publicId: String,
  },

  // ── Auth
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false,
  },
  role: {
    type: String,
    enum: ROLES,
    default: 'customer',
  },

  // ── Security
  passwordChangedAt: Date,
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  emailVerificationToken: { type: String, select: false },
  emailVerifiedAt: Date,
  isEmailVerified: { type: Boolean, default: false },
  refreshToken: { type: String, select: false },
  loginAttempts: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, select: false },
  lastLoginAt: Date,
  lastLoginIp: { type: String, select: false },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret: { type: String, select: false },
  isActive: { type: Boolean, default: true },

  // ── Loyalty
  loyalty: {
    tier: { type: String, enum: LOYALTY_TIERS, default: 'shell' },
    points: { type: Number, default: 0, min: 0 },
    totalEarned: { type: Number, default: 0, min: 0 },
    totalRedeemed: { type: Number, default: 0, min: 0 },
    streakDays: { type: Number, default: 0 },
    lastOrderDate: Date,
    tierUpgradedAt: Date,
    pointsExpiresAt: Date,
    referralCode: { type: String, sparse: true },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    referralCount: { type: Number, default: 0 },
  },

  // ── Profile
  addresses: { type: [addressSchema], default: [] },
  preferences: {
    dietaryRestrictions: [{ type: String, enum: ['vegetarian', 'vegan', 'halal', 'gluten-free', 'nut-free'] }],
    spiceLevel: { type: String, enum: ['mild', 'medium', 'hot', 'extra-hot'], default: 'medium' },
    notifications: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
      push: { type: Boolean, default: true },
    },
  },
  theme: { type: String, default: 'modern-coastal' },
}, {
  timestamps: true,
  toJSON: {
    transform(doc, ret) {
      delete ret.password;
      delete ret.passwordResetToken;
      delete ret.passwordResetExpires;
      delete ret.emailVerificationToken;
      delete ret.refreshToken;
      delete ret.loginAttempts;
      delete ret.lockUntil;
      delete ret.lastLoginIp;
      delete ret.twoFactorSecret;
      return ret;
    },
  },
});

// ── Indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ 'loyalty.referralCode': 1 }, { sparse: true });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ createdAt: -1 });

// ── Virtual
userSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

// ── Pre-save: hash password
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  if (this.isNew) return next();
  this.passwordChangedAt = new Date(Date.now() - 1000);
  next();
});

// ── Pre-save: generate referral code
userSchema.pre('save', async function (next) {
  if (this.isNew && !this.loyalty.referralCode) {
    this.loyalty.referralCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  }
  next();
});

// ── Methods
userSchema.methods.correctPassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.isLocked = function () {
  return !!(this.lockUntil && this.lockUntil > Date.now());
};

userSchema.methods.incLoginAttempts = async function () {
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({ $set: { loginAttempts: 1 }, $unset: { lockUntil: 1 } });
  }
  const updates = { $inc: { loginAttempts: 1 } };
  if (this.loginAttempts + 1 >= 5 && !this.isLocked()) {
    updates.$set = { lockUntil: Date.now() + 15 * 60 * 1000 }; // 15 min lock
  }
  return this.updateOne(updates);
};

userSchema.methods.changedPasswordAfter = function (jwtTimestamp) {
  if (this.passwordChangedAt) {
    return parseInt(this.passwordChangedAt.getTime() / 1000, 10) > jwtTimestamp;
  }
  return false;
};

userSchema.methods.createPasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString('hex');
  this.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  this.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  return resetToken;
};

userSchema.methods.createEmailVerificationToken = function () {
  const token = crypto.randomBytes(32).toString('hex');
  this.emailVerificationToken = crypto.createHash('sha256').update(token).digest('hex');
  return token;
};

// ── Loyalty tier upgrade
userSchema.methods.updateLoyaltyTier = function () {
  const pts = this.loyalty.totalEarned;
  let tier = 'shell';
  if (pts >= 2000) tier = 'sultan';
  else if (pts >= 500) tier = 'coral';

  if (this.loyalty.tier !== tier) {
    this.loyalty.tier = tier;
    this.loyalty.tierUpgradedAt = new Date();
  }
};

const User = mongoose.model('User', userSchema);
module.exports = User;
