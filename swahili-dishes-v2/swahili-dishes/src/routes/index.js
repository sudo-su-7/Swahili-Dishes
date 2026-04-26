'use strict';

const express = require('express');
const router = express.Router();

const authRoutes    = require('./authRoutes');
const menuRoutes    = require('./menuRoutes');
const orderRoutes   = require('./orderRoutes');
const userRoutes    = require('./userRoutes');
const adminRoutes   = require('./adminRoutes');
const healthRoutes  = require('./healthRoutes');
const paymentRoutes = require('./paymentRoutes');
const reviewRoutes  = require('./reviewRoutes');
const promoRoutes   = require('./promoRoutes');
const uploadRoutes  = require('./uploadRoutes');

router.use('/health',          healthRoutes);
router.use('/api/v1/auth',     authRoutes);
router.use('/api/v1/menu',     menuRoutes);
router.use('/api/v1/orders',   orderRoutes);
router.use('/api/v1/users',    userRoutes);
router.use('/api/v1/admin',    adminRoutes);
router.use('/api/v1/payments', paymentRoutes);
router.use('/api/v1/reviews',  reviewRoutes);
router.use('/api/v1/promos',   promoRoutes);
router.use('/api/v1/uploads',  uploadRoutes);

router.get('/api/v1', (req, res) => {
  res.json({ name: 'Swahili Dishes API', version: '2.0.0', status: 'operational', timestamp: new Date().toISOString() });
});

module.exports = router;
