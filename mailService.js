const fs = require('fs');
const path = require('path');
const { db } = require('./server');
const rateLimiter = require('./rateLimiter');
const otpGenerator = require('./otpGenerator');
const mailer = require('./mailer');

async function sendOtp(email, device_id, purpose) {
  // Check rate limit
  await rateLimiter.checkRateLimit(db, device_id);

  // Get available transporter
  const { transporter, index } = await mailer.getAvailableTransporter(db);

  // Generate OTP
  const otp = otpGenerator.generateOtp();
  const created_at = Date.now();
  const expires_at = created_at + (process.env.OTP_EXPIRES_MIN * 60 * 1000);

  // Store OTP in DB
  db.run(
    `INSERT INTO otps (email, otp, device_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
    [email, otp, device_id, created_at, expires_at],
    (err) => {
      if (err) throw { message: 'Database error storing OTP' };
    }
  );

  // Render template
  let template = fs.readFileSync('otpTemplate.html', 'utf8');
  template = template.replace('{{OTP}}', otp)
                     .replace('{{BRAND}}', 'AuthflowNG')
                     .replace('{{TAGLINE}}', 'The easiest way to send secure OTPs.');

  // Send email
  const mailOptions = {
    from: process.env[`SMTP_${index}_USER`],
    to: email,
    subject: `Your OTP for ${purpose}`,
    html: template
  };

  try {
    await mailer.sendEmail(transporter, mailOptions);
    mailer.updateCounter(db, index);
    rateLimiter.updateLastSent(db, device_id);
    logEvent(`OTP sent to ${email} via SMTP ${index}`);
  } catch (error) {
    logEvent(`Failed to send OTP to ${email}: ${error.message}`);
    throw { message: 'Failed to send OTP' };
  }
}

function logEvent(message) {
  const log = `${new Date().toISOString()} - ${message}\n`;
  fs.appendFileSync('logs.txt', log);
}

module.exports = { sendOtp };