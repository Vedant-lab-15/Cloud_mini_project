const pool = require('../config/db');
const nodemailer = require('nodemailer');
const axios = require('axios');
const cloudService = require('./cloudService');

// Email transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Check all enabled alert rules against a new log entry
async function evaluateAlerts(log, wss) {
  try {
    const { rows: alerts } = await pool.query(
      'SELECT * FROM alerts WHERE enabled = true'
    );

    for (const alert of alerts) {
      let matches = false;
      try {
        const regex = new RegExp(alert.pattern, 'i');
        matches = regex.test(log.message) || regex.test(log.level) || regex.test(log.service);
      } catch {
        matches = log.message.includes(alert.pattern) || log.level.includes(alert.pattern);
      }

      if (!matches) continue;

      // Count matching logs in the time window
      // Wrap in try/catch: user-supplied pattern could be invalid Postgres regex
      const windowStart = new Date(Date.now() - alert.time_window_seconds * 1000).toISOString();
      let matchedLogs = [];
      try {
        const result = await pool.query(
          `SELECT id, timestamp, level, message, service FROM logs
           WHERE created_at >= $1
             AND (message ~* $2 OR level ~* $2 OR service ~* $2)
           ORDER BY timestamp DESC LIMIT 100`,
          [windowStart, alert.pattern]
        );
        matchedLogs = result.rows;
      } catch (regexErr) {
        // Invalid regex in pattern — fall back to plain ILIKE
        console.warn(`Alert "${alert.name}" has invalid regex pattern, falling back to ILIKE:`, regexErr.message);
        try {
          const result = await pool.query(
            `SELECT id, timestamp, level, message, service FROM logs
             WHERE created_at >= $1
               AND (message ILIKE $2 OR level ILIKE $2 OR service ILIKE $2)
             ORDER BY timestamp DESC LIMIT 100`,
            [windowStart, `%${alert.pattern}%`]
          );
          matchedLogs = result.rows;
        } catch (fallbackErr) {
          console.error(`Alert "${alert.name}" fallback query also failed:`, fallbackErr.message);
          continue;
        }
      }

      if (matchedLogs.length >= alert.threshold) {
        // Check if we already fired this alert recently (dedup within window)
        const { rows: recent } = await pool.query(`
          SELECT id FROM alert_history
          WHERE alert_id = $1
            AND triggered_at >= $2
            AND status = 'pending'
          LIMIT 1
        `, [alert.id, windowStart]);

        if (recent.length > 0) continue; // Already alerted in this window

        // Create alert history record
        const { rows: [history] } = await pool.query(`
          INSERT INTO alert_history (alert_id, matched_logs)
          VALUES ($1, $2)
          RETURNING *
        `, [alert.id, JSON.stringify(matchedLogs.map(l => l.id))]);

        // Send notifications
        const channels = alert.notification_channels || ['email'];
        await sendNotifications(alert, matchedLogs, channels);

        // Fire simulated/live cloud alert (SNS)
        cloudService.sendAlert(alert, matchedLogs).catch(console.error);

        // Send CloudWatch metric
        cloudService.sendMetric('AlertTriggered', 1, 'Count').catch(console.error);

        // Broadcast via WebSocket
        if (wss) {
          const payload = JSON.stringify({
            type: 'ALERT_TRIGGERED',
            data: { alert, history, matchedCount: matchedLogs.length }
          });
          wss.clients.forEach(client => {
            if (client.readyState === 1) client.send(payload);
          });
        }
      }
    }
  } catch (err) {
    console.error('Alert evaluation error:', err.message);
  }
}

async function sendNotifications(alert, matchedLogs, channels) {
  const subject = `[${alert.severity.toUpperCase()}] Alert: ${alert.name}`;
  const body = `
Alert: ${alert.name}
Severity: ${alert.severity}
Pattern: ${alert.pattern}
Matched: ${matchedLogs.length} logs in the last ${alert.time_window_seconds}s

Recent matches:
${matchedLogs.slice(0, 5).map(l => `  [${l.level}] ${l.service}: ${l.message}`).join('\n')}

Triggered at: ${new Date().toISOString()}
  `.trim();

  for (const channel of channels) {
    try {
      if (channel === 'email' && process.env.SMTP_USER) {
        await transporter.sendMail({
          from: process.env.ALERT_FROM_EMAIL || process.env.SMTP_USER,
          to: process.env.SMTP_USER,
          subject,
          text: body,
        });
      } else if (channel === 'slack' && process.env.SLACK_WEBHOOK_URL) {
        await axios.post(process.env.SLACK_WEBHOOK_URL, {
          text: `*${subject}*\n\`\`\`${body}\`\`\``
        });
      }
    } catch (err) {
      console.error(`Notification failed (${channel}):`, err.message);
    }
  }
}

module.exports = { evaluateAlerts };
