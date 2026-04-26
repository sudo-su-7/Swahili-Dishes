'use strict';

const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const logger = require('../utils/logger');

// ── Cloudinary config
cloudinary.config({
  cloud_name:  process.env.CLOUDINARY_CLOUD_NAME,
  api_key:     process.env.CLOUDINARY_API_KEY,
  api_secret:  process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// ── Multer: store in memory, validate before upload
const ALLOWED_TYPES = (process.env.ALLOWED_IMAGE_TYPES || 'image/jpeg,image/png,image/webp').split(',');
const MAX_SIZE_BYTES = (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024;

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_TYPES.includes(file.mimetype)) {
    return cb(new Error(`File type '${file.mimetype}' not allowed. Use JPEG, PNG or WebP.`));
  }
  cb(null, true);
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE_BYTES, files: 5 },
  fileFilter,
});

/**
 * Upload a buffer to Cloudinary.
 * @param {Buffer} buffer
 * @param {object} options  folder, transformation, publicId
 */
async function uploadToCloudinary(buffer, options = {}) {
  const {
    folder = 'swahili-dishes',
    transformation = [{ quality: 'auto', fetch_format: 'auto' }],
    publicId = crypto.randomUUID(),
  } = options;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, public_id: publicId, transformation, resource_type: 'image' },
      (err, result) => {
        if (err) {
          logger.error({ event: 'cloudinary_upload_failed', error: err.message });
          return reject(err);
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

/**
 * Delete an image from Cloudinary.
 */
async function deleteFromCloudinary(publicId) {
  try {
    await cloudinary.uploader.destroy(publicId);
    logger.info({ event: 'cloudinary_delete', publicId });
  } catch (err) {
    logger.error({ event: 'cloudinary_delete_failed', publicId, error: err.message });
  }
}

/**
 * Upload menu item image (auto-crops and resizes to 800×600).
 */
async function uploadMenuImage(buffer, itemName) {
  return uploadToCloudinary(buffer, {
    folder: 'swahili-dishes/menu',
    transformation: [
      { width: 800, height: 600, crop: 'fill', gravity: 'auto' },
      { quality: 'auto', fetch_format: 'auto' },
    ],
    publicId: `menu-${Date.now()}`,
  });
}

/**
 * Upload user avatar (crops to 200×200 circle).
 */
async function uploadAvatar(buffer, userId) {
  return uploadToCloudinary(buffer, {
    folder: 'swahili-dishes/avatars',
    transformation: [
      { width: 200, height: 200, crop: 'fill', gravity: 'face' },
      { radius: 'max' },
      { quality: 'auto', fetch_format: 'auto' },
    ],
    publicId: `avatar-${userId}`,
  });
}

module.exports = {
  upload,
  uploadToCloudinary,
  deleteFromCloudinary,
  uploadMenuImage,
  uploadAvatar,
};
