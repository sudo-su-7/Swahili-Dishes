'use strict';

const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { orderRateLimiter } = require('../middleware/security');
const Joi = require('joi');

router.use(protect);

// Customer + staff
router.post('/',     orderRateLimiter(), validate(schemas.createOrder), orderController.createOrder);
router.get('/',                                                          orderController.getOrders);
router.get('/:id',                                                       orderController.getOrder);
router.post('/:id/rate',
  validate(Joi.object({ score: Joi.number().integer().min(1).max(5).required(), comment: Joi.string().max(500).optional() })),
  orderController.rateOrder
);

// Staff/admin only
router.patch('/:id/status',
  restrictTo('staff', 'manager', 'admin', 'superadmin'),
  validate(Joi.object({
    status: Joi.string().valid('confirmed','preparing','ready','out-for-delivery','delivered','cancelled','refunded').required(),
    note: Joi.string().max(200).optional(),
  })),
  orderController.updateOrderStatus
);

module.exports = router;
