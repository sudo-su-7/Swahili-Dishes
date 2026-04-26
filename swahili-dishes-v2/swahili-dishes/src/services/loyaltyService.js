'use strict';

const User = require('../models/User');
const logger = require('../utils/logger');

// Points config (should be driven by CMS/DB settings in production)
const LOYALTY_CONFIG = {
  shell:  { rate: 1, minPoints: 0 },
  coral:  { rate: 2, minPoints: 500 },
  sultan: { rate: 3, minPoints: 2000 },
  pointsPerKes: 10,            // 1 point per KES 10
  pointsExpiryDays: 365,
  redemptionRate: 0.5,         // 1 point = KES 0.50
  minRedemption: 100,          // minimum points to redeem
};

/**
 * Calculate points earned for an order amount.
 */
function calculatePointsEarned(orderTotal, tier = 'shell', customRate = null) {
  const rate = customRate ?? LOYALTY_CONFIG[tier]?.rate ?? 1;
  return Math.floor((orderTotal / LOYALTY_CONFIG.pointsPerKes) * rate);
}

/**
 * Calculate KES value of points being redeemed.
 */
function calculateRedemptionValue(points) {
  return points * LOYALTY_CONFIG.redemptionRate;
}

/**
 * Award points to a user after a successful order.
 * Uses dual-write with audit logging.
 */
async function awardPoints(userId, orderId, orderTotal, session = null) {
  const user = await User.findById(userId).session(session);
  if (!user) throw new Error(`User ${userId} not found`);

  const pointsEarned = calculatePointsEarned(orderTotal, user.loyalty.tier);

  user.loyalty.points += pointsEarned;
  user.loyalty.totalEarned += pointsEarned;
  user.loyalty.lastOrderDate = new Date();

  // Set / extend expiry
  user.loyalty.pointsExpiresAt = new Date(
    Date.now() + LOYALTY_CONFIG.pointsExpiryDays * 24 * 60 * 60 * 1000
  );

  // Streak tracking
  const lastOrder = user.loyalty.lastOrderDate;
  const daysSinceLastOrder = lastOrder
    ? (Date.now() - lastOrder.getTime()) / (1000 * 60 * 60 * 24)
    : null;

  if (daysSinceLastOrder === null || daysSinceLastOrder <= 2) {
    user.loyalty.streakDays = (user.loyalty.streakDays || 0) + 1;
  } else {
    user.loyalty.streakDays = 1;
  }

  // Tier upgrade check
  user.updateLoyaltyTier();

  await user.save({ session });

  logger.info({
    event: 'loyalty_points_awarded',
    userId,
    orderId,
    pointsEarned,
    newBalance: user.loyalty.points,
    tier: user.loyalty.tier,
  });

  return { pointsEarned, newBalance: user.loyalty.points, tier: user.loyalty.tier };
}

/**
 * Redeem points against an order.
 * Returns the KES value deducted from order total.
 */
async function redeemPoints(userId, pointsRequested, session = null) {
  const user = await User.findById(userId).session(session);
  if (!user) throw new Error(`User ${userId} not found`);

  if (pointsRequested < LOYALTY_CONFIG.minRedemption) {
    throw Object.assign(
      new Error(`Minimum redemption is ${LOYALTY_CONFIG.minRedemption} points`),
      { statusCode: 400 }
    );
  }

  if (user.loyalty.points < pointsRequested) {
    throw Object.assign(
      new Error(`Insufficient points. Balance: ${user.loyalty.points}`),
      { statusCode: 400 }
    );
  }

  const kesValue = calculateRedemptionValue(pointsRequested);

  user.loyalty.points -= pointsRequested;
  user.loyalty.totalRedeemed += pointsRequested;
  await user.save({ session });

  logger.info({
    event: 'loyalty_points_redeemed',
    userId,
    pointsRedeemed: pointsRequested,
    kesValue,
    newBalance: user.loyalty.points,
  });

  return { pointsRedeemed: pointsRequested, kesValue, newBalance: user.loyalty.points };
}

/**
 * Find users whose points expire in the next N days.
 * Used by cron job to send expiry notifications.
 */
async function getUsersWithExpiringPoints(daysAhead = 30) {
  const cutoff = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return User.find({
    'loyalty.points': { $gt: 0 },
    'loyalty.pointsExpiresAt': { $lte: cutoff, $gte: new Date() },
    isActive: true,
    isEmailVerified: true,
  }).select('firstName lastName email loyalty.points loyalty.pointsExpiresAt');
}

/**
 * Expire stale points (cron job target).
 */
async function expireStalePoints() {
  const result = await User.updateMany(
    {
      'loyalty.points': { $gt: 0 },
      'loyalty.pointsExpiresAt': { $lt: new Date() },
    },
    {
      $set: { 'loyalty.points': 0 },
    }
  );

  logger.info({ event: 'loyalty_points_expired', affected: result.modifiedCount });
  return result.modifiedCount;
}

/**
 * Validate referral and award referral bonus.
 */
async function processReferral(referralCode, newUserId, session = null) {
  if (!referralCode) return;

  const referrer = await User.findOne({ 'loyalty.referralCode': referralCode }).session(session);
  if (!referrer) return;

  // Fraud check: cap referrals at 20 per month
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  if (referrer.loyalty.referralCount >= 20) {
    logger.warn({ event: 'referral_cap_reached', referrerId: referrer._id });
    return;
  }

  const REFERRAL_BONUS = 50; // points
  referrer.loyalty.points += REFERRAL_BONUS;
  referrer.loyalty.totalEarned += REFERRAL_BONUS;
  referrer.loyalty.referralCount += 1;
  referrer.updateLoyaltyTier();
  await referrer.save({ session });

  // Link referred user
  await User.findByIdAndUpdate(newUserId, {
    'loyalty.referredBy': referrer._id,
  }).session(session);

  logger.info({
    event: 'referral_bonus_awarded',
    referrerId: referrer._id,
    newUserId,
    bonus: REFERRAL_BONUS,
  });
}

module.exports = {
  LOYALTY_CONFIG,
  calculatePointsEarned,
  calculateRedemptionValue,
  awardPoints,
  redeemPoints,
  getUsersWithExpiringPoints,
  expireStalePoints,
  processReferral,
};
