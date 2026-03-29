const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const DB_PATH = path.join(__dirname, 'katono.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL`);
db.exec(`PRAGMA foreign_keys = ON`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT UNIQUE NOT NULL,
    name TEXT,
    password_hash TEXT,
    network TEXT DEFAULT 'MTN',
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bundles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    data_mb INTEGER NOT NULL,
    speed_mbps REAL DEFAULT 1.0,
    duration_hours INTEGER DEFAULT 24,
    price_ugx INTEGER NOT NULL,
    wholesale_cost_ugx INTEGER NOT NULL,
    is_tiktok_optimized INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    networks TEXT DEFAULT 'MTN,AIRTEL',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    bundle_id INTEGER NOT NULL,
    phone TEXT NOT NULL,
    payment_phone TEXT,
    network TEXT NOT NULL,
    amount_ugx INTEGER NOT NULL,
    payment_method TEXT DEFAULT 'mobile_money',
    payment_ref TEXT,
    payment_status TEXT DEFAULT 'pending',
    data_used_mb INTEGER DEFAULT 0,
    alert_50_sent INTEGER DEFAULT 0,
    alert_80_sent INTEGER DEFAULT 0,
    expires_at TEXT,
    activated_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (bundle_id) REFERENCES bundles(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL,
    phone TEXT NOT NULL,
    amount INTEGER NOT NULL,
    network TEXT NOT NULL,
    external_ref TEXT,
    status TEXT DEFAULT 'pending',
    raw_response TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (purchase_id) REFERENCES purchases(id)
  );

  CREATE TABLE IF NOT EXISTS daily_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_date TEXT UNIQUE NOT NULL,
    total_sales INTEGER DEFAULT 0,
    total_revenue_ugx INTEGER DEFAULT 0,
    total_cost_ugx INTEGER DEFAULT 0,
    profit_ugx INTEGER DEFAULT 0,
    new_users INTEGER DEFAULT 0,
    active_users INTEGER DEFAULT 0,
    bundle_breakdown TEXT,
    network_breakdown TEXT,
    generated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT UNIQUE NOT NULL,
    name TEXT DEFAULT 'Admin',
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

module.exports = db;
