'use strict';

const mongoose = require('mongoose');

const promoSchema = new mongoose.Schema({
  code:           { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
  description:    { type: String, maxlength: 200 },
  type:           { type: String, enum: ['percentage', 'fixed', 'free-delivery'], required: true },
  value:          { type: Number, required: true, min: 0 },       // % or KES
  minOrderAmount: { type: Number, default: 0 },
  maxDiscount:    { type: Number },                               // cap for % discounts
  usageLimit:     { type: Number },                               // total uses allowed
  usageCount:     { type: Number, default: 0 },
  perUserLimit:   { type: Number, default: 1 },
  validFrom:      { type: Date, required: true },
  validUntil:     { type: Date, required: true },
  isActive:       { type: Boolean, default: true },
  applicableCategories: [String],
  excludedItems:  [{ type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' }],
  createdBy:      { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  usedBy:         [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, usedAt: Date }],
}, { timestamps: true });

promoSchema.index({ code: 1 }, { unique: true });
promoSchema.index({ validUntil: 1, isActive: 1 });

promoSchema.methods.isValid = function () {
  const now = new Date();
  return this.isActive &&
    now >= this.validFrom &&
    now <= this.validUntil &&
    (!this.usageLimit || this.usageCount < this.usageLimit);
};

promoSchema.methods.calculateDiscount = function (orderTotal) {
  if (!this.isValid()) return 0;
  if (orderTotal < this.minOrderAmount) return 0;
  if (this.type === 'free-delivery') return 150;  // delivery fee
  if (this.type === 'fixed') return Math.min(this.value, orderTotal);
  if (this.type === 'percentage') {
    const discount = orderTotal * (this.value / 100);
    return this.maxDiscount ? Math.min(discount, this.maxDiscount) : discount;
  }
  return 0;
};

const PromoCode = mongoose.model('PromoCode', promoSchema);
module.exports = PromoCode;
