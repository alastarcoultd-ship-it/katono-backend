/**
 * Airtel Money Uganda Integration
 * API Docs: https://developers.airtel.africa/
 * Register at: https://developers.airtel.africa/user/register
 */
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

const BASE_URL = process.env.AIRTEL_BASE_URL || 'https://openapi.airtel.africa';
const CLIENT_ID = process.env.AIRTEL_CLIENT_ID;
const CLIENT_SECRET = process.env.AIRTEL_CLIENT_SECRET;
const ENVIRONMENT = process.env.AIRTEL_ENVIRONMENT || 'sandbox';

async function getAccessToken() {
  const res = await axios.post(`${BASE_URL}/auth/oauth2/token`, {
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    grant_type: 'client_credentials',
  });
  return res.data.access_token;
}

/**
 * Request payment from customer — sends USSD prompt to phone
 */
async function requestToPay({ phone, amount, externalRef, description }) {
  const token = await getAccessToken();
  const transactionId = externalRef || uuidv4();
  const normalizedPhone = normalizeUgandaPhone(phone);

  const res = await axios.post(
    `${BASE_URL}/merchant/v2/payments/`,
    {
      reference: description || 'Katono Internet Bundle',
      subscriber: {
        country: 'UG',
        currency: 'UGX',
        msisdn: normalizedPhone,
      },
      transaction: {
        amount: String(amount),
        country: 'UG',
        currency: 'UGX',
        id: transactionId,
      },
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Country': 'UG',
        'X-Currency': 'UGX',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    }
  );

  return { referenceId: transactionId, status: 'pending', raw: res.data };
}

/**
 * Check payment status
 */
async function checkPaymentStatus(transactionId) {
  const token = await getAccessToken();
  const res = await axios.get(
    `${BASE_URL}/standard/v1/payments/${transactionId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Country': 'UG',
        'X-Currency': 'UGX',
        Accept: 'application/json',
      },
    }
  );
  return res.data;
}

function normalizeUgandaPhone(phone) {
  let p = String(phone).replace(/\s+/g, '').replace(/\+/g, '');
  if (p.startsWith('0')) p = '256' + p.slice(1);
  if (!p.startsWith('256')) p = '256' + p;
  return p;
}

module.exports = { requestToPay, checkPaymentStatus, normalizeUgandaPhone };
