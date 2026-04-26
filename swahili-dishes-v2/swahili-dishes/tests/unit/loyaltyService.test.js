'use strict';

const { calculatePointsEarned, calculateRedemptionValue, LOYALTY_CONFIG } = require('../../src/services/loyaltyService');

describe('LoyaltyService — unit', () => {
  describe('calculatePointsEarned', () => {
    test('shell tier: 1 pt per KES 10', () => {
      expect(calculatePointsEarned(850, 'shell')).toBe(85);
    });
    test('coral tier: 2 pts per KES 10', () => {
      expect(calculatePointsEarned(850, 'coral')).toBe(170);
    });
    test('sultan tier: 3 pts per KES 10', () => {
      expect(calculatePointsEarned(850, 'sultan')).toBe(255);
    });
    test('floors partial points', () => {
      expect(calculatePointsEarned(155, 'shell')).toBe(15); // 15.5 → 15
    });
    test('custom rate override', () => {
      expect(calculatePointsEarned(1000, 'shell', 5)).toBe(500);
    });
  });

  describe('calculateRedemptionValue', () => {
    test('100 points = KES 50', () => {
      expect(calculateRedemptionValue(100)).toBe(50);
    });
    test('1 point = KES 0.5', () => {
      expect(calculateRedemptionValue(1)).toBe(LOYALTY_CONFIG.redemptionRate);
    });
    test('0 points = KES 0', () => {
      expect(calculateRedemptionValue(0)).toBe(0);
    });
  });

  describe('LOYALTY_CONFIG', () => {
    test('sultan tier requires 2000+ total earned points', () => {
      expect(LOYALTY_CONFIG.sultan.minPoints).toBe(2000);
    });
    test('coral tier requires 500+ total earned points', () => {
      expect(LOYALTY_CONFIG.coral.minPoints).toBe(500);
    });
  });
});
