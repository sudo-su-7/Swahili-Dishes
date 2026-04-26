'use strict';

const Review = require('../models/Review');
const Order = require('../models/Order');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');

// POST /reviews
exports.createReview = async (req, res, next) => {
  try {
    const { menuItemId, orderId, score, title, comment } = req.body;

    // Verify customer placed this order and it was delivered
    const order = await Order.findOne({
      _id: orderId,
      customer: req.user._id,
      status: 'delivered',
      'items.menuItem': menuItemId,
    });

    if (!order) {
      return ApiResponse.error(res, 'You can only review items from your delivered orders', 403);
    }

    // Prevent duplicate reviews
    const existing = await Review.findOne({
      menuItem: menuItemId,
      customer: req.user._id,
      order: orderId,
    });

    if (existing) return ApiResponse.error(res, 'You have already reviewed this item for this order', 409);

    const review = await Review.create({
      menuItem: menuItemId,
      customer: req.user._id,
      order: orderId,
      score,
      title,
      comment,
      isVerifiedPurchase: true,
    });

    logger.info({ event: 'review_created', reviewId: review._id, userId: req.user._id, menuItemId });

    return ApiResponse.created(res, { review }, 'Review submitted. Thank you!');
  } catch (err) {
    next(err);
  }
};

// GET /reviews/menu/:menuItemId
exports.getMenuItemReviews = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
      Review.find({ menuItem: req.params.menuItemId, isVisible: true })
        .populate('customer', 'firstName avatar loyalty.tier')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Review.countDocuments({ menuItem: req.params.menuItemId, isVisible: true }),
    ]);

    const stats = await Review.aggregate([
      { $match: { menuItem: require('mongoose').Types.ObjectId.createFromHexString(req.params.menuItemId), isVisible: true } },
      { $group: {
        _id: null,
        avg: { $avg: '$score' },
        count: { $sum: 1 },
        dist: { $push: '$score' },
      }},
    ]);

    return ApiResponse.paginated(res, reviews, {
      page: Number(page), limit: Number(limit), total,
      pages: Math.ceil(total / limit),
      stats: stats[0] ? {
        average: Math.round(stats[0].avg * 10) / 10,
        count: stats[0].count,
        distribution: [5,4,3,2,1].map(s => ({ score: s, count: stats[0].dist.filter(d => d === s).length })),
      } : null,
    });
  } catch (err) {
    next(err);
  }
};

// GET /reviews/my
exports.getMyReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ customer: req.user._id })
      .populate('menuItem', 'name images category')
      .sort({ createdAt: -1 })
      .lean();
    return ApiResponse.success(res, { reviews });
  } catch (err) {
    next(err);
  }
};

// DELETE /reviews/:id  (customer own review or admin)
exports.deleteReview = async (req, res, next) => {
  try {
    const query = req.user.role === 'customer'
      ? { _id: req.params.id, customer: req.user._id }
      : { _id: req.params.id };

    const review = await Review.findOneAndUpdate(query, { isVisible: false }, { new: true });
    if (!review) return ApiResponse.notFound(res, 'Review not found');

    return ApiResponse.success(res, null, 'Review removed');
  } catch (err) {
    next(err);
  }
};
