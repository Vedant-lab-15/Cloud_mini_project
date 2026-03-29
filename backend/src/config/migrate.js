require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const pool = require('./db');

const migrations = `
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'viewer' CHECK (role IN ('admin', 'editor', 'viewer')),
    api_key UUID DEFAULT uuid_generate_v4(),
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    level VARCHAR(10) NOT NULL CHECK (level IN ('ERROR', 'WARNING', 'INFO', 'DEBUG')),
    message TEXT NOT NULL,
    service VARCHAR(100) DEFAULT 'unknown',
    source_ip VARCHAR(45),
    user_id UUID,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_logs_level ON logs(level);
  CREATE INDEX IF NOT EXISTS idx_logs_service ON logs(service);
  CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs(created_at DESC);

  CREATE TABLE IF NOT EXISTS alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) UNIQUE NOT NULL,
    pattern VARCHAR(500) NOT NULL,
    time_window_seconds INTEGER NOT NULL DEFAULT 300,
    threshold INTEGER NOT NULL DEFAULT 5,
    severity VARCHAR(20) DEFAULT 'medium' CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    notification_channels JSONB DEFAULT '["email"]',
    enabled BOOLEAN DEFAULT true,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS alert_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    alert_id UUID REFERENCES alerts(id) ON DELETE CASCADE,
    triggered_at TIMESTAMPTZ DEFAULT NOW(),
    matched_logs JSONB DEFAULT '[]',
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'acknowledged', 'resolved')),
    acknowledged_by UUID REFERENCES users(id),
    acknowledged_at TIMESTAMPTZ
  );

  CREATE INDEX IF NOT EXISTS idx_alert_history_alert_id ON alert_history(alert_id);
  CREATE INDEX IF NOT EXISTS idx_alert_history_triggered_at ON alert_history(triggered_at DESC);

  -- Cloud simulation tables
  CREATE TABLE IF NOT EXISTS cloud_metrics (
    id SERIAL PRIMARY KEY,
    metric_name VARCHAR(100) NOT NULL,
    metric_value FLOAT NOT NULL,
    unit VARCHAR(20) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_cloud_metrics_timestamp ON cloud_metrics(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_cloud_metrics_name ON cloud_metrics(metric_name);

  CREATE TABLE IF NOT EXISTS cloud_alerts (
    id SERIAL PRIMARY KEY,
    alert_name VARCHAR(200) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    matched_count INTEGER DEFAULT 0,
    alert_data JSONB DEFAULT '{}',
    timestamp TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS cloud_resources (
    id SERIAL PRIMARY KEY,
    resource_type VARCHAR(50) NOT NULL,
    resource_name VARCHAR(200) NOT NULL,
    configuration JSONB DEFAULT '{}',
    status VARCHAR(20) DEFAULT 'simulated',
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  INSERT INTO cloud_resources (resource_type, resource_name, configuration) VALUES
    ('AWS_ECS',         'logmonitor-cluster',   '{"desired_count": 2, "max_count": 10, "min_count": 1}'),
    ('AWS_RDS',         'logmonitor-db',         '{"engine": "aurora-postgresql", "capacity": "0.5-2 ACU", "multi_az": true}'),
    ('AWS_ELASTICACHE', 'logmonitor-redis',      '{"node_type": "cache.t3.micro", "num_nodes": 1}'),
    ('AWS_SNS',         'logmonitor-alerts',     '{"topics": ["alerts", "errors", "warnings"]}'),
    ('AWS_CLOUDWATCH',  'logmonitor-metrics',    '{"metrics": ["LogsIngested", "ErrorLogs", "ResponseTime"]}'),
    ('AWS_LAMBDA',      'logmonitor-processor',  '{"runtime": "python3.11", "memory_mb": 128, "timeout_s": 30}')
  ON CONFLICT DO NOTHING;
`;

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Running migrations...');
    await client.query(migrations);
    console.log('Migrations completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
