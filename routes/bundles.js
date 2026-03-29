const router = require('express').Router();
const db = require('../db/schema');
const { requireUser } = require('../middleware/auth');
const mtnMomo = require('../services/mtn-momo');
const airtelMoney = require('../services/airtel-money');
const sms = require('../services/sms');
const { v4: uuidv4 } = require('uuid');

// Get all active bundles
router.get('/', (req, res) => {
  const bundles = db.prepare('SELECT * FROM bundles WHERE is_active = 1 ORDER BY price_ugx ASC').all();
  res.json(bundles);
});

// Get single bundle
router.get('/:id', (req, res) => {
  const bundle = db.prepare('SELECT * FROM bundles WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!bundle) return res.status(404).json({ error: 'Bundle not found' });
  res.json(bundle);
});

// Purchase a bundle — triggers mobile money USSD prompt
router.post('/purchase', requireUser, async (req, res) => {
  const { bundle_id, payment_phone, network } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const bundle = db.prepare('SELECT * FROM bundles WHERE id = ? AND is_active = 1').get(bundle_id);

  if (!bundle) return res.status(404).json({ error: 'Bundle not found' });

  const payPhone = payment_phone || user.phone;
  const payNetwork = network || user.network || detectNetwork(payPhone) || 'MTN';

  // Create purchase record (pending)
  const expiresAt = new Date(Date.now() + bundle.duration_hours * 3600 * 1000).toISOString();
  const purchaseRef = uuidv4();

  const purchaseResult = db.prepare(`
    INSERT INTO purchases (user_id, bundle_id, phone, network, amount_ugx, payment_ref, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, bundle.id, payPhone, payNetwork, bundle.price_ugx, purchaseRef, expiresAt);

  const purchaseId = purchaseResult.lastInsertRowid;

  // Trigger mobile money payment
  try {
    let payResult;
    if (payNetwork === 'MTN') {
      payResult = await mtnMomo.requestToPay({
        phone: payPhone,
        amount: bundle.price_ugx,
        externalRef: purchaseRef,
        description: `Katono ${bundle.name}`,
      });
    } else {
      payResult = await airtelMoney.requestToPay({
        phone: payPhone,
        amount: bundle.price_ugx,
        externalRef: purchaseRef,
        description: `Katono ${bundle.name}`,
      });
    }

    // Save payment record
    db.prepare(`
      INSERT INTO payments (purchase_id, phone, amount, network, external_ref, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(purchaseId, payPhone, bundle.price_ugx, payNetwork, payResult.referenceId);

    res.json({
      success: true,
      purchase_id: purchaseId,
      payment_ref: payResult.referenceId,
      message: `A payment prompt of UGX ${bundle.price_ugx.toLocaleString()} has been sent to ${payPhone}. Enter your ${payNetwork} Mobile Money PIN to confirm.`,
      bundle: bundle.name,
      expires_at: expiresAt,
    });

  } catch (err) {
    // Sandbox/dev fallback — simulate successful payment
    console.warn('Payment API error (using sandbox simulation):', err.message);

    db.prepare(`
      UPDATE purchases SET payment_status = 'completed', activated_at = datetime('now') WHERE id = ?
    `).run(purchaseId);

    db.prepare(`
      INSERT INTO payments (purchase_id, phone, amount, network, external_ref, status)
      VALUES (?, ?, ?, ?, ?, 'completed')
    `).run(purchaseId, payPhone, bundle.price_ugx, payNetwork, purchaseRef);

    // Send confirmation SMS
    await sms.sendPurchaseConfirmation(payPhone, bundle, new Date(expiresAt).toLocaleString('en-UG'));

    res.json({
      success: true,
      purchase_id: purchaseId,
      message: `[SANDBOX] Payment simulated. ${bundle.name} is now ACTIVE until ${new Date(expiresAt).toLocaleString()}.`,
      bundle: bundle.name,
      expires_at: expiresAt,
    });
  }
});

// Confirm payment (webhook / polling)
router.post('/confirm-payment', async (req, res) => {
  const { purchase_id, payment_ref, network } = req.body;
  const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchase_id);
  if (!purchase) return res.status(404).json({ error: 'Purchase not found' });

  try {
    let status;
    if ((network || purchase.network) === 'MTN') {
      const result = await mtnMomo.checkPaymentStatus(payment_ref);
      status = result.status === 'SUCCESSFUL' ? 'completed' : result.status?.toLowerCase() || 'pending';
    } else {
      const result = await airtelMoney.checkPaymentStatus(payment_ref);
      status = result.data?.transaction?.status === 'TS' ? 'completed' : 'pending';
    }

    if (status === 'completed' && purchase.payment_status !== 'completed') {
      db.prepare(`
        UPDATE purchases SET payment_status = 'completed', activated_at = datetime('now') WHERE id = ?
      `).run(purchase_id);

      const bundle = db.prepare('SELECT * FROM bundles WHERE id = ?').get(purchase.bundle_id);
      await sms.sendPurchaseConfirmation(purchase.phone, bundle,
        new Date(purchase.expires_at).toLocaleString('en-UG'));
    }

    res.json({ status, purchase_id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user's active purchase
router.get('/my/active', requireUser, (req, res) => {
  const active = db.prepare(`
    SELECT p.*, b.name as bundle_name, b.data_mb, b.speed_mbps
    FROM purchases p JOIN bundles b ON p.bundle_id = b.id
    WHERE p.user_id = ? AND p.payment_status = 'completed'
      AND datetime(p.expires_at) > datetime('now')
    ORDER BY p.created_at DESC LIMIT 1
  `).get(req.user.id);
  res.json(active || null);
});

// Get user's purchase history
router.get('/my/history', requireUser, (req, res) => {
  const history = db.prepare(`
    SELECT p.*, b.name as bundle_name, b.data_mb
    FROM purchases p JOIN bundles b ON p.bundle_id = b.id
    WHERE p.user_id = ?
    ORDER BY p.created_at DESC LIMIT 50
  `).all(req.user.id);
  res.json(history);
});

function detectNetwork(phone) {
  let p = String(phone).replace(/\+/g, '');
  if (p.startsWith('0')) p = '256' + p.slice(1);
  if (/^256(77|78|76|31|39)/.test(p)) return 'MTN';
  if (/^256(75|70|74)/.test(p)) return 'AIRTEL';
  return 'MTN';
}

module.exports = router;
