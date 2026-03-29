/**
 * Log Generator Script
 * Simulates a real application sending logs to the monitoring system.
 * Usage: node scripts/generate_logs.js [count] [interval_ms]
 */

const axios = require(require('path').join(__dirname, '../backend/node_modules/axios'));

const API_URL = process.env.API_URL || 'http://localhost:5000/api/logs';
const API_KEY = process.env.API_KEY || '';
const COUNT = parseInt(process.argv[2]) || Infinity;
const INTERVAL = parseInt(process.argv[3]) || 2000;

const services = ['auth-service', 'api-gateway', 'payment-service', 'user-service', 'notification-service'];
const messages = {
  ERROR: ['Database connection failed', 'API timeout exceeded', 'Authentication failed', 'Payment processing error', 'Service unavailable'],
  WARNING: ['Slow response time: 2500ms', 'Retry attempt #3', 'Memory usage at 85%', 'Rate limit approaching'],
  INFO: ['User logged in', 'Request processed successfully', 'Cache updated', 'Health check passed'],
  DEBUG: ['Query executed in 8ms', 'Cache miss for key user:42', 'Config reloaded'],
};

const levels = ['ERROR', 'WARNING', 'INFO', 'INFO', 'INFO', 'DEBUG']; // weighted

let sent = 0;

async function sendLog() {
  const level = levels[Math.floor(Math.random() * levels.length)];
  const service = services[Math.floor(Math.random() * services.length)];
  const msgList = messages[level];
  const message = msgList[Math.floor(Math.random() * msgList.length)];

  const log = {
    level,
    message,
    service,
    metadata: { request_id: Math.random().toString(36).slice(2, 10), env: 'production' },
  };

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (API_KEY) headers['X-API-Key'] = API_KEY;
    await axios.post(API_URL, log, { headers });
    console.log(`[${new Date().toISOString()}] [${level}] ${service}: ${message}`);
    sent++;
  } catch (err) {
    console.error('Failed to send log:', err.response?.data?.error || err.message);
  }

  if (sent >= COUNT) {
    console.log(`\nDone. Sent ${sent} logs.`);
    process.exit(0);
  }
}

console.log(`Sending logs to ${API_URL} every ${INTERVAL}ms...`);
console.log('Press Ctrl+C to stop.\n');

sendLog();
const timer = setInterval(sendLog, INTERVAL);
process.on('SIGINT', () => { clearInterval(timer); console.log(`\nStopped. Sent ${sent} logs.`); process.exit(0); });
