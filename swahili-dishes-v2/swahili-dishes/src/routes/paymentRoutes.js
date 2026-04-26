'use strict';

const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

// M-Pesa callback — Safaricom POSTs here (no auth, raw JSON)
router.post('/mpesa/callback', express.json(), paymentController.mpesaCallback);

// Protected
router.use(protect);
router.post('/mpesa/initiate',               paymentController.initiatePayment);
router.get('/mpesa/status/:checkoutRequestId', paymentController.queryStatus);

module.exports = router;
