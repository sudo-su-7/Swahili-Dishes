'use strict';

const axios = require('axios');
const logger = require('../utils/logger');

const MPESA_BASE = {
  sandbox: 'https://sandbox.safaricom.co.ke',
  production: 'https://api.safaricom.co.ke',
};

function getBaseUrl() {
  return process.env.MPESA_ENVIRONMENT === 'production'
    ? MPESA_BASE.production
    : MPESA_BASE.sandbox;
}

/**
 * Generate OAuth access token from Daraja.
 * Tokens are valid for ~3600s — cache in Redis in production.
 */
async function getAccessToken() {
  const { MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET } = process.env;
  if (!MPESA_CONSUMER_KEY || !MPESA_CONSUMER_SECRET) {
    throw new Error('M-Pesa credentials not configured');
  }

  const credentials = Buffer.from(`${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`).toString('base64');

  const response = await axios.get(
    `${getBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${credentials}` }, timeout: 10000 }
  );

  return response.data.access_token;
}

/**
 * Generate Lipa Na M-Pesa password (base64 of shortcode+passkey+timestamp).
 */
function generatePassword(timestamp) {
  const { MPESA_BUSINESS_SHORT_CODE, MPESA_PASSKEY } = process.env;
  const raw = `${MPESA_BUSINESS_SHORT_CODE}${MPESA_PASSKEY}${timestamp}`;
  return Buffer.from(raw).toString('base64');
}

function getTimestamp() {
  return new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
}

/**
 * Initiate STK Push (Lipa Na M-Pesa Online).
 * Returns { CheckoutRequestID, ResponseCode, ResponseDescription }
 */
async function initiateSTKPush({ phone, amount, orderId, orderNumber }) {
  try {
    const token = await getAccessToken();
    const timestamp = getTimestamp();
    const password = generatePassword(timestamp);

    // Normalise phone: 0712... → 254712...
    const normalised = phone.replace(/^0/, '254').replace(/^\+/, '');

    const payload = {
      BusinessShortCode: process.env.MPESA_BUSINESS_SHORT_CODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.ceil(amount),      // M-Pesa requires integer
      PartyA: normalised,
      PartyB: process.env.MPESA_BUSINESS_SHORT_CODE,
      PhoneNumber: normalised,
      CallBackURL: process.env.MPESA_CALLBACK_URL,
      AccountReference: orderNumber,
      TransactionDesc: `Swahili Dishes Order ${orderNumber}`,
    };

    const response = await axios.post(
      `${getBaseUrl()}/mpesa/stkpush/v1/processrequest`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    logger.info({
      event: 'mpesa_stk_initiated',
      orderId,
      orderNumber,
      phone: normalised,
      amount,
      checkoutRequestId: response.data.CheckoutRequestID,
    });

    return response.data;
  } catch (err) {
    logger.error({
      event: 'mpesa_stk_failed',
      orderId,
      error: err.response?.data || err.message,
    });
    throw new Error(err.response?.data?.errorMessage || 'M-Pesa STK push failed');
  }
}

/**
 * Query STK push status.
 */
async function querySTKStatus(checkoutRequestId) {
  const token = await getAccessToken();
  const timestamp = getTimestamp();
  const password = generatePassword(timestamp);

  const response = await axios.post(
    `${getBaseUrl()}/mpesa/stkpushquery/v1/query`,
    {
      BusinessShortCode: process.env.MPESA_BUSINESS_SHORT_CODE,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    },
    {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      timeout: 10000,
    }
  );

  return response.data;
}

/**
 * Process M-Pesa callback payload.
 * Returns { success, transactionId, receiptNumber, amount, phone }
 */
function processCallback(callbackData) {
  const body = callbackData?.Body?.stkCallback;
  if (!body) throw new Error('Invalid callback payload');

  const resultCode = body.ResultCode;
  if (resultCode !== 0) {
    logger.warn({ event: 'mpesa_callback_failed', resultCode, resultDesc: body.ResultDesc });
    return { success: false, resultCode, resultDesc: body.ResultDesc };
  }

  const items = body.CallbackMetadata?.Item || [];
  const get = (name) => items.find((i) => i.Name === name)?.Value;

  return {
    success: true,
    transactionId: body.CheckoutRequestID,
    receiptNumber: get('MpesaReceiptNumber'),
    amount: get('Amount'),
    phone: String(get('PhoneNumber') || ''),
    transactionDate: get('TransactionDate'),
  };
}

module.exports = { initiateSTKPush, querySTKStatus, processCallback, getAccessToken };
