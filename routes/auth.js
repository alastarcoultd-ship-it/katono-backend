const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/schema');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

// Register with phone number
router.post('/register', (req, res) => {
  const { phone, name, password, network } = req.body;
  if (!phone || !password) return res.status(400).json({ error: 'Phone and password required' });

  const normalized = normalizePhone(phone);
  if (!isValidUgandaPhone(normalized)) {
    return res.status(400).json({ error: 'Enter a valid Uganda phone number (07xx or 256xx)' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE phone = ?').get(normalized);
  if (exists) return res.status(409).json({ error: 'Phone number already registered. Please login.' });

  const hash = bcrypt.hashSync(password, 10);
  const net = detectNetwork(normalized) || network || 'MTN';

  const result = db.prepare(
    'INSERT INTO users (phone, name, password_hash, network) VALUES (?, ?, ?, ?)'
  ).run(normalized, name || '', hash, net);

  const token = jwt.sign({ id: result.lastInsertRowid, phone: normalized }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, phone: normalized, name: name || '', network: net, message: 'Account created! Welcome to Katono Bundles.' });
});

// Login
router.post('/login', (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return res.status(400).json({ error: 'Phone and password required' });

  const normalized = normalizePhone(phone);
  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(normalized);
  if (!user) return res.status(401).json({ error: 'Phone number not registered. Please sign up.' });
  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect password' });
  }

  const token = jwt.sign({ id: user.id, phone: user.phone }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, phone: user.phone, name: user.name, network: user.network });
});

// Admin login
router.post('/admin/login', (req, res) => {
  const { phone, password } = req.body;
  const admin = db.prepare('SELECT * FROM admins WHERE phone = ?').get(phone);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }
  const token = jwt.sign({ id: admin.id, phone: admin.phone, isAdmin: true }, JWT_SECRET, { expiresIn: '12h' });
  res.json({ token, name: admin.name });
});

function normalizePhone(phone) {
  let p = String(phone).replace(/\s+/g, '').replace(/\+/g, '');
  if (p.startsWith('0')) p = '256' + p.slice(1);
  if (!p.startsWith('256')) p = '256' + p;
  return p;
}

function isValidUgandaPhone(phone) {
  return /^256(7[0-9]|3[1-9])\d{7}$/.test(phone);
}

function detectNetwork(phone) {
  // MTN Uganda prefixes
  if (/^256(77|78|76|31|39)\d+/.test(phone)) return 'MTN';
  // Airtel Uganda prefixes
  if (/^256(75|70|74|200|201)\d+/.test(phone)) return 'AIRTEL';
  return null;
}

module.exports = router;
