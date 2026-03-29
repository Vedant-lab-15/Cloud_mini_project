const router = require('express').Router();
const pool = require('../config/db');
const cloudService = require('../services/cloudService');
const { authenticate } = require('../middleware/auth');

// GET /api/cloud/stats
router.get('/stats', authenticate, async (req, res) => {
  try {
    res.json(await cloudService.getSimulationStats());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cloud/resources
router.get('/resources', authenticate, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM cloud_resources ORDER BY resource_type');
    res.json(rows);
  } catch {
    // Fallback static data if table not yet migrated
    res.json([
      { resource_type: 'AWS_ECS', resource_name: 'logmonitor-cluster', configuration: { desired_count: 2, max_count: 10, min_count: 1 }, status: 'simulated' },
      { resource_type: 'AWS_RDS', resource_name: 'logmonitor-db', configuration: { engine: 'aurora-postgresql', capacity: '0.5–2 ACU', multi_az: true }, status: 'simulated' },
      { resource_type: 'AWS_ELASTICACHE', resource_name: 'logmonitor-redis', configuration: { node_type: 'cache.t3.micro', num_nodes: 1 }, status: 'simulated' },
      { resource_type: 'AWS_SNS', resource_name: 'logmonitor-alerts', configuration: { topics: ['alerts', 'errors', 'warnings'] }, status: 'simulated' },
      { resource_type: 'AWS_CLOUDWATCH', resource_name: 'logmonitor-metrics', configuration: { metrics: ['LogsIngested', 'ErrorLogs', 'ResponseTime'] }, status: 'simulated' },
      { resource_type: 'AWS_LAMBDA', resource_name: 'logmonitor-processor', configuration: { runtime: 'python3.11', memory: 128, timeout: 30 }, status: 'simulated' },
    ]);
  }
});

// GET /api/cloud/metrics
router.get('/metrics', authenticate, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT metric_name, metric_value, unit, timestamp FROM cloud_metrics ORDER BY timestamp DESC LIMIT 168'
    );
    if (rows.length > 0) return res.json(rows);
    throw new Error('no data');
  } catch {
    // Generate dummy 24h metrics on the fly
    const dummy = [];
    for (let i = 23; i >= 0; i--) {
      const ts = new Date(Date.now() - i * 3600000).toISOString();
      dummy.push({ metric_name: 'LogsIngested', metric_value: Math.floor(Math.random() * 800) + 200, unit: 'Count', timestamp: ts });
      dummy.push({ metric_name: 'ErrorLogs', metric_value: Math.floor(Math.random() * 40), unit: 'Count', timestamp: ts });
      dummy.push({ metric_name: 'ResponseTime', metric_value: Math.floor(Math.random() * 150) + 50, unit: 'Milliseconds', timestamp: ts });
    }
    res.json(dummy);
  }
});

// POST /api/cloud/simulate-deploy
router.post('/simulate-deploy', authenticate, async (req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    mode: 'simulated',
    services: [
      { name: 'ECS Cluster', status: 'deployed', details: '2 tasks running, auto-scaling enabled' },
      { name: 'RDS Aurora', status: 'deployed', details: 'Serverless v2, 0.5–2 ACU, Multi-AZ' },
      { name: 'ElastiCache Redis', status: 'deployed', details: 'cache.t3.micro, 1 node' },
      { name: 'SNS Topic', status: 'configured', details: 'Email + Slack subscriptions active' },
      { name: 'CloudWatch', status: 'configured', details: 'Dashboard + 3 alarms created' },
      { name: 'Lambda Processor', status: 'deployed', details: 'python3.11, 128MB, 30s timeout' },
    ],
    estimated_monthly_cost: {
      ecs_fargate: 18.50,
      rds_aurora: 29.00,
      elasticache: 12.00,
      api_gateway: 3.50,
      lambda: 0.20,
      cloudwatch: 0.50,
      sns: 0.05,
      total: 63.75,
    },
  });
});

module.exports = router;
