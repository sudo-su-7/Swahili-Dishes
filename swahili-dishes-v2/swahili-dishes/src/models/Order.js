'use strict';

const mongoose = require('mongoose');

const ORDER_STATUSES = ['pending', 'confirmed', 'preparing', 'ready', 'out-for-delivery', 'delivered', 'cancelled', 'refunded'];
const PAYMENT_METHODS = ['mpesa', 'card', 'cash', 'loyalty-points', 'mixed'];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded', 'partially-refunded'];

const orderItemSchema = new mongoose.Schema({
  menuItem: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MenuItem',
    required: true,
  },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1, max: 20 },
  specialInstructions: { type: String, maxlength: 200 },
  subtotal: { type: Number, required: true },
}, { _id: true });

const auditEntrySchema = new mongoose.Schema({
  action: { type: String, required: true },
  previousStatus: String,
  newStatus: String,
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorRole: String,
  note: String,
  timestamp: { type: Date, default: Date.now },
  ip: String,
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true,
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  // ── Items
  items: { type: [orderItemSchema], required: true },

  // ── Pricing
  subtotal: { type: Number, required: true, min: 0 },
  deliveryFee: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  loyaltyPointsUsed: { type: Number, default: 0, min: 0 },
  loyaltyPointsValue: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  currency: { type: String, default: 'KES' },

  // ── Payment
  payment: {
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'pending' },
    mpesaTransactionId: String,
    mpesaReceiptNumber: String,
    mpesaPhone: String,
    cardLast4: String,
    paidAt: Date,
    refundedAt: Date,
    refundAmount: Number,
  },

  // ── Delivery
  delivery: {
    address: {
      street: { type: String, required: true },
      area: { type: String, required: true },
      city: { type: String, default: 'Nairobi' },
      instructions: String,
      coordinates: { lat: Number, lng: Number },
    },
    estimatedMinutes: Number,
    deliveredAt: Date,
    rider: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },

  // ── Status
  status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
  cancelReason: String,
  cancelledAt: Date,

  // ── Loyalty
  loyaltyPointsEarned: { type: Number, default: 0 },

  // ── Audit trail (immutable append-only)
  auditLog: { type: [auditEntrySchema], default: [] },

  // ── Promo
  promoCode: String,
  promoDiscount: { type: Number, default: 0 },

  // ── Rating
  rating: {
    score: { type: Number, min: 1, max: 5 },
    comment: { type: String, maxlength: 500 },
    createdAt: Date,
  },

  // ── Internal
  notes: { type: String, maxlength: 500 }, // staff notes
  isTest: { type: Boolean, default: false },
}, {
  timestamps: true,
});

// ── Indexes
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ 'payment.mpesaTransactionId': 1 }, { sparse: true });
orderSchema.index({ createdAt: -1 });

// ── Pre-save: generate order number
orderSchema.pre('save', async function (next) {
  if (this.isNew) {
    const date = new Date();
    const yymmdd = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    const count = await this.constructor.countDocuments();
    this.orderNumber = `SD-${yymmdd}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

// ── Method: add audit entry
orderSchema.methods.addAuditEntry = function (entry) {
  this.auditLog.push(entry);
};

// ── Method: calculate totals
orderSchema.methods.recalculate = function () {
  this.subtotal = this.items.reduce((sum, item) => sum + item.subtotal, 0);
  this.total = Math.max(0,
    this.subtotal + this.deliveryFee - this.discount - this.loyaltyPointsValue
  );
};

const Order = mongoose.model('Order', orderSchema);
module.exports = Order;
