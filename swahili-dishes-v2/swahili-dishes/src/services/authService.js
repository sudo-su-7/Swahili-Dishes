'use strict';

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const { cacheSet, cacheDel } = require('../config/redis');
const logger = require('../utils/logger');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
};

function signAccessToken(userId, role) {
  return jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
}

function signRefreshToken(userId) {
  return jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
}

function parseExpiry(expiry) {
  // '15m' → 900, '7d' → 604800
  const unit = expiry.slice(-1);
  const val = parseInt(expiry.slice(0, -1), 10);
  const map = { s: 1, m: 60, h: 3600, d: 86400 };
  return val * (map[unit] || 60);
}

async function issueTokens(user, res) {
  const accessToken = signAccessToken(user._id, user.role);
  const refreshToken = signRefreshToken(user._id);

  // Store hashed refresh token in DB
  user.refreshToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save({ validateBeforeSave: false });

  // Cache user session in Redis
  await cacheSet(
    `session:${user._id}`,
    { userId: user._id, role: user.role },
    parseExpiry(process.env.JWT_REFRESH_EXPIRES_IN || '7d')
  );

  // Set HTTP-only cookies
  res.cookie('accessToken', accessToken, {
    ...COOKIE_OPTIONS,
    maxAge: parseExpiry(process.env.JWT_EXPIRES_IN || '15m') * 1000,
  });

  res.cookie('refreshToken', refreshToken, {
    ...COOKIE_OPTIONS,
    maxAge: parseExpiry(process.env.JWT_REFRESH_EXPIRES_IN || '7d') * 1000,
  });

  return { accessToken, refreshToken };
}

async function revokeTokens(userId, res) {
  await User.findByIdAndUpdate(userId, { $unset: { refreshToken: 1 } });
  await cacheDel(`session:${userId}`);

  res.clearCookie('accessToken', COOKIE_OPTIONS);
  res.clearCookie('refreshToken', COOKIE_OPTIONS);
}

async function refreshAccessToken(refreshToken) {
  const jwt = require('jsonwebtoken');
  const { promisify } = require('util');

  let decoded;
  try {
    decoded = await promisify(jwt.verify)(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw Object.assign(new Error('Invalid refresh token'), { statusCode: 401 });
  }

  const hashedToken = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const user = await User.findOne({ _id: decoded.id, refreshToken: hashedToken });

  if (!user || !user.isActive) {
    throw Object.assign(new Error('Refresh token invalid or expired'), { statusCode: 401 });
  }

  return signAccessToken(user._id, user.role);
}

module.exports = { issueTokens, revokeTokens, refreshAccessToken, COOKIE_OPTIONS };
