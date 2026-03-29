const router = require('express').Router();
const db = require('../db/schema');
const { requireAdmin } = require('../middleware/auth');
const { generateDailyReport, getWeeklySummary, getMonthlySummary } = require('../services/reports');

// ── Dashboard summary ─────────────────────────────────────────────────────────
router.get('/dashboard', requireAdmin, (req, res) => {
  const today = new Date().toISOString().split('T')[0];

  const todayStats = db.prepare(`
    SELECT COUNT(*) as sales, COALESCE(SUM(amount_ugx),0) as revenue
    FROM purchases WHERE DATE(created_at) = ? AND payment_status = 'completed'
  `).get(today);

  const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get().count;

  const activeBundles = db.prepare(`
    SELECT COUNT(*) as count FROM purchases
    WHERE payment_status = 'completed' AND datetime(expires_at) > datetime('now')
  `).get().count;

  const financials = db.prepare(`
    SELECT
      COALESCE(SUM(p.amount_ugx),0) as revenue,
      COALESCE(SUM(b.wholesale_cost_ugx),0) as cost
    FROM purchases p JOIN bundles b ON p.bundle_id = b.id
    WHERE p.payment_status = 'completed'
  `).get();

  const topBundle = db.prepare(`
    SELECT b.name FROM purchases p
    JOIN bundles b ON p.bundle_id = b.id
    WHERE p.payment_status = 'completed'
    GROUP BY b.id ORDER BY COUNT(*) DESC LIMIT 1
  `).get();

  // Last 7 days for charts
  const weekly = db.prepare(`
    SELECT DATE(created_at) as date,
      COUNT(*) as sales,
      COALESCE(SUM(amount_ugx),0) as revenue
    FROM purchases WHERE payment_status = 'completed'
      AND DATE(created_at) >= DATE('now','-6 days')
    GROUP BY DATE(created_at) ORDER BY date
  `).all();

  res.json({
    today_sales:    todayStats.sales,
    today_revenue:  todayStats.revenue,
    total_users:    totalUsers,
    active_bundles: activeBundles,
    all_time_profit: financials.revenue - financials.cost,
    top_bundle:     topBundle ? topBundle.name : '—',
    weekly,
  });
});

// ── All users ─────────────────────────────────────────────────────────────────
router.get('/users', requireAdmin, (req, res) => {
  const { search } = req.query;
  let query = `
    SELECT u.id, u.phone, u.name, u.network, u.created_at,
      COUNT(p.id) as purchase_count,
      COALESCE(SUM(CASE WHEN p.payment_status='completed' THEN p.amount_ugx ELSE 0 END),0) as total_spent
    FROM users u LEFT JOIN purchases p ON u.id = p.user_id
  `;
  const params = [];
  if (search) { query += ` WHERE u.phone LIKE ? OR u.name LIKE ?`; params.push(`%${search}%`, `%${search}%`); }
  query += ` GROUP BY u.id ORDER BY u.created_at DESC`;
  res.json(db.prepare(query).all(...params));
});

// ── All purchases ─────────────────────────────────────────────────────────────
router.get('/purchases', requireAdmin, (req, res) => {
  const { status, date } = req.query;
  let query = `
    SELECT p.id, p.phone, p.payment_phone, p.amount_ugx, p.payment_status,
      p.network, p.created_at, b.name as bundle_name
    FROM purchases p
    JOIN bundles b ON p.bundle_id = b.id
    WHERE 1=1
  `;
  const params = [];
  if (status) { query += ` AND p.payment_status = ?`; params.push(status); }
  if (date)   { query += ` AND DATE(p.created_at) = ?`; params.push(date); }
  query += ` ORDER BY p.created_at DESC LIMIT 500`;
  res.json(db.prepare(query).all(...params));
});

// ── Daily report ──────────────────────────────────────────────────────────────
router.get('/reports/daily', requireAdmin, (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];
  const report = generateDailyReport(date);
  res.json(report);
});

// ── Weekly summary ────────────────────────────────────────────────────────────
router.get('/reports/weekly', requireAdmin, (req, res) => {
  res.json(getWeeklySummary());
});

// ── Monthly summary ───────────────────────────────────────────────────────────
router.get('/reports/monthly', requireAdmin, (req, res) => {
  res.json(getMonthlySummary());
});

// ── Bundle management ─────────────────────────────────────────────────────────
router.get('/bundles', requireAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM bundles ORDER BY price_ugx').all());
});

router.post('/bundles', requireAdmin, (req, res) => {
  const { name, description, data_mb, speed_mbps, duration_hours, price_ugx, wholesale_cost_ugx, is_tiktok_optimized } = req.body;
  if (!name || !price_ugx || !data_mb || !duration_hours) {
    return res.status(400).json({ error: 'name, price_ugx, data_mb, duration_hours are required.' });
  }
  const result = db.prepare(`
    INSERT INTO bundles (name, description, data_mb, speed_mbps, duration_hours, price_ugx, wholesale_cost_ugx, is_tiktok_optimized)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, description || '', data_mb, speed_mbps || 1, duration_hours, price_ugx, wholesale_cost_ugx || 0, is_tiktok_optimized ? 1 : 0);
  res.json({ id: result.lastInsertRowid, message: 'Bundle created.' });
});

router.patch('/bundles/:id', requireAdmin, (req, res) => {
  const { price_ugx, is_active, name, description, speed_mbps, wholesale_cost_ugx } = req.body;
  db.prepare(`
    UPDATE bundles SET
      price_ugx = COALESCE(?, price_ugx),
      is_active = COALESCE(?, is_active),
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      speed_mbps = COALESCE(?, speed_mbps),
      wholesale_cost_ugx = COALESCE(?, wholesale_cost_ugx)
    WHERE id = ?
  `).run(price_ugx ?? null, is_active ?? null, name ?? null, description ?? null,
         speed_mbps ?? null, wholesale_cost_ugx ?? null, req.params.id);
  res.json({ message: 'Bundle updated.' });
});

module.exports = router;
