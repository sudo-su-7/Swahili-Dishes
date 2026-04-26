'use strict';

const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/auth');
const { upload, uploadMenuImage, uploadAvatar, deleteFromCloudinary } = require('../services/uploadService');
const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');

router.use(protect);

// POST /uploads/menu-image/:menuItemId  (admin)
router.post(
  '/menu-image/:menuItemId',
  restrictTo('admin', 'superadmin', 'manager'),
  upload.single('image'),
  async (req, res, next) => {
    try {
      if (!req.file) return ApiResponse.error(res, 'No image file provided', 400);

      const item = await MenuItem.findById(req.params.menuItemId);
      if (!item) return ApiResponse.notFound(res, 'Menu item not found');

      const { url, publicId } = await uploadMenuImage(req.file.buffer, item.name);

      // Mark old primary as non-primary
      item.images.forEach(img => { img.isPrimary = false; });
      item.images.push({ url, publicId, alt: item.name, isPrimary: true });
      item.updatedBy = req.user._id;
      await item.save();

      logger.info({ event: 'menu_image_uploaded', itemId: item._id, url });

      return ApiResponse.success(res, { url, publicId }, 'Image uploaded');
    } catch (err) {
      next(err);
    }
  }
);

// POST /uploads/avatar  (any authenticated user)
router.post('/avatar', upload.single('avatar'), async (req, res, next) => {
  try {
    if (!req.file) return ApiResponse.error(res, 'No image file provided', 400);

    // Delete old avatar
    const user = await User.findById(req.user._id);
    if (user.avatar?.publicId) {
      await deleteFromCloudinary(user.avatar.publicId).catch(() => {});
    }

    const { url, publicId } = await uploadAvatar(req.file.buffer, req.user._id);

    user.avatar = { url, publicId };
    await user.save({ validateBeforeSave: false });

    logger.info({ event: 'avatar_uploaded', userId: req.user._id });

    return ApiResponse.success(res, { url }, 'Avatar updated');
  } catch (err) {
    next(err);
  }
});

// DELETE /uploads/menu-image/:menuItemId/:publicId  (admin)
router.delete(
  '/menu-image/:menuItemId/:publicId',
  restrictTo('admin', 'superadmin'),
  async (req, res, next) => {
    try {
      const item = await MenuItem.findById(req.params.menuItemId);
      if (!item) return ApiResponse.notFound(res, 'Menu item not found');

      const pid = decodeURIComponent(req.params.publicId);
      await deleteFromCloudinary(pid);
      item.images = item.images.filter(img => img.publicId !== pid);
      await item.save();

      return ApiResponse.success(res, null, 'Image deleted');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
