'use strict';

const request = require('supertest');

// Integration test stubs (require actual DB for full integration)
// These test the validation layer and response shapes.
describe('Auth Endpoints — validation layer', () => {
  let app;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-that-is-64-chars-long-enough-for-testing-purposes-00';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-that-is-64-chars-long-enough-00-test-only';
    process.env.MONGODB_URI_TEST = 'mongodb://127.0.0.1:27017/swahili_test';
    process.env.SESSION_SECRET = 'test-session-secret';
    process.env.COOKIE_SECRET = 'test-cookie-secret';
  });

  describe('POST /api/v1/auth/register — validation', () => {
    const validBody = {
      firstName: 'Amina',
      lastName: 'Test',
      email: 'amina@test.com',
      password: 'Secure@123!',
      confirmPassword: 'Secure@123!',
    };

    test('rejects missing email', async () => {
      // Validate schema directly
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.register.validate({ ...validBody, email: undefined }, { abortEarly: false });
      expect(error).toBeDefined();
      const fields = error.details.map((d) => d.path[0]);
      expect(fields).toContain('email');
    });

    test('rejects weak password', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.register.validate({ ...validBody, password: 'weak', confirmPassword: 'weak' }, { abortEarly: false });
      expect(error).toBeDefined();
    });

    test('rejects mismatched passwords', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.register.validate({ ...validBody, confirmPassword: 'Different@456!' }, { abortEarly: false });
      expect(error).toBeDefined();
    });

    test('accepts valid registration body', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error, value } = schemas.register.validate(validBody);
      expect(error).toBeUndefined();
      expect(value.email).toBe('amina@test.com');
    });
  });

  describe('POST /api/v1/auth/login — validation', () => {
    test('rejects invalid email format', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.login.validate({ email: 'not-an-email', password: 'pass' });
      expect(error).toBeDefined();
    });

    test('rejects missing password', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.login.validate({ email: 'user@test.com' });
      expect(error).toBeDefined();
    });
  });

  describe('Order validation', () => {
    test('rejects empty items array', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.createOrder.validate({
        items: [],
        deliveryAddress: { street: '123 Test St', area: 'Westlands' },
        paymentMethod: 'mpesa',
        mpesaPhone: '+254712345678',
      });
      expect(error).toBeDefined();
    });

    test('requires mpesaPhone when paymentMethod is mpesa', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.createOrder.validate({
        items: [{ menuItem: '507f1f77bcf86cd799439011', quantity: 1 }],
        deliveryAddress: { street: '123 Test St', area: 'Westlands' },
        paymentMethod: 'mpesa',
        // mpesaPhone intentionally missing
      });
      expect(error).toBeDefined();
    });

    test('accepts valid order body', () => {
      const { schemas } = require('../../src/middleware/validate');
      const { error } = schemas.createOrder.validate({
        items: [{ menuItem: '507f1f77bcf86cd799439011', quantity: 2 }],
        deliveryAddress: { street: '123 Test St', area: 'Westlands', city: 'Nairobi' },
        paymentMethod: 'mpesa',
        mpesaPhone: '+254712345678',
      });
      expect(error).toBeUndefined();
    });
  });
});
