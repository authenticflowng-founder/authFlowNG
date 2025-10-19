require('dotenv').config();
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const mailService = require('./mailService');

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize database
const db = new sqlite3.Database('authflowng.db');

// Embed SQL table creation directly here
const initSql = `
CREATE TABLE IF NOT EXISTS otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  otp TEXT NOT NULL,
  device_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  last_sent_at INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS smtp_counters (
  smtp_index INTEGER PRIMARY KEY,
  date TEXT,
  sent_today INTEGER DEFAULT 0
);
`;

db.exec(initSql, (err) => {
  if (err) console.error('Error initializing database:', err);
  else console.log('Database initialized.');
});

app.use(express.json());

// Endpoint: POST /send-otp
app.post('/send-otp', async (req, res) => {
  const { email, device_id, purpose } = req.body;
  if (!email || !device_id) {
    return res.status(400).json({ status: 'error', message: 'Missing required fields' });
  }

  try {
    await mailService.sendOtp(email, device_id, purpose);
    res.json({ status: 'success', message: 'OTP sent successfully' });
  } catch (error) {
    res.status(error.status || 500).json({ status: 'error', message: error.message });
  }
});

// Endpoint: POST /verify-otp
app.post('/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ status: 'error', message: 'Missing required fields' });
  }

  db.get(
    `SELECT * FROM otps WHERE email = ? AND otp = ? AND used = 0 AND expires_at > ?`,
    [email, otp, Date.now()],
    (err, row) => {
      if (err) {
        return res.status(500).json({ status: 'error', message: 'Database error' });
      }
      if (!row) {
        return res.status(400).json({ status: 'error', message: 'Invalid or expired OTP'});
      }

      db.run(`UPDATE otps SET used = 1 WHERE id = ?`, [row.id], (err) => {
        if (err) {
          return res.status(500).json({ status: 'error', message: 'Database error' });
        }
        res.json({ status: 'success', message: 'OTP verified' });
      });
    }
  );
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { db }; // Export db for use in other modules if needed