const nodemailer = require('nodemailer');
const fs = require('fs');

// Load SMTP configs from .env
const smtpAccounts = [];
for (let i = 1; i <= 5; i++) {
  const user = process.env[`SMTP_${i}_USER`];
  const pass = process.env[`SMTP_${i}_PASS`];
  if (user && pass) {
    smtpAccounts.push({
      transporter: nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass }
      }),
      index: i
    });
  }
}

// Function to get available transporter based on counters
async function getAvailableTransporter(db) {
  const today = new Date().toISOString().split('T')[0];

  return new Promise((resolve, reject) => {
    db.all(`SELECT * FROM smtp_counters WHERE date = ?`, [today], async (err, rows) => {
      if (err) return reject(err);

      // Initialize counters if not present
      if (rows.length < smtpAccounts.length) {
        for (let i = 1; i <= smtpAccounts.length; i++) {
          db.run(
            `INSERT OR IGNORE INTO smtp_counters (smtp_index, date, sent_today) VALUES (?, ?, 0)`,
            [i, today]
          );
        }
        // Re-fetch after init
        db.all(`SELECT * FROM smtp_counters WHERE date = ?`, [today], (err, updatedRows) => {
          if (err) return reject(err);
          resolve(findAvailable(updatedRows));
        });
      } else {
        resolve(findAvailable(rows));
      }
    });
  });

  function findAvailable(rows) {
    for (const account of smtpAccounts) {
      const counter = rows.find(r => r.smtp_index === account.index);
      if (counter && counter.sent_today < process.env.DAILY_LIMIT_PER_SMTP) {
        return { transporter: account.transporter, index: account.index };
      }
    }
    throw { status: 503, message: 'Service temporarily unavailable - All SMTP limits reached' };
  }
}

// Function to update counter after send
function updateCounter(db, index) {
  const today = new Date().toISOString().split('T')[0];
  db.run(
    `UPDATE smtp_counters SET sent_today = sent_today + 1 WHERE smtp_index = ? AND date = ?`,
    [index, today]
  );
}

// Function to send email
async function sendEmail(transporter, mailOptions) {
  return transporter.sendMail(mailOptions);
}

module.exports = { getAvailableTransporter, updateCounter, sendEmail };