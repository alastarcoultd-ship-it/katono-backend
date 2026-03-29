/**
 * MTN Mobile Money (MoMo) Uganda Integration
 * API Docs: https://momodeveloper.mtn.com/
 * Get sandbox credentials at: https://momodeveloper.mtn.com/
 */
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

const BASE_URL = process.env.MTN_MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com';
const SUBSCRIPTION_KEY = process.env.MTN_SUBSCRIPTION_KEY;
const API_USER = process.env.MTN_API_USER;
const API_KEY = process.env.MTN_API_KEY;
const ENVIRONMENT = process.env.MTN_ENVIRONMENT || 'sandbox';

async function getAccessToken() {
  const credentials = Buffer.from(`${API_USER}:${API_KEY}`).toString('base64');
  const res = await axios.post(
    `${BASE_URL}/collection/token/`,
    {},
    {
      headers: {
        Authorization: `Basic ${credentials}`,
        'Ocp-Apim-Subscription-Key': SUBSCRIPTION_KEY,
      },
    }
  );
  return res.data.access_token;
}

/**
 * Request payment from a customer via USSD push prompt
 * This sends a USSD popup to the customer's phone asking them to enter their PIN
 */
async function requestToPay({ phone, amount, externalRef, description }) {
  const token = await getAccessToken();
  const referenceId = uuidv4();

  // Normalize phone: remove leading 0 or +256, add 256
  const normalizedPhone = normalizeUgandaPhone(phone);

  await axios.post(
    `${BASE_URL}/collection/v1_0/requesttopay`,
    {
      amount: String(amount),
      currency: 'UGX',
      externalId: externalRef || referenceId,
      payer: {
        partyIdType: 'MSISDN',
        partyId: normalizedPhone,
      },
      payerMessage: description || 'Katono Internet Bundle',
      payeeNote: 'Katono Internet Bundles - ALASTAR IT',
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Reference-Id': referenceId,
        'X-Target-Environment': ENVIRONMENT,
        'Ocp-Apim-Subscription-Key': SUBSCRIPTION_KEY,
        'Content-Type': 'application/json',
      },
    }
  );

  return { referenceId, status: 'pending' };
}

/**
 * Check payment status
 */
async function checkPaymentStatus(referenceId) {
  const token = await getAccessToken();
  const res = await axios.get(
    `${BASE_URL}/collection/v1_0/requesttopay/${referenceId}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Target-Environment': ENVIRONMENT,
        'Ocp-Apim-Subscription-Key': SUBSCRIPTION_KEY,
      },
    }
  );
  return res.data; // { status: 'SUCCESSFUL' | 'FAILED' | 'PENDING', ... }
}

function normalizeUgandaPhone(phone) {
  let p = String(phone).replace(/\s+/g, '').replace(/\+/g, '');
  if (p.startsWith('0')) p = '256' + p.slice(1);
  if (!p.startsWith('256')) p = '256' + p;
  return p;
}

module.exports = { requestToPay, checkPaymentStatus, normalizeUgandaPhone };
