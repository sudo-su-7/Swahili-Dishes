'use strict';

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const User = require('../models/User');
const ApiResponse = require('../utils/apiResponse');
const Joi = require('joi');
const { validate } = require('../middleware/validate');

router.use(protect);

// GET /users/me/loyalty
router.get('/me/loyalty', async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('loyalty firstName');
    return ApiResponse.success(res, { loyalty: user.loyalty });
  } catch (err) { next(err); }
});

// PATCH /users/me/profile
router.patch('/me/profile',
  validate(Joi.object({
    firstName: Joi.string().trim().min(2).max(50).optional(),
    lastName: Joi.string().trim().min(2).max(50).optional(),
    phone: Joi.string().pattern(/^\+?[0-9]{10,15}$/).optional(),
    theme: Joi.string().valid('modern-coastal','swahili-sands','sultans-feast','midnight-munch','spice-route').optional(),
    preferences: Joi.object({
      spiceLevel: Joi.string().valid('mild','medium','hot','extra-hot').optional(),
      dietaryRestrictions: Joi.array().items(Joi.string()).optional(),
    }).optional(),
  })),
  async (req, res, next) => {
    try {
      const ALLOWED = ['firstName','lastName','phone','theme','preferences'];
      const updates = Object.fromEntries(
        Object.entries(req.body).filter(([k]) => ALLOWED.includes(k))
      );
      const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
      return ApiResponse.success(res, { user }, 'Profile updated');
    } catch (err) { next(err); }
  }
);

// POST /users/me/addresses
router.post('/me/addresses',
  validate(Joi.object({
    label: Joi.string().max(50).optional(),
    street: Joi.string().max(200).required(),
    area: Joi.string().max(100).required(),
    city: Joi.string().max(100).default('Nairobi'),
    instructions: Joi.string().max(300).optional(),
    isDefault: Joi.boolean().default(false),
  })),
  async (req, res, next) => {
    try {
      const user = await User.findById(req.user._id);
      if (req.body.isDefault) {
        user.addresses.forEach((a) => { a.isDefault = false; });
      }
      user.addresses.push(req.body);
      await user.save();
      return ApiResponse.created(res, { addresses: user.addresses }, 'Address added');
    } catch (err) { next(err); }
  }
);

// DELETE /users/me/addresses/:addressId
router.delete('/me/addresses/:addressId', async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    user.addresses = user.addresses.filter(
      (a) => a._id.toString() !== req.params.addressId
    );
    await user.save();
    return ApiResponse.success(res, null, 'Address removed');
  } catch (err) { next(err); }
});

module.exports = router;
