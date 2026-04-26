'use strict';

const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/auth');
const Order = require('../models/Order');
const User = require('../models/User');
const MenuItem = require('../models/MenuItem');
const ApiResponse = require('../utils/apiResponse');

router.use(protect, restrictTo('admin', 'superadmin', 'manager'));

// GET /admin/dashboard
router.get('/dashboard', async (req, res, next) => {
  try {
    const today = new Date(); today.setHours(0,0,0,0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    const [
      todayOrders, monthOrders,
      totalUsers, activeUsers,
      pendingOrders,
      topItems,
      revenueToday, revenueMonth,
    ] = await Promise.all([
      Order.countDocuments({ createdAt: { $gte: today }, isTest: false }),
      Order.countDocuments({ createdAt: { $gte: monthStart }, isTest: false }),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'customer', lastLoginAt: { $gte: new Date(Date.now() - 30*24*60*60*1000) } }),
      Order.countDocuments({ status: { $in: ['pending','confirmed','preparing'] }, isTest: false }),
      MenuItem.find().sort({ 'rating.count': -1 }).limit(5).select('name rating.average rating.count price'),
      Order.aggregate([
        { $match: { createdAt: { $gte: today }, 'payment.status': 'paid', isTest: false } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      Order.aggregate([
        { $match: { createdAt: { $gte: monthStart }, 'payment.status': 'paid', isTest: false } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
    ]);

    return ApiResponse.success(res, {
      orders: { today: todayOrders, month: monthOrders, pending: pendingOrders },
      users: { total: totalUsers, active: activeUsers },
      revenue: {
        today: revenueToday[0]?.total || 0,
        month: revenueMonth[0]?.total || 0,
        currency: 'KES',
      },
      topItems,
    });
  } catch (err) { next(err); }
});

// GET /admin/audit-log
router.get('/audit-log', async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const orders = await Order.find({ 'auditLog.0': { $exists: true } })
      .select('orderNumber auditLog customer')
      .populate('customer', 'firstName lastName email')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const entries = orders.flatMap((o) =>
      o.auditLog.map((entry) => ({
        orderNumber: o.orderNumber,
        orderId: o._id,
        customer: o.customer,
        ...entry,
      }))
    ).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return ApiResponse.success(res, { entries });
  } catch (err) { next(err); }
});

// PATCH /admin/users/:id/role (superadmin only)
router.patch('/users/:id/role',
  restrictTo('superadmin'),
  async (req, res, next) => {
    try {
      const { role } = req.body;
      const VALID = ['customer','staff','manager','admin'];
      if (!VALID.includes(role)) {
        return ApiResponse.error(res, 'Invalid role', 400);
      }
      const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
      if (!user) return ApiResponse.notFound(res, 'User not found');
      return ApiResponse.success(res, { user }, 'Role updated');
    } catch (err) { next(err); }
  }
);

module.exports = router;
