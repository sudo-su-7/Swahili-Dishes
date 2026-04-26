'use strict';

const MenuItem = require('../models/MenuItem');
const ApiResponse = require('../utils/apiResponse');
const { cacheGet, cacheSet, cacheDelPattern } = require('../config/redis');
const logger = require('../utils/logger');

const CACHE_TTL = 300; // 5 minutes

// ── GET /menu — paginated, filtered, searchable
exports.getAllItems = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, sort = '-rating.average', search, category, spiceLevel, minPrice, maxPrice, dietaryTags } = req.query;

    const cacheKey = `menu:list:${JSON.stringify(req.query)}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return ApiResponse.paginated(res, cached.data, cached.pagination, 'Menu items (cached)');

    const filter = { isAvailable: true };
    if (category) filter.category = category;
    if (spiceLevel) filter.spiceLevel = spiceLevel;
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }
    if (dietaryTags) {
      const tags = Array.isArray(dietaryTags) ? dietaryTags : [dietaryTags];
      filter.dietaryTags = { $in: tags };
    }
    if (search) filter.$text = { $search: search };

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      MenuItem.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      MenuItem.countDocuments(filter),
    ]);

    const pagination = {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: Math.ceil(total / Number(limit)),
      hasNext: skip + items.length < total,
      hasPrev: Number(page) > 1,
    };

    await cacheSet(cacheKey, { data: items, pagination }, CACHE_TTL);
    return ApiResponse.paginated(res, items, pagination);
  } catch (err) {
    next(err);
  }
};

// ── GET /menu/featured
exports.getFeatured = async (req, res, next) => {
  try {
    const cached = await cacheGet('menu:featured');
    if (cached) return ApiResponse.success(res, { items: cached }, 'Featured items (cached)');

    const items = await MenuItem.getFeatured();
    await cacheSet('menu:featured', items, CACHE_TTL);
    return ApiResponse.success(res, { items });
  } catch (err) {
    next(err);
  }
};

// ── GET /menu/flash-sales
exports.getFlashSales = async (req, res, next) => {
  try {
    const items = await MenuItem.find({
      isFlashSale: true,
      isAvailable: true,
      flashSaleEndsAt: { $gt: new Date() },
    }).sort({ flashSaleEndsAt: 1 }).lean();

    return ApiResponse.success(res, { items });
  } catch (err) {
    next(err);
  }
};

// ── GET /menu/:id
exports.getItem = async (req, res, next) => {
  try {
    const cacheKey = `menu:item:${req.params.id}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return ApiResponse.success(res, { item: cached });

    const item = await MenuItem.findOne({
      $or: [{ _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }, { slug: req.params.id }],
      isAvailable: true,
    }).lean();

    if (!item) return ApiResponse.notFound(res, 'Menu item not found');

    await cacheSet(cacheKey, item, CACHE_TTL);
    return ApiResponse.success(res, { item });
  } catch (err) {
    next(err);
  }
};

// ── POST /menu (admin)
exports.createItem = async (req, res, next) => {
  try {
    const item = await MenuItem.create({
      ...req.body,
      createdBy: req.user._id,
    });

    await cacheDelPattern('menu:*');
    logger.info({ event: 'menu_item_created', itemId: item._id, adminId: req.user._id });

    return ApiResponse.created(res, { item }, 'Menu item created');
  } catch (err) {
    next(err);
  }
};

// ── PATCH /menu/:id (admin)
exports.updateItem = async (req, res, next) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    );

    if (!item) return ApiResponse.notFound(res, 'Menu item not found');

    await cacheDelPattern('menu:*');
    logger.info({ event: 'menu_item_updated', itemId: item._id, adminId: req.user._id });

    return ApiResponse.success(res, { item }, 'Menu item updated');
  } catch (err) {
    next(err);
  }
};

// ── DELETE /menu/:id (admin — soft delete via isAvailable: false)
exports.deleteItem = async (req, res, next) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(
      req.params.id,
      { isAvailable: false, updatedBy: req.user._id },
      { new: true }
    );

    if (!item) return ApiResponse.notFound(res, 'Menu item not found');

    await cacheDelPattern('menu:*');
    logger.info({ event: 'menu_item_deleted', itemId: item._id, adminId: req.user._id });

    return ApiResponse.success(res, null, 'Menu item removed');
  } catch (err) {
    next(err);
  }
};

// ── GET /menu/categories
exports.getCategories = async (req, res, next) => {
  try {
    const categories = await MenuItem.aggregate([
      { $match: { isAvailable: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    return ApiResponse.success(res, { categories });
  } catch (err) {
    next(err);
  }
};
