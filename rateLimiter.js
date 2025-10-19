async function checkRateLimit(db, device_id) {
  return new Promise((resolve, reject) => {
    db.get(`SELECT last_sent_at FROM devices WHERE device_id = ?`, [device_id], (err, row) => {
      if (err) return reject({ message: 'Database error' });

      const now = Date.now();
      if (row && (now - row.last_sent_at) < (process.env.PER_DEVICE_DELAY_SEC * 1000)) {
        return reject({ status: 429, message: 'Too many requests - Please wait 45 seconds' });
      }
      resolve();
    });
  });
}

function updateLastSent(db, device_id) {
  const now = Date.now();
  db.run(
    `INSERT OR REPLACE INTO devices (device_id, last_sent_at) VALUES (?, ?)`,
    [device_id, now],
    (err) => {
      if (err) console.error('Error updating last_sent_at:', err);
    }
  );
}

module.exports = { checkRateLimit, updateLastSent };