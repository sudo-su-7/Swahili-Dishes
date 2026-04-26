'use strict';

const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const Joi = require('joi');

const reviewSchema = Joi.object({
  menuItemId: Joi.string().hex().length(24).required(),
  orderId:    Joi.string().hex().length(24).required(),
  score:      Joi.number().integer().min(1).max(5).required(),
  title:      Joi.string().trim().max(100).optional(),
  comment:    Joi.string().trim().max(800).optional(),
});

router.get('/menu/:menuItemId', reviewController.getMenuItemReviews);

router.use(protect);
router.post('/',      validate(reviewSchema), reviewController.createReview);
router.get('/my',                             reviewController.getMyReviews);
router.delete('/:id',                         reviewController.deleteReview);

module.exports = router;
