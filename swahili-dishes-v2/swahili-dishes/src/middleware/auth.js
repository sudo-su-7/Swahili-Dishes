'use strict';

const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const User = require('../models/User');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');

const verify = promisify(jwt.verify);

// ── Protect: verify JWT and attach user to request
async function protect(req, res, next) {
  try {
    // 1. Get token
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return ApiResponse.unauthorized(res, 'No authentication token provided');
    }

    // 2. Verify token
    let decoded;
    try {
      decoded = await verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return ApiResponse.unauthorized(res, 'Token expired. Please refresh.');
      }
      return ApiResponse.unauthorized(res, 'Invalid token');
    }

    // 3. Check user still exists
    const user = await User.findById(decoded.id).select(
      '+passwordChangedAt +loginAttempts +lockUntil'
    );

    if (!user) {
      return ApiResponse.unauthorized(res, 'User no longer exists');
    }

    // 4. Check account is active
    if (!user.isActive) {
      return ApiResponse.unauthorized(res, 'Account has been deactivated');
    }

    // 5. Check account is not locked
    if (user.isLocked()) {
      return ApiResponse.unauthorized(res, 'Account temporarily locked. Try again later.');
    }

    // 6. Check password not changed after token issued
    if (user.changedPasswordAfter(decoded.iat)) {
      return ApiResponse.unauthorized(res, 'Password recently changed. Please log in again.');
    }

    // 7. Attach to request
    req.user = user;
    req.userId = user._id;
    next();
  } catch (err) {
    logger.error(`Auth middleware error: ${err.message}`);
    return ApiResponse.error(res, 'Authentication error', 500);
  }
}

// ── Optional: attach user if token present but don't block
async function optionalAuth(req, res, next) {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (token) {
      const decoded = await verify(token, process.env.JWT_SECRET).catch(() => null);
      if (decoded) {
        const user = await User.findById(decoded.id);
        if (user?.isActive) req.user = user;
      }
    }
  } catch { /* silent */ }
  next();
}

// ── RBAC: restrict to specific roles
function restrictTo(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return ApiResponse.unauthorized(res);
    }
    if (!roles.includes(req.user.role)) {
      logger.warn({
        event: 'rbac_violation',
        userId: req.user._id,
        role: req.user.role,
        requiredRoles: roles,
        path: req.path,
        ip: req.ip,
      });
      return ApiResponse.forbidden(res, `Role '${req.user.role}' is not authorised for this action`);
    }
    next();
  };
}

// ── Verify email is confirmed before sensitive actions
function requireVerifiedEmail(req, res, next) {
  if (!req.user?.isEmailVerified) {
    return ApiResponse.forbidden(res, 'Please verify your email address first');
  }
  next();
}

// ── Ownership check: user can only access their own resources
function isOwner(userIdField = 'customer') {
  return (req, res, next) => {
    const resourceUserId = req.resource?.[userIdField]?.toString();
    const requestUserId = req.user?._id?.toString();
    const isAdminOrAbove = ['admin', 'superadmin', 'manager'].includes(req.user?.role);

    if (!isAdminOrAbove && resourceUserId !== requestUserId) {
      return ApiResponse.forbidden(res, 'You do not have permission to access this resource');
    }
    next();
  };
}

module.exports = { protect, optionalAuth, restrictTo, requireVerifiedEmail, isOwner };
