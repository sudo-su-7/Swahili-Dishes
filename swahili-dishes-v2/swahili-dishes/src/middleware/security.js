'use strict';

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');
const crypto = require('crypto');
const logger = require('../utils/logger');

// ── Content Security Policy nonces
function attachNonce(req, res, next) {
  res.locals.nonce = crypto.randomBytes(16).toString('base64');
  next();
}

// ── Helmet with strict CSP
function helmetMiddleware() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          (req, res) => `'nonce-${res.locals.nonce}'`,
          'https://fonts.googleapis.com',
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'", // needed for dynamic theme tokens
          'https://fonts.googleapis.com',
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com', 'blob:'],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false, // allow Cloudinary images
    hsts: process.env.NODE_ENV === 'production'
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
  });
}

// ── Rate limiters
function apiRateLimiter() {
  return rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.' },
    skip: (req) => req.ip === '127.0.0.1' && process.env.NODE_ENV === 'development',
    handler: (req, res) => {
      logger.warn(`Rate limit exceeded: ${req.ip} → ${req.path}`);
      res.status(429).json({ success: false, message: 'Too many requests.' });
    },
  });
}

function authRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' },
  });
}

function orderRateLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 5,
    message: { success: false, message: 'Too many orders created. Please wait.' },
  });
}

// ── NoSQL injection guard
function sanitizeMongoose() {
  return mongoSanitize({
    replaceWith: '_',
    onSanitize: ({ req, key }) => {
      logger.warn(`NoSQL injection attempt blocked: key=${key} ip=${req.ip}`);
    },
  });
}

// ── XSS sanitization
function xssSanitize() {
  return xss();
}

// ── HTTP parameter pollution guard
function hppProtect() {
  return hpp({
    whitelist: ['category', 'spiceLevel', 'dietaryTags', 'sort', 'fields'],
  });
}

// ── Request ID for distributed tracing
function attachRequestId(req, res, next) {
  const id = crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-ID', id);
  next();
}

// ── Security event logger
function securityLogger(req, res, next) {
  const sensitiveRoutes = ['/api/v1/auth/', '/api/v1/admin/'];
  if (sensitiveRoutes.some((r) => req.path.startsWith(r))) {
    logger.info({
      event: 'sensitive_route_access',
      method: req.method,
      path: req.path,
      ip: req.ip,
      ua: req.get('user-agent'),
      requestId: req.id,
    });
  }
  next();
}

module.exports = {
  attachNonce,
  helmetMiddleware,
  apiRateLimiter,
  authRateLimiter,
  orderRateLimiter,
  sanitizeMongoose,
  xssSanitize,
  hppProtect,
  attachRequestId,
  securityLogger,
};
