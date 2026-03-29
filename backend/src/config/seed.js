require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./db');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const services = ['auth-service', 'api-gateway', 'payment-service', 'user-service', 'notification-service'];
const levels = ['ERROR', 'WARNING', 'INFO', 'DEBUG'];
const levelWeights = [0.1, 0.2, 0.5, 0.2]; // probability weights

const messages = {
  ERROR: ['Database connection failed', 'API timeout exceeded', 'Authentication failed', 'Invalid input data', 'Service unavailable', 'Memory limit exceeded'],
  WARNING: ['Slow response time detected', 'Retry attempt #3', 'Memory usage at 80%', 'Rate limit approaching', 'Deprecated API called'],
  INFO: ['User logged in successfully', 'Data fetched from cache', 'Health check passed', 'Request processed', 'Cache updated', 'Session created'],
  DEBUG: ['Query executed in 12ms', 'Cache miss for key user:123', 'Middleware chain completed', 'Config loaded', 'Connection pool size: 10'],
};

function weightedRandom(weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Seeding database...');

    // Create admin user
    const hash = await bcrypt.hash('admin123', 10);
    await client.query(`
      INSERT INTO users (username, email, password_hash, role)
      VALUES ('admin', 'admin@logmonitor.com', $1, 'admin')
      ON CONFLICT (email) DO NOTHING
    `, [hash]);

    // Create viewer user
    const viewerHash = await bcrypt.hash('viewer123', 10);
    await client.query(`
      INSERT INTO users (username, email, password_hash, role)
      VALUES ('viewer', 'viewer@logmonitor.com', $1, 'viewer')
      ON CONFLICT (email) DO NOTHING
    `, [viewerHash]);

    // Seed 500 logs over the last 24 hours
    const now = Date.now();
    const logValues = [];
    for (let i = 0; i < 500; i++) {
      const levelIdx = weightedRandom(levelWeights);
      const level = levels[levelIdx];
      const service = services[Math.floor(Math.random() * services.length)];
      const message = messages[level][Math.floor(Math.random() * messages[level].length)];
      const timestamp = new Date(now - Math.random() * 24 * 60 * 60 * 1000).toISOString();
      const metadata = JSON.stringify({ request_id: uuidv4().slice(0, 8), env: 'production' });
      logValues.push(`('${uuidv4()}', '${timestamp}', '${level}', '${message}', '${service}', '192.168.1.${Math.floor(Math.random() * 255)}', '${metadata}')`);
    }

    await client.query(`
      INSERT INTO logs (id, timestamp, level, message, service, source_ip, metadata)
      VALUES ${logValues.join(',')}
    `);

    // Seed default alert rules
    const adminResult = await client.query(`SELECT id FROM users WHERE email = 'admin@logmonitor.com'`);
    const adminId = adminResult.rows[0]?.id;

    await client.query(`
      INSERT INTO alerts (name, pattern, time_window_seconds, threshold, severity, notification_channels, created_by)
      VALUES
        ('High Error Rate', 'ERROR', 300, 5, 'high', '["email"]', $1),
        ('Critical Auth Failures', 'Authentication failed', 60, 3, 'critical', '["email", "slack"]', $1),
        ('Payment Service Errors', 'payment-service.*ERROR', 300, 2, 'critical', '["email"]', $1)
      ON CONFLICT (name) DO NOTHING
    `, [adminId]);

    console.log('Seed completed. Users: admin/admin123, viewer/viewer123');
  } catch (err) {
    console.error('Seed failed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
