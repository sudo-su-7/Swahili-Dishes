'use strict';

const crypto = require('crypto');
const User = require('../models/User');
const { issueTokens, revokeTokens, refreshAccessToken } = require('../services/authService');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../services/emailService');
const { processReferral } = require('../services/loyaltyService');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');

// ── Register
exports.register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, phone, password, referralCode } = req.body;

    // Check duplicate
    const existing = await User.findOne({ email });
    if (existing) {
      return ApiResponse.error(res, 'An account with this email already exists', 409);
    }

    const user = await User.create({ firstName, lastName, email, phone, password });

    // Email verification
    const verifyToken = user.createEmailVerificationToken();
    await user.save({ validateBeforeSave: false });
    await sendVerificationEmail(user, verifyToken);

    // Process referral (non-blocking)
    if (referralCode) {
      processReferral(referralCode, user._id).catch((err) =>
        logger.warn(`Referral processing failed: ${err.message}`)
      );
    }

    logger.info({ event: 'user_registered', userId: user._id, email: user.email, ip: req.ip });

    return ApiResponse.created(res, {
      message: 'Account created. Please verify your email to continue.',
      userId: user._id,
    }, 'Registration successful');
  } catch (err) {
    next(err);
  }
};

// ── Login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email })
      .select('+password +loginAttempts +lockUntil +lastLoginIp');

    // Account locked
    if (user?.isLocked()) {
      return ApiResponse.error(res, 'Account temporarily locked due to too many failed attempts. Try again in 15 minutes.', 423);
    }

    // Invalid credentials — intentionally vague message
    if (!user || !(await user.correctPassword(password))) {
      if (user) await user.incLoginAttempts();
      logger.warn({ event: 'login_failed', email, ip: req.ip });
      return ApiResponse.unauthorized(res, 'Invalid email or password');
    }

    if (!user.isActive) {
      return ApiResponse.unauthorized(res, 'Account deactivated. Contact support.');
    }

    // Reset login attempts on success
    if (user.loginAttempts > 0) {
      await user.updateOne({ $set: { loginAttempts: 0 }, $unset: { lockUntil: 1 } });
    }

    user.lastLoginAt = new Date();
    user.lastLoginIp = req.ip;
    await user.save({ validateBeforeSave: false });

    const tokens = await issueTokens(user, res);

    logger.info({ event: 'user_login', userId: user._id, ip: req.ip });

    return ApiResponse.success(res, {
      accessToken: tokens.accessToken,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        loyalty: user.loyalty,
        isEmailVerified: user.isEmailVerified,
        theme: user.theme,
      },
    }, 'Login successful');
  } catch (err) {
    next(err);
  }
};

// ── Logout
exports.logout = async (req, res, next) => {
  try {
    await revokeTokens(req.user._id, res);
    logger.info({ event: 'user_logout', userId: req.user._id });
    return ApiResponse.success(res, null, 'Logged out successfully');
  } catch (err) {
    next(err);
  }
};

// ── Refresh token
exports.refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) return ApiResponse.unauthorized(res, 'No refresh token provided');

    const accessToken = await refreshAccessToken(token);

    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000,
    });

    return ApiResponse.success(res, { accessToken }, 'Token refreshed');
  } catch (err) {
    next(err);
  }
};

// ── Verify email
exports.verifyEmail = async (req, res, next) => {
  try {
    const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await User.findOne({ emailVerificationToken: hashed }).select('+emailVerificationToken');

    if (!user) {
      return ApiResponse.error(res, 'Invalid or expired verification link', 400);
    }

    user.isEmailVerified = true;
    user.emailVerifiedAt = new Date();
    user.emailVerificationToken = undefined;
    await user.save({ validateBeforeSave: false });

    logger.info({ event: 'email_verified', userId: user._id });

    // Redirect to frontend
    return res.redirect(`${process.env.APP_URL}/?verified=true`);
  } catch (err) {
    next(err);
  }
};

// ── Forgot password
exports.forgotPassword = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email });

    // Always respond 200 to prevent email enumeration
    const genericMessage = 'If an account exists, a reset link has been sent.';

    if (!user) {
      return ApiResponse.success(res, null, genericMessage);
    }

    const resetToken = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });

    await sendPasswordResetEmail(user, resetToken);

    logger.info({ event: 'password_reset_requested', userId: user._id, ip: req.ip });

    return ApiResponse.success(res, null, genericMessage);
  } catch (err) {
    next(err);
  }
};

// ── Reset password
exports.resetPassword = async (req, res, next) => {
  try {
    const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: Date.now() },
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user) {
      return ApiResponse.error(res, 'Invalid or expired reset token', 400);
    }

    user.password = req.body.password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    await revokeTokens(user._id, res);

    logger.info({ event: 'password_reset', userId: user._id, ip: req.ip });

    return ApiResponse.success(res, null, 'Password reset successfully. Please log in.');
  } catch (err) {
    next(err);
  }
};

// ── Get current user
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    return ApiResponse.success(res, { user });
  } catch (err) {
    next(err);
  }
};

// ── Change password (authenticated)
exports.changePassword = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+password');

    if (!(await user.correctPassword(req.body.currentPassword))) {
      return ApiResponse.error(res, 'Current password is incorrect', 400);
    }

    user.password = req.body.newPassword;
    await user.save();

    await revokeTokens(user._id, res);

    logger.info({ event: 'password_changed', userId: user._id, ip: req.ip });

    return ApiResponse.success(res, null, 'Password changed. Please log in again.');
  } catch (err) {
    next(err);
  }
};
