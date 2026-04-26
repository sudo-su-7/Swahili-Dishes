'use strict';

const mongoose = require('mongoose');
const slugify = require('slugify');

const CATEGORIES = ['seafood', 'rice-dishes', 'nyama-choma', 'stews', 'salads', 'drinks', 'desserts', 'snacks'];
const SPICE_LEVELS = ['none', 'mild', 'medium', 'hot', 'extra-hot'];
const DIETARY_TAGS = ['vegetarian', 'vegan', 'halal', 'gluten-free', 'nut-free', 'dairy-free'];
const ALLERGENS = ['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soybeans', 'milk', 'nuts', 'celery', 'mustard', 'sesame'];

const nutritionSchema = new mongoose.Schema({
  calories: Number,
  protein: Number,    // grams
  carbs: Number,      // grams
  fat: Number,        // grams
  fibre: Number,      // grams
  sodium: Number,     // mg
}, { _id: false });

const menuItemSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true,
    maxlength: [100, 'Name too long'],
  },
  slug: {
    type: String,
    unique: true,
    lowercase: true,
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    maxlength: [500, 'Description too long'],
  },
  longDescription: {
    type: String,
    maxlength: [2000],
  },
  category: {
    type: String,
    required: true,
    enum: CATEGORIES,
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: [0, 'Price cannot be negative'],
  },
  discountedPrice: {
    type: Number,
    min: 0,
  },
  currency: {
    type: String,
    default: 'KES',
    enum: ['KES', 'USD', 'TZS', 'UGX', 'ETB'],
  },
  images: [{
    url: { type: String, required: true },
    publicId: String,
    alt: String,
    isPrimary: { type: Boolean, default: false },
  }],
  spiceLevel: {
    type: String,
    enum: SPICE_LEVELS,
    default: 'mild',
  },
  dietaryTags: [{
    type: String,
    enum: DIETARY_TAGS,
  }],
  allergens: [{
    type: String,
    enum: ALLERGENS,
  }],
  nutrition: nutritionSchema,
  ingredients: [{ type: String, maxlength: 100 }],
  preparationTime: {
    type: Number,   // minutes
    min: 1,
    max: 180,
  },
  isAvailable: { type: Boolean, default: true },
  isFlashSale: { type: Boolean, default: false },
  flashSaleEndsAt: Date,
  isFeatured: { type: Boolean, default: false },
  isChefSpecial: { type: Boolean, default: false },

  // ── Ratings (aggregated — actual reviews in Review model)
  rating: {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0 },
  },

  // ── Loyalty points earned for this item
  loyaltyPointsRate: {
    type: Number,
    default: 1,    // points per KES 10
  },

  // ── Admin
  sortOrder: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, {
  timestamps: true,
});

// ── Indexes
menuItemSchema.index({ category: 1, isAvailable: 1 });
menuItemSchema.index({ slug: 1 }, { unique: true });
menuItemSchema.index({ isFeatured: 1 });
menuItemSchema.index({ isFlashSale: 1, flashSaleEndsAt: 1 });
menuItemSchema.index({ 'rating.average': -1 });
menuItemSchema.index({ name: 'text', description: 'text' });

// ── Virtuals
menuItemSchema.virtual('effectivePrice').get(function () {
  if (this.discountedPrice && this.discountedPrice < this.price) {
    return this.discountedPrice;
  }
  return this.price;
});

menuItemSchema.virtual('discountPercentage').get(function () {
  if (this.discountedPrice && this.discountedPrice < this.price) {
    return Math.round(((this.price - this.discountedPrice) / this.price) * 100);
  }
  return 0;
});

// ── Pre-save: generate slug
menuItemSchema.pre('save', function (next) {
  if (this.isModified('name')) {
    this.slug = slugify(this.name, { lower: true, strict: true });
  }
  // Auto-expire flash sale
  if (this.isFlashSale && this.flashSaleEndsAt && this.flashSaleEndsAt < new Date()) {
    this.isFlashSale = false;
    this.discountedPrice = undefined;
  }
  next();
});

// ── Static: get featured items
menuItemSchema.statics.getFeatured = function () {
  return this.find({ isFeatured: true, isAvailable: true })
    .sort({ sortOrder: 1, 'rating.average': -1 })
    .limit(8);
};

// ── Static: search
menuItemSchema.statics.search = function (query, filters = {}) {
  const match = {
    isAvailable: true,
    ...(filters.category && { category: filters.category }),
    ...(filters.spiceLevel && { spiceLevel: filters.spiceLevel }),
    ...(filters.dietaryTags?.length && { dietaryTags: { $in: filters.dietaryTags } }),
    ...(filters.maxPrice && { price: { $lte: Number(filters.maxPrice) } }),
  };

  if (query) {
    match.$text = { $search: query };
  }

  return this.find(match).sort({ 'rating.average': -1 });
};

const MenuItem = mongoose.model('MenuItem', menuItemSchema);
module.exports = MenuItem;
