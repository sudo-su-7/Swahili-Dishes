'use strict';

class ApiResponse {
  static success(res, data = null, message = 'Success', statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  static created(res, data = null, message = 'Resource created') {
    return ApiResponse.success(res, data, message, 201);
  }

  static error(res, message = 'Internal server error', statusCode = 500, errors = null) {
    const payload = {
      success: false,
      message,
      timestamp: new Date().toISOString(),
    };
    if (errors && process.env.NODE_ENV !== 'production') {
      payload.errors = errors;
    }
    return res.status(statusCode).json(payload);
  }

  static validationError(res, errors) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors,
      timestamp: new Date().toISOString(),
    });
  }

  static notFound(res, message = 'Resource not found') {
    return ApiResponse.error(res, message, 404);
  }

  static unauthorized(res, message = 'Authentication required') {
    return ApiResponse.error(res, message, 401);
  }

  static forbidden(res, message = 'Insufficient permissions') {
    return ApiResponse.error(res, message, 403);
  }

  static tooMany(res, message = 'Too many requests. Please slow down.') {
    return ApiResponse.error(res, message, 429);
  }

  static paginated(res, data, pagination, message = 'Success') {
    return res.status(200).json({
      success: true,
      message,
      data,
      pagination,
      timestamp: new Date().toISOString(),
    });
  }
}

module.exports = ApiResponse;
