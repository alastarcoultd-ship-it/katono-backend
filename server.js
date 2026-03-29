require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Rate limiting — prevent abuse
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: { error: 'Too many attempts. Try again in 15 minutes.' } }));
app.use('/api/bundles/purchase', rateLimit({ windowMs: 60 * 1000, max: 5, message: { error: 'Slow down — max 5 purchases per minute.' } }));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/bundles', require('./routes/bundles'));
app.use('/api/admin', require('./routes/admin'));

// Serve customer portal
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../frontend/index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, '../frontend/admin/index.html')));

// ── Scheduled jobs ─────────────────────────────────────────────────────────────

// Generate daily report at 11:55 PM every day
cron.schedule('55 23 * * *', () => {
  const { generateDailyReport } = require('./services/reports');
  const today = new Date().toISOString().split('T')[0];
  console.log(`[CRON] Generating daily report for ${today}`);
  generateDailyReport(today);
});

// Check for 50%/80% usage alerts every 30 minutes
cron.schedule('*/30 * * * *', async () => {
  const db = require('./db/schema');
  const sms = require('./services/sms');
  const { qn } = require('./db/schema');

  const activePurchases = db.prepare(`
    SELECT p.*, b.name as bundle_name, b.data_mb
    FROM purchases p JOIN bundles b ON p.bundle_id = b.id
    WHERE p.payment_status = 'completed'
      AND datetime(p.expires_at) > datetime('now')
      AND (p.alert_50_sent = 0 OR p.alert_80_sent = 0)
  `).all();

  for (const purchase of activePurchases) {
    const usagePct = purchase.data_mb > 0 ? (purchase.data_used_mb / purchase.data_mb) * 100 : 0;
    const expiresStr = new Date(purchase.expires_at).toLocaleString('en-UG');

    if (usagePct >= 50 && !purchase.alert_50_sent) {
      await sms.sendAlert50(purchase.phone, purchase.bundle_name, expiresStr);
      db.prepare('UPDATE purchases SET alert_50_sent = 1 WHERE id = ?').run(purchase.id);
    }
    if (usagePct >= 80 && !purchase.alert_80_sent) {
      await sms.sendAlert80(purchase.phone, purchase.bundle_name, expiresStr);
      db.prepare('UPDATE purchases SET alert_80_sent = 1 WHERE id = ?').run(purchase.id);
    }
  }
});

// ── Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', name: 'Katono Bundles API', company: 'ALASTAR IT COMPANY U LTD' }));

app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════════╗`);
  console.log(`║   KATONO INTERNET BUNDLES - ALASTAR IT  ║`);
  console.log(`║   Server running on http://localhost:${PORT}  ║`);
  console.log(`║   Admin: http://localhost:${PORT}/admin      ║`);
  console.log(`╚══════════════════════════════════════════╝\n`);
});
