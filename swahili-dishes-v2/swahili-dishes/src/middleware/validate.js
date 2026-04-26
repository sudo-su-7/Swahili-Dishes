'use strict';

const Joi = require('joi');
const ApiResponse = require('../utils/apiResponse');

/**
 * Creates an Express middleware that validates req[target] against a Joi schema.
 * @param {Joi.Schema} schema
 * @param {'body'|'query'|'params'} target
 */
function validate(schema, target = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[target], {
      abortEarly: false,       // collect all errors at once
      allowUnknown: false,     // reject unknown fields
      stripUnknown: true,      // strip unknown fields after validation
    });

    if (error) {
      const errors = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message.replace(/['"]/g, ''),
      }));
      return ApiResponse.validationError(res, errors);
    }

    req[target] = value; // replace with sanitised value
    next();
  };
}

// ── Common Joi schemas
const schemas = {
  // Auth
  register: Joi.object({
    firstName: Joi.string().trim().min(2).max(50).required(),
    lastName: Joi.string().trim().min(2).max(50).required(),
    email: Joi.string().email().lowercase().trim().required(),
    phone: Joi.string().pattern(/^\+?[0-9]{10,15}$/).optional(),
    password: Joi.string()
      .min(8).max(128)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
      .required()
      .messages({
        'string.pattern.base': 'Password must contain uppercase, lowercase, number and special character',
      }),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
      .messages({ 'any.only': 'Passwords do not match' }),
    referralCode: Joi.string().length(8).uppercase().optional(),
  }),

  login: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
    password: Joi.string().required(),
  }),

  forgotPassword: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
  }),

  resetPassword: Joi.object({
    password: Joi.string().min(8).max(128)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
      .required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required(),
  }),

  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(8).max(128)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
      .required(),
    confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required(),
  }),

  // Menu
  createMenuItem: Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    description: Joi.string().trim().min(10).max(500).required(),
    longDescription: Joi.string().trim().max(2000).optional(),
    category: Joi.string().valid('seafood','rice-dishes','nyama-choma','stews','salads','drinks','desserts','snacks').required(),
    price: Joi.number().positive().max(100000).required(),
    discountedPrice: Joi.number().positive().max(Joi.ref('price')).optional(),
    currency: Joi.string().valid('KES','USD','TZS','UGX','ETB').default('KES'),
    spiceLevel: Joi.string().valid('none','mild','medium','hot','extra-hot').default('mild'),
    dietaryTags: Joi.array().items(Joi.string().valid('vegetarian','vegan','halal','gluten-free','nut-free','dairy-free')).default([]),
    allergens: Joi.array().items(Joi.string()).default([]),
    ingredients: Joi.array().items(Joi.string().max(100)).max(30).default([]),
    preparationTime: Joi.number().integer().min(1).max(180).optional(),
    isAvailable: Joi.boolean().default(true),
    isFeatured: Joi.boolean().default(false),
    isChefSpecial: Joi.boolean().default(false),
    loyaltyPointsRate: Joi.number().min(0).max(100).default(1),
    sortOrder: Joi.number().integer().min(0).default(0),
  }),

  // Order
  createOrder: Joi.object({
    items: Joi.array().items(
      Joi.object({
        menuItem: Joi.string().hex().length(24).required(),
        quantity: Joi.number().integer().min(1).max(20).required(),
        specialInstructions: Joi.string().trim().max(200).optional(),
      })
    ).min(1).max(30).required(),
    deliveryAddress: Joi.object({
      street: Joi.string().trim().max(200).required(),
      area: Joi.string().trim().max(100).required(),
      city: Joi.string().trim().max(100).default('Nairobi'),
      instructions: Joi.string().trim().max(300).optional(),
    }).required(),
    paymentMethod: Joi.string().valid('mpesa','card','cash','loyalty-points','mixed').required(),
    mpesaPhone: Joi.when('paymentMethod', {
      is: 'mpesa',
      then: Joi.string().pattern(/^\+?254[0-9]{9}$/).required()
        .messages({ 'string.pattern.base': 'Enter a valid Kenyan phone number (+254...)' }),
      otherwise: Joi.optional(),
    }),
    loyaltyPointsToUse: Joi.number().integer().min(0).default(0),
    promoCode: Joi.string().trim().uppercase().max(20).optional(),
    notes: Joi.string().trim().max(500).optional(),
  }),

  // Pagination
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string().max(100).optional(),
    search: Joi.string().trim().max(100).optional(),
    category: Joi.string().optional(),
    spiceLevel: Joi.string().optional(),
    minPrice: Joi.number().min(0).optional(),
    maxPrice: Joi.number().min(0).optional(),
    dietaryTags: Joi.alternatives().try(
      Joi.array().items(Joi.string()),
      Joi.string()
    ).optional(),
  }),
};

module.exports = { validate, schemas };
