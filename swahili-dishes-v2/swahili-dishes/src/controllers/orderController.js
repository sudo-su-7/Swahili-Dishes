'use strict';

const mongoose = require('mongoose');
const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const { awardPoints, redeemPoints, LOYALTY_CONFIG } = require('../services/loyaltyService');
const { sendOrderConfirmationEmail } = require('../services/emailService');
const ApiResponse = require('../utils/apiResponse');
const logger = require('../utils/logger');

// ── POST /orders
exports.createOrder = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { items: reqItems, deliveryAddress, paymentMethod, mpesaPhone, loyaltyPointsToUse = 0, promoCode, notes } = req.body;

    // 1. Resolve and validate all menu items
    const menuItemIds = reqItems.map((i) => i.menuItem);
    const menuItems = await MenuItem.find({
      _id: { $in: menuItemIds },
      isAvailable: true,
    }).session(session);

    const itemMap = Object.fromEntries(menuItems.map((m) => [m._id.toString(), m]));

    const resolvedItems = [];
    for (const reqItem of reqItems) {
      const menu = itemMap[reqItem.menuItem];
      if (!menu) {
        await session.abortTransaction();
        return ApiResponse.error(res, `Menu item ${reqItem.menuItem} not available`, 400);
      }
      const effectivePrice = menu.discountedPrice && menu.discountedPrice < menu.price
        ? menu.discountedPrice : menu.price;
      resolvedItems.push({
        menuItem: menu._id,
        name: menu.name,
        price: effectivePrice,
        quantity: reqItem.quantity,
        specialInstructions: reqItem.specialInstructions,
        subtotal: effectivePrice * reqItem.quantity,
      });
    }

    // 2. Calculate pricing
    const subtotal = resolvedItems.reduce((s, i) => s + i.subtotal, 0);
    const deliveryFee = subtotal >= 1500 ? 0 : 150; // Free delivery over KES 1500

    // 3. Handle loyalty redemption
    let loyaltyPointsValue = 0;
    if (loyaltyPointsToUse > 0) {
      const redemption = await redeemPoints(req.user._id, loyaltyPointsToUse, session);
      loyaltyPointsValue = redemption.kesValue;
    }

    // 4. Handle promo code (simplified — extend with PromoCode model)
    let promoDiscount = 0;
    if (promoCode === 'COASTAL10') promoDiscount = subtotal * 0.1;

    const total = Math.max(0, subtotal + deliveryFee - loyaltyPointsValue - promoDiscount);

    // 5. Create order
    const [order] = await Order.create([{
      customer: req.user._id,
      items: resolvedItems,
      subtotal,
      deliveryFee,
      discount: promoDiscount,
      loyaltyPointsUsed: loyaltyPointsToUse,
      loyaltyPointsValue,
      total,
      payment: {
        method: paymentMethod,
        status: paymentMethod === 'cash' ? 'pending' : 'pending',
        mpesaPhone,
      },
      delivery: {
        address: deliveryAddress,
        estimatedMinutes: 25,
      },
      promoCode,
      promoDiscount,
      notes,
      status: 'pending',
      auditLog: [{
        action: 'ORDER_CREATED',
        newStatus: 'pending',
        actor: req.user._id,
        actorRole: req.user.role,
        ip: req.ip,
      }],
    }], { session });

    // 6. Award loyalty points
    const { pointsEarned } = await awardPoints(req.user._id, order._id, total, session);
    order.loyaltyPointsEarned = pointsEarned;
    await order.save({ session });

    await session.commitTransaction();

    // 7. Post-transaction side effects (non-blocking)
    const user = await User.findById(req.user._id);
    sendOrderConfirmationEmail(user, order).catch((err) =>
      logger.warn(`Order email failed: ${err.message}`)
    );

    // TODO: Trigger M-Pesa STK push if paymentMethod === 'mpesa'
    // TODO: Emit socket event for real-time kitchen display

    logger.info({
      event: 'order_created',
      orderId: order._id,
      orderNumber: order.orderNumber,
      userId: req.user._id,
      total,
      paymentMethod,
    });

    return ApiResponse.created(res, {
      order: {
        id: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        total: order.total,
        loyaltyPointsEarned: order.loyaltyPointsEarned,
        estimatedMinutes: order.delivery.estimatedMinutes,
      },
    }, 'Order placed successfully');

  } catch (err) {
    await session.abortTransaction();
    next(err);
  } finally {
    session.endSession();
  }
};

// ── GET /orders (customer: own orders, staff/admin: all)
exports.getOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const isCustomer = req.user.role === 'customer';

    const filter = {};
    if (isCustomer) filter.customer = req.user._id;
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .populate('customer', 'firstName lastName email phone')
        .lean(),
      Order.countDocuments(filter),
    ]);

    return ApiResponse.paginated(res, orders, {
      page: Number(page), limit: Number(limit), total,
      pages: Math.ceil(total / Number(limit)),
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /orders/:id
exports.getOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customer', 'firstName lastName email phone loyalty')
      .populate('items.menuItem', 'name images');

    if (!order) return ApiResponse.notFound(res, 'Order not found');

    // Customers can only view their own orders
    if (req.user.role === 'customer' && order.customer._id.toString() !== req.user._id.toString()) {
      return ApiResponse.forbidden(res);
    }

    return ApiResponse.success(res, { order });
  } catch (err) {
    next(err);
  }
};

// ── PATCH /orders/:id/status (staff/admin)
exports.updateOrderStatus = async (req, res, next) => {
  try {
    const { status, note } = req.body;

    const VALID_TRANSITIONS = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['preparing', 'cancelled'],
      preparing: ['ready'],
      ready: ['out-for-delivery'],
      'out-for-delivery': ['delivered'],
      delivered: [],
      cancelled: [],
      refunded: [],
    };

    const order = await Order.findById(req.params.id);
    if (!order) return ApiResponse.notFound(res, 'Order not found');

    const allowed = VALID_TRANSITIONS[order.status] || [];
    if (!allowed.includes(status)) {
      return ApiResponse.error(
        res,
        `Cannot transition from '${order.status}' to '${status}'`,
        400
      );
    }

    const prevStatus = order.status;
    order.status = status;

    if (status === 'cancelled') order.cancelledAt = new Date();
    if (status === 'delivered') order.delivery.deliveredAt = new Date();

    order.addAuditEntry({
      action: 'STATUS_CHANGED',
      previousStatus: prevStatus,
      newStatus: status,
      actor: req.user._id,
      actorRole: req.user.role,
      note,
      ip: req.ip,
    });

    await order.save();

    logger.info({
      event: 'order_status_changed',
      orderId: order._id,
      from: prevStatus,
      to: status,
      actorId: req.user._id,
    });

    return ApiResponse.success(res, { order }, 'Order status updated');
  } catch (err) {
    next(err);
  }
};

// ── POST /orders/:id/rate
exports.rateOrder = async (req, res, next) => {
  try {
    const { score, comment } = req.body;

    const order = await Order.findOne({
      _id: req.params.id,
      customer: req.user._id,
      status: 'delivered',
    });

    if (!order) return ApiResponse.notFound(res, 'Delivered order not found');
    if (order.rating?.score) return ApiResponse.error(res, 'Order already rated', 400);

    order.rating = { score, comment, createdAt: new Date() };
    await order.save();

    // Update menu item ratings in background
    for (const item of order.items) {
      MenuItem.findById(item.menuItem).then(async (mi) => {
        if (!mi) return;
        const totalRatings = mi.rating.count + 1;
        mi.rating.average = ((mi.rating.average * mi.rating.count) + score) / totalRatings;
        mi.rating.count = totalRatings;
        await mi.save();
      }).catch(() => {});
    }

    return ApiResponse.success(res, null, 'Rating submitted. Thank you!');
  } catch (err) {
    next(err);
  }
};
