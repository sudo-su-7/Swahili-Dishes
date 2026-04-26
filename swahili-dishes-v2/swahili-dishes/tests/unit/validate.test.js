'use strict';

const { schemas } = require('../../src/middleware/validate');

describe('Validation Schemas', () => {

  describe('register schema', () => {
    const valid = {
      firstName: 'Amina',
      lastName: 'Mwangi',
      email: 'amina@test.com',
      password: 'Secure@123!',
      confirmPassword: 'Secure@123!',
    };

    test('accepts valid registration data', () => {
      const { error } = schemas.register.validate(valid);
      expect(error).toBeUndefined();
    });

    test('rejects missing firstName', () => {
      const { error } = schemas.register.validate({ ...valid, firstName: undefined });
      expect(error).toBeDefined();
      expect(error.details[0].path[0]).toBe('firstName');
    });

    test('rejects invalid email', () => {
      const { error } = schemas.register.validate({ ...valid, email: 'not-email' });
      expect(error).toBeDefined();
    });

    test('rejects weak password (no special char)', () => {
      const { error } = schemas.register.validate({ ...valid, password: 'Secure1234', confirmPassword: 'Secure1234' });
      expect(error).toBeDefined();
    });

    test('rejects password shorter than 8 chars', () => {
      const { error } = schemas.register.validate({ ...valid, password: 'Ab1!', confirmPassword: 'Ab1!' });
      expect(error).toBeDefined();
    });

    test('rejects mismatched passwords', () => {
      const { error } = schemas.register.validate({ ...valid, confirmPassword: 'Different@456!' });
      expect(error).toBeDefined();
    });

    test('strips unknown fields', () => {
      const { value } = schemas.register.validate(
        { ...valid, hackerField: 'xss' },
        { stripUnknown: true },
      );
      expect(value.hackerField).toBeUndefined();
    });
  });

  describe('login schema', () => {
    test('accepts valid login', () => {
      const { error } = schemas.login.validate({ email: 'a@b.com', password: 'pass' });
      expect(error).toBeUndefined();
    });
    test('rejects missing password', () => {
      const { error } = schemas.login.validate({ email: 'a@b.com' });
      expect(error).toBeDefined();
    });
    test('normalises email to lowercase', () => {
      const { value } = schemas.login.validate({ email: 'AMINA@TEST.COM', password: 'pass' });
      expect(value.email).toBe('amina@test.com');
    });
  });

  describe('createOrder schema', () => {
    const validOrder = {
      items: [{ menuItem: '507f1f77bcf86cd799439011', quantity: 2 }],
      deliveryAddress: { street: '123 Test St', area: 'Westlands', city: 'Nairobi' },
      paymentMethod: 'mpesa',
      mpesaPhone: '+254712345678',
    };

    test('accepts valid order', () => {
      const { error } = schemas.createOrder.validate(validOrder);
      expect(error).toBeUndefined();
    });

    test('rejects empty items array', () => {
      const { error } = schemas.createOrder.validate({ ...validOrder, items: [] });
      expect(error).toBeDefined();
    });

    test('rejects quantity > 20', () => {
      const { error } = schemas.createOrder.validate({
        ...validOrder,
        items: [{ menuItem: '507f1f77bcf86cd799439011', quantity: 25 }],
      });
      expect(error).toBeDefined();
    });

    test('requires mpesaPhone when paymentMethod is mpesa', () => {
      const { error } = schemas.createOrder.validate({ ...validOrder, mpesaPhone: undefined });
      expect(error).toBeDefined();
    });

    test('rejects invalid Kenyan phone number', () => {
      const { error } = schemas.createOrder.validate({ ...validOrder, mpesaPhone: '+1234567890' });
      expect(error).toBeDefined();
    });

    test('does not require mpesaPhone for cash payment', () => {
      const { error } = schemas.createOrder.validate({ ...validOrder, paymentMethod: 'cash', mpesaPhone: undefined });
      expect(error).toBeUndefined();
    });

    test('rejects missing delivery address', () => {
      const { error } = schemas.createOrder.validate({ ...validOrder, deliveryAddress: undefined });
      expect(error).toBeDefined();
    });
  });

  describe('pagination schema', () => {
    test('defaults page to 1 and limit to 20', () => {
      const { value } = schemas.pagination.validate({});
      expect(value.page).toBe(1);
      expect(value.limit).toBe(20);
    });
    test('rejects limit > 100', () => {
      const { error } = schemas.pagination.validate({ limit: 200 });
      expect(error).toBeDefined();
    });
    test('rejects page < 1', () => {
      const { error } = schemas.pagination.validate({ page: 0 });
      expect(error).toBeDefined();
    });
  });
});
