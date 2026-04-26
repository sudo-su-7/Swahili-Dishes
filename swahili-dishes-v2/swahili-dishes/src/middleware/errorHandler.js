'use strict';

const logger = require('../utils/logger');
const ApiResponse = require('../utils/apiResponse');

// ── Cast known Mongoose/JWT errors to friendly messages
function handleCastError(err) {
  return { message: `Invalid ${err.path}: ${err.value}`, status: 400 };
}

function handleDuplicateKeyError(err) {
  const field = Object.keys(err.keyValue || {})[0] || 'field';
  const value = err.keyValue?.[field];
  return { message: `Duplicate value '${value}' for field '${field}'. Please use another value.`, status: 409 };
}

function handleValidationError(err) {
  const messages = Object.values(err.errors).map((e) => e.message);
  return { message: `Validation failed: ${messages.join('. ')}`, status: 422 };
}

function handleJWTError() {
  return { message: 'Invalid token. Please log in again.', status: 401 };
}

function handleJWTExpiredError() {
  return { message: 'Token expired. Please log in again.', status: 401 };
}

function handleMulterError(err) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return { message: `File too large. Maximum size is ${process.env.MAX_FILE_SIZE_MB || 5}MB.`, status: 413 };
  }
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return { message: 'Unexpected file field.', status: 400 };
  }
  return { message: 'File upload error.', status: 400 };
}

// ── Global error handling middleware (must have 4 params)
// eslint-disable-next-line no-unused-vars
function globalErrorHandler(err, req, res, next) {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  // Log all errors with context
  const logPayload = {
    requestId: req.id,
    method: req.method,
    path: req.path,
    ip: req.ip,
    userId: req.user?._id,
    errorName: err.name,
    message: err.message,
    statusCode: err.statusCode,
    ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
  };

  if (err.statusCode >= 500) {
    logger.error(logPayload);
  } else {
    logger.warn(logPayload);
  }

  // Transform known error types
  let { message, status: statusCode } = { message: err.message, status: err.statusCode };

  if (err.name === 'CastError') ({ message, status: statusCode } = handleCastError(err));
  else if (err.code === 11000) ({ message, status: statusCode } = handleDuplicateKeyError(err));
  else if (err.name === 'ValidationError') ({ message, status: statusCode } = handleValidationError(err));
  else if (err.name === 'JsonWebTokenError') ({ message, status: statusCode } = handleJWTError());
  else if (err.name === 'TokenExpiredError') ({ message, status: statusCode } = handleJWTExpiredError());
  else if (err.name === 'MulterError') ({ message, status: statusCode } = handleMulterError(err));

  // In production, don't leak internal error details for 500s
  if (process.env.NODE_ENV === 'production' && statusCode >= 500) {
    message = 'Something went wrong on our end. Please try again.';
  }

  return ApiResponse.error(res, message, statusCode);
}

// ── 404 handler (place before globalErrorHandler)
function notFoundHandler(req, res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.statusCode = 404;
  next(err);
}

module.exports = { globalErrorHandler, notFoundHandler };
