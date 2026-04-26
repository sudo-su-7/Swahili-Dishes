'use strict';

const PromoCode = require('../models/PromoCode');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');
const Joi = require('joi');

// POST /promos/validate  (customer)
exports.validatePromo = async (req, res, next) => {
  try {
    const { code, orderTotal } = req.body;

    const promo = await PromoCode.findOne({ code: code?.toUpperCase().trim() });

    if (!promo || !promo.isValid()) {
      return ApiResponse.error(res, 'Invalid or expired promo code', 400);
    }

    if (orderTotal < promo.minOrderAmount) {
      return ApiResponse.error(res, `Minimum order of KES ${promo.minOrderAmount.toLocaleString()} required for this code`, 400);
    }

    // Check per-user limit
    const userUsage = promo.usedBy.filter(u => u.user.toString() === req.user._id.toString()).length;
    if (userUsage >= promo.perUserLimit) {
      return ApiResponse.error(res, 'You have already used this promo code the maximum number of times', 400);
    }

    const discount = promo.calculateDiscount(orderTotal);

    return ApiResponse.success(res, {
      valid: true,
      code: promo.code,
      type: promo.type,
      value: promo.value,
      discount,
      description: promo.description,
    }, 'Promo code applied!');
  } catch (err) {
    next(err);
  }
};

// POST /promos  (admin)
exports.createPromo = async (req, res, next) => {
  try {
    const promo = await PromoCode.create({ ...req.body, createdBy: req.user._id });
    logger.info({ event: 'promo_created', code: promo.code, adminId: req.user._id });
    return ApiResponse.created(res, { promo }, 'Promo code created');
  } catch (err) {
    next(err);
  }
};

// GET /promos  (admin)
exports.listPromos = async (req, res, next) => {
  try {
    const promos = await PromoCode.find().sort({ createdAt: -1 }).lean();
    return ApiResponse.success(res, { promos });
  } catch (err) {
    next(err);
  }
};

// PATCH /promos/:id  (admin)
exports.updatePromo = async (req, res, next) => {
  try {
    const promo = await PromoCode.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!promo) return ApiResponse.notFound(res, 'Promo code not found');
    return ApiResponse.success(res, { promo }, 'Promo updated');
  } catch (err) {
    next(err);
  }
};

// DELETE /promos/:id  (admin)
exports.deletePromo = async (req, res, next) => {
  try {
    const promo = await PromoCode.findByIdAndUpdate(req.params.id, { isActive: false });
    if (!promo) return ApiResponse.notFound(res, 'Promo code not found');
    return ApiResponse.success(res, null, 'Promo code deactivated');
  } catch (err) {
    next(err);
  }
};
