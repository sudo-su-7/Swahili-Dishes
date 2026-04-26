'use strict';

const express = require('express');
const router = express.Router();
const promoController = require('../controllers/promoController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const Joi = require('joi');

const createSchema = Joi.object({
  code:           Joi.string().trim().uppercase().max(20).required(),
  description:    Joi.string().max(200).optional(),
  type:           Joi.string().valid('percentage','fixed','free-delivery').required(),
  value:          Joi.number().min(0).required(),
  minOrderAmount: Joi.number().min(0).default(0),
  maxDiscount:    Joi.number().min(0).optional(),
  usageLimit:     Joi.number().integer().min(1).optional(),
  perUserLimit:   Joi.number().integer().min(1).default(1),
  validFrom:      Joi.date().required(),
  validUntil:     Joi.date().greater(Joi.ref('validFrom')).required(),
  isActive:       Joi.boolean().default(true),
});

// Customer: validate a code
router.post('/validate', protect, validate(Joi.object({
  code: Joi.string().trim().max(20).required(),
  orderTotal: Joi.number().min(0).required(),
})), promoController.validatePromo);

// Admin CRUD
router.use(protect, restrictTo('admin', 'superadmin', 'manager'));
router.get('/',       promoController.listPromos);
router.post('/',      validate(createSchema), promoController.createPromo);
router.patch('/:id',  promoController.updatePromo);
router.delete('/:id', promoController.deletePromo);

module.exports = router;
