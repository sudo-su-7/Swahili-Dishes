'use strict';

const Order = require('../models/Order');
const { initiateSTKPush, querySTKStatus, processCallback } = require('../services/mpesaService');
const { sendOrderConfirmationEmail } = require('../services/emailService');
const { awardPoints } = require('../services/loyaltyService');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');
const mongoose = require('mongoose');
const User = require('../models/User');

// POST /payments/mpesa/initiate
exports.initiatePayment = async (req, res, next) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return ApiResponse.error(res, 'orderId required', 400);

    const order = await Order.findOne({
      _id: orderId,
      customer: req.user._id,
      'payment.status': 'pending',
    });

    if (!order) return ApiResponse.notFound(res, 'Pending order not found');
    if (order.payment.method !== 'mpesa') return ApiResponse.error(res, 'Order payment method is not M-Pesa', 400);

    const stkResult = await initiateSTKPush({
      phone: order.payment.mpesaPhone,
      amount: order.total,
      orderId: order._id,
      orderNumber: order.orderNumber,
    });

    // Persist checkout request ID for callback matching
    order.payment.mpesaTransactionId = stkResult.CheckoutRequestID;
    order.addAuditEntry({
      action: 'MPESA_STK_INITIATED',
      actor: req.user._id,
      note: `CheckoutRequestID: ${stkResult.CheckoutRequestID}`,
      ip: req.ip,
    });
    await order.save();

    return ApiResponse.success(res, {
      checkoutRequestId: stkResult.CheckoutRequestID,
      message: 'STK Push sent. Enter your M-Pesa PIN to complete payment.',
    }, 'M-Pesa STK Push initiated');
  } catch (err) {
    next(err);
  }
};

// POST /payments/mpesa/callback  (Safaricom hits this — NO auth)
exports.mpesaCallback = async (req, res, next) => {
  // Always respond 200 immediately to Safaricom
  res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });

  try {
    const result = processCallback(req.body);

    if (!result.success) {
      logger.warn({ event: 'mpesa_callback_failure', ...result });
      // Update order to payment failed
      const order = await Order.findOne({
        'payment.mpesaTransactionId': req.body?.Body?.stkCallback?.CheckoutRequestID,
      });
      if (order) {
        order.payment.status = 'failed';
        order.addAuditEntry({ action: 'PAYMENT_FAILED', note: result.resultDesc });
        await order.save();
      }
      return;
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const order = await Order.findOne({
        'payment.mpesaTransactionId': result.transactionId,
      }).session(session);

      if (!order) {
        logger.error({ event: 'mpesa_callback_order_not_found', transactionId: result.transactionId });
        await session.abortTransaction();
        return;
      }

      if (order.payment.status === 'paid') {
        await session.abortTransaction();
        return; // idempotent — already processed
      }

      order.payment.status = 'paid';
      order.payment.mpesaReceiptNumber = result.receiptNumber;
      order.payment.paidAt = new Date();
      order.status = 'confirmed';

      order.addAuditEntry({
        action: 'PAYMENT_CONFIRMED',
        previousStatus: 'pending',
        newStatus: 'confirmed',
        note: `M-Pesa receipt: ${result.receiptNumber}`,
      });

      await order.save({ session });
      await session.commitTransaction();

      // Non-blocking post-payment tasks
      const user = await User.findById(order.customer);
      if (user) sendOrderConfirmationEmail(user, order).catch(() => {});

      logger.info({
        event: 'mpesa_payment_confirmed',
        orderId: order._id,
        orderNumber: order.orderNumber,
        amount: result.amount,
        receipt: result.receiptNumber,
      });
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } catch (err) {
    logger.error({ event: 'mpesa_callback_error', error: err.message });
  }
};

// GET /payments/mpesa/status/:checkoutRequestId
exports.queryStatus = async (req, res, next) => {
  try {
    const order = await Order.findOne({
      customer: req.user._id,
      'payment.mpesaTransactionId': req.params.checkoutRequestId,
    }).select('payment status orderNumber total');

    if (!order) return ApiResponse.notFound(res, 'Order not found');

    // If already confirmed in DB, return that
    if (order.payment.status === 'paid') {
      return ApiResponse.success(res, { status: 'paid', order });
    }

    // Otherwise query Safaricom directly
    const mpesaStatus = await querySTKStatus(req.params.checkoutRequestId);

    return ApiResponse.success(res, {
      status: order.payment.status,
      mpesaResultCode: mpesaStatus.ResultCode,
      mpesaResultDesc: mpesaStatus.ResultDesc,
      order,
    });
  } catch (err) {
    next(err);
  }
};
