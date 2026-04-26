'use strict';

const { processCallback } = require('../../src/services/mpesaService');

describe('mpesaService.processCallback', () => {

  const successPayload = {
    Body: {
      stkCallback: {
        ResultCode: 0,
        ResultDesc: 'The service request is processed successfully.',
        CheckoutRequestID: 'ws_CO_12345',
        CallbackMetadata: {
          Item: [
            { Name: 'Amount', Value: 850 },
            { Name: 'MpesaReceiptNumber', Value: 'RCE123456' },
            { Name: 'PhoneNumber', Value: 254712345678 },
            { Name: 'TransactionDate', Value: 20260425120000 },
          ],
        },
      },
    },
  };

  const failurePayload = {
    Body: {
      stkCallback: {
        ResultCode: 1032,
        ResultDesc: 'Request cancelled by user',
        CheckoutRequestID: 'ws_CO_99999',
      },
    },
  };

  test('returns success:true with correct fields on 0 result code', () => {
    const result = processCallback(successPayload);
    expect(result.success).toBe(true);
    expect(result.transactionId).toBe('ws_CO_12345');
    expect(result.receiptNumber).toBe('RCE123456');
    expect(result.amount).toBe(850);
    expect(result.phone).toBe('254712345678');
  });

  test('returns success:false on non-zero result code', () => {
    const result = processCallback(failurePayload);
    expect(result.success).toBe(false);
    expect(result.resultCode).toBe(1032);
    expect(result.resultDesc).toContain('cancelled');
  });

  test('throws on invalid callback payload', () => {
    expect(() => processCallback({})).toThrow();
    expect(() => processCallback(null)).toThrow();
  });

  test('returns phone as string', () => {
    const result = processCallback(successPayload);
    expect(typeof result.phone).toBe('string');
  });
});
