'use strict';

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { authRateLimiter } = require('../middleware/security');

// Public
router.post('/register',        authRateLimiter(), validate(schemas.register),        authController.register);
router.post('/login',           authRateLimiter(), validate(schemas.login),           authController.login);
router.post('/refresh',                                                                authController.refresh);
router.post('/forgot-password', authRateLimiter(), validate(schemas.forgotPassword),  authController.forgotPassword);
router.patch('/reset-password/:token', validate(schemas.resetPassword),               authController.resetPassword);
router.get('/verify-email/:token',                                                    authController.verifyEmail);

// Protected
router.use(protect);
router.post('/logout',                                                                authController.logout);
router.get('/me',                                                                     authController.getMe);
router.patch('/change-password', validate(schemas.changePassword),                   authController.changePassword);

module.exports = router;
