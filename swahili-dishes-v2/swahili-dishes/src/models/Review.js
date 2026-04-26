'use strict';

const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  order:    { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  score:    { type: Number, required: true, min: 1, max: 5 },
  title:    { type: String, maxlength: 100, trim: true },
  comment:  { type: String, maxlength: 800, trim: true },
  images:   [{ url: String, publicId: String }],
  isVerifiedPurchase: { type: Boolean, default: true },
  isVisible:          { type: Boolean, default: true },
  helpfulVotes:       { type: Number, default: 0 },
  response: {
    text:        String,
    respondedAt: Date,
    respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
}, { timestamps: true });

reviewSchema.index({ menuItem: 1, customer: 1, order: 1 }, { unique: true });
reviewSchema.index({ menuItem: 1, score: -1 });
reviewSchema.index({ customer: 1 });

// After save: update MenuItem aggregate rating
reviewSchema.post('save', async function () {
  try {
    const MenuItem = mongoose.model('MenuItem');
    const stats = await this.constructor.aggregate([
      { $match: { menuItem: this.menuItem, isVisible: true } },
      { $group: { _id: '$menuItem', avg: { $avg: '$score' }, count: { $sum: 1 } } },
    ]);
    if (stats.length) {
      await MenuItem.findByIdAndUpdate(this.menuItem, {
        'rating.average': Math.round(stats[0].avg * 10) / 10,
        'rating.count':   stats[0].count,
      });
    }
  } catch (_) {}
});

const Review = mongoose.model('Review', reviewSchema);
module.exports = Review;
