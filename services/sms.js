/**
 * SMS Service via Africa's Talking
 * Register at: https://account.africastalking.com/
 * Uganda sandbox: use username='sandbox', get live key after going live
 */
const AfricasTalking = require('africastalking');

const at = AfricasTalking({
  username: process.env.AT_USERNAME || 'sandbox',
  apiKey: process.env.AT_API_KEY || 'test',
});

const sms = at.SMS;
const SENDER_ID = process.env.AT_SENDER_ID || 'KATONO';

async function sendSMS(phone, message) {
  try {
    const normalized = normalizePhone(phone);
    await sms.send({
      to: [normalized],
      message,
      from: SENDER_ID,
    });
    console.log(`SMS sent to ${normalized}`);
    return true;
  } catch (err) {
    console.error('SMS error:', err.message);
    return false;
  }
}

async function sendAlert50(phone, bundleName, expiresAt) {
  const msg =
    `KATONO ALERT: You have used 50% of your ${bundleName} bundle. ` +
    `Expires: ${expiresAt}. ` +
    `Buy more at katono.alastarit.com or dial *185*7# ` +
    `- ALASTAR IT COMPANY`;
  return sendSMS(phone, msg);
}

async function sendAlert80(phone, bundleName, expiresAt) {
  const msg =
    `KATONO ALERT: You have used 80% of your ${bundleName}! Only 20% remaining. ` +
    `Expires: ${expiresAt}. ` +
    `Renew now at katono.alastarit.com ` +
    `- ALASTAR IT COMPANY`;
  return sendSMS(phone, msg);
}

async function sendPurchaseConfirmation(phone, bundle, expiresAt) {
  const msg =
    `KATONO: Payment received! Your ${bundle.name} (${formatMB(bundle.data_mb)}) ` +
    `is now ACTIVE. Speed: ${bundle.speed_mbps}Mbps. ` +
    `Expires: ${expiresAt}. ` +
    `Track usage: katono.alastarit.com ` +
    `- ALASTAR IT COMPANY`;
  return sendSMS(phone, msg);
}

async function sendPaymentFailed(phone, bundleName) {
  const msg =
    `KATONO: Payment for ${bundleName} was NOT completed. ` +
    `Please try again at katono.alastarit.com ` +
    `- ALASTAR IT COMPANY`;
  return sendSMS(phone, msg);
}

function formatMB(mb) {
  return mb >= 1000 ? `${(mb / 1000).toFixed(0)}GB` : `${mb}MB`;
}

function normalizePhone(phone) {
  let p = String(phone).replace(/\s+/g, '');
  if (!p.startsWith('+')) p = '+' + p;
  if (p.startsWith('+0')) p = '+256' + p.slice(2);
  return p;
}

module.exports = { sendSMS, sendAlert50, sendAlert80, sendPurchaseConfirmation, sendPaymentFailed };
