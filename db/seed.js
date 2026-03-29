require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const db = require('./schema');
const bcrypt = require('bcryptjs');

// Seed default bundles — Katono Internet Bundles pricing
const bundles = [
  {
    name: 'Katono TikTok 24H',
    description: 'Unlimited TikTok + social media for 24 hours. Perfect for content creators!',
    data_mb: 3000,
    speed_mbps: 1.5,
    duration_hours: 24,
    price_ugx: 1500,
    wholesale_cost_ugx: 900,
    is_tiktok_optimized: 1,
    networks: 'MTN,AIRTEL'
  },
  {
    name: 'Katono Basic 24H',
    description: 'Light browsing & WhatsApp for 24 hours.',
    data_mb: 1000,
    speed_mbps: 1.0,
    duration_hours: 24,
    price_ugx: 1000,
    wholesale_cost_ugx: 600,
    is_tiktok_optimized: 0,
    networks: 'MTN,AIRTEL'
  },
  {
    name: 'Katono Plus 24H',
    description: 'All apps, streaming & TikTok for 24 hours. Best value!',
    data_mb: 5000,
    speed_mbps: 2.0,
    duration_hours: 24,
    price_ugx: 2500,
    wholesale_cost_ugx: 1500,
    is_tiktok_optimized: 1,
    networks: 'MTN,AIRTEL'
  },
  {
    name: 'Katono Premium 24H',
    description: 'Heavy usage — video calls, downloads, gaming & TikTok LIVE.',
    data_mb: 10000,
    speed_mbps: 5.0,
    duration_hours: 24,
    price_ugx: 5000,
    wholesale_cost_ugx: 3000,
    is_tiktok_optimized: 1,
    networks: 'MTN,AIRTEL'
  },
  {
    name: 'Katono Night 8H',
    description: 'Midnight bundle — 10PM to 6AM. Download & stream overnight.',
    data_mb: 8000,
    speed_mbps: 5.0,
    duration_hours: 8,
    price_ugx: 2000,
    wholesale_cost_ugx: 1200,
    is_tiktok_optimized: 1,
    networks: 'MTN,AIRTEL'
  },
  {
    name: 'Katono Weekly',
    description: '7 days of browsing, TikTok & social media. Save more!',
    data_mb: 15000,
    speed_mbps: 2.0,
    duration_hours: 168,
    price_ugx: 10000,
    wholesale_cost_ugx: 6000,
    is_tiktok_optimized: 1,
    networks: 'MTN,AIRTEL'
  }
];

const insertBundle = db.prepare(`
  INSERT OR IGNORE INTO bundles
    (name, description, data_mb, speed_mbps, duration_hours, price_ugx, wholesale_cost_ugx, is_tiktok_optimized, networks)
  VALUES
    (@name, @description, @data_mb, @speed_mbps, @duration_hours, @price_ugx, @wholesale_cost_ugx, @is_tiktok_optimized, @networks)
`);

bundles.forEach(b => insertBundle.run(b));
console.log(`✓ ${bundles.length} bundles seeded`);

// Seed admin account
const adminPhone = process.env.ADMIN_PHONE || '256774537435';
const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
const hash = bcrypt.hashSync(adminPassword, 10);

db.prepare(`INSERT OR IGNORE INTO admins (phone, name, password_hash) VALUES (?, 'Alastar Admin', ?)`).run(adminPhone, hash);
console.log(`✓ Admin account seeded: ${adminPhone}`);
console.log('\nDone! Run: node server.js');
