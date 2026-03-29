/**
 * Generates 7 days of realistic CloudWatch-style metrics into the local DB.
 * Run once after seeding: node scripts/generate_cloud_demo_data.js
 */
// Resolve dotenv from backend's node_modules since scripts/ has no package.json
const nodePath = require('path');
require(nodePath.join(__dirname, '../backend/node_modules/dotenv')).config({ path: nodePath.join(__dirname, '../backend/.env') });
const { Pool } = require(nodePath.join(__dirname, '../backend/node_modules/pg'));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'logmonitor',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
});

async function generate() {
  const client = await pool.connect();
  try {
    console.log('Generating 7 days of cloud metrics...');
    const now = Date.now();
    const values = [];

    for (let i = 167; i >= 0; i--) {
      const ts = new Date(now - i * 3600000).toISOString();
      const hour = new Date(now - i * 3600000).getHours();
      // Simulate realistic traffic patterns (higher during business hours)
      const trafficMultiplier = hour >= 8 && hour <= 20 ? 1.5 : 0.5;

      values.push(`('LogsIngested', ${Math.floor((Math.random() * 600 + 200) * trafficMultiplier)}, 'Count', '${ts}', '{}')`);
      values.push(`('ErrorLogs', ${Math.floor(Math.random() * 30 * trafficMultiplier)}, 'Count', '${ts}', '{}')`);
      values.push(`('ResponseTime', ${Math.floor(Math.random() * 150 + 50)}, 'Milliseconds', '${ts}', '{}')`);
      values.push(`('ActiveConnections', ${Math.floor(Math.random() * 80 + 20)}, 'Count', '${ts}', '{}')`);
    }

    await client.query(`
      INSERT INTO cloud_metrics (metric_name, metric_value, unit, timestamp, metadata)
      VALUES ${values.join(',')}
    `);

    console.log(`Done. Inserted ${values.length} metric data points.`);
  } catch (err) {
    console.error('Failed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

generate();
