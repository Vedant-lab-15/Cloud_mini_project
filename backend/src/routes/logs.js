const router = require('express').Router();
const pool = require('../config/db');
const redisClient = require('../config/redis');
const { authenticate } = require('../middleware/auth');
const { evaluateAlerts } = require('../services/alertService');
const cloudService = require('../services/cloudService');

// POST /api/logs
// Auth: optional API key or JWT. Open to allow external services to push logs.
// Rate-limited at server level (1000 req/min). Message capped at 10 000 chars.
router.post('/', async (req, res) => {
  const { level, message, service, source_ip, user_id, metadata } = req.body;

  if (!level || !message)
    return res.status(400).json({ error: 'level and message are required' });

  if (message.length > 10000)
    return res.status(400).json({ error: 'message must be 10 000 characters or fewer' });

  const validLevels = ['ERROR', 'WARNING', 'INFO', 'DEBUG'];
  if (!validLevels.includes(level.toUpperCase()))
    return res.status(400).json({ error: `level must be one of: ${validLevels.join(', ')}` });

  // Optional: identify caller via API key if provided
  const apiKey = req.headers['x-api-key'];
  let callerId = null;
  if (apiKey) {
    try {
      const { rows } = await pool.query('SELECT id FROM users WHERE api_key = $1', [apiKey]);
      if (rows.length) callerId = rows[0].id;
    } catch { /* non-fatal */ }
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO logs (level, message, service, source_ip, user_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        level.toUpperCase(),
        message.trim(),
        (service || 'unknown').slice(0, 100),
        source_ip || req.ip,
        user_id || callerId || null,
        JSON.stringify(metadata || {}),
      ]
    );

    const log = rows[0];

    // Invalidate stats cache (non-fatal if Redis is down)
    await redisClient.del('stats:24h').catch(() => {});
    await redisClient.del('stats:1h').catch(() => {});

    // Broadcast to WebSocket clients
    const wss = req.app.get('wss');
    if (wss) {
      const payload = JSON.stringify({ type: 'NEW_LOG', data: log });
      wss.clients.forEach(c => { if (c.readyState === 1) c.send(payload); });
    }

    // Async: alert evaluation + cloud metrics (never block the response)
    evaluateAlerts(log, wss).catch(console.error);
    cloudService.sendMetric('LogsIngested', 1).catch(console.error);
    if (log.level === 'ERROR') cloudService.sendMetric('ErrorLogs', 1).catch(console.error);

    res.status(201).json({ id: log.id, message: 'Log ingested successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/logs
router.get('/', authenticate, async (req, res) => {
  const { page = 1, limit = 50, level, service, search, start_date, end_date } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const conditions = [];
  const params = [];
  let p = 1;

  if (level)      { conditions.push(`level = $${p++}`);                                    params.push(level.toUpperCase()); }
  if (service)    { conditions.push(`service ILIKE $${p++}`);                              params.push(`%${service}%`); }
  if (search)     { conditions.push(`(message ILIKE $${p} OR service ILIKE $${p})`);       params.push(`%${search}%`); p++; }
  if (start_date) { conditions.push(`timestamp >= $${p++}`);                               params.push(start_date); }
  if (end_date)   { conditions.push(`timestamp <= $${p++}`);                               params.push(end_date); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const [countRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*) FROM logs ${where}`, params),
      pool.query(
        `SELECT * FROM logs ${where} ORDER BY timestamp DESC LIMIT $${p} OFFSET $${p + 1}`,
        [...params, parseInt(limit), offset]
      ),
    ]);

    res.json({
      data: dataRes.rows,
      pagination: {
        page: parseInt(page), limit: parseInt(limit),
        total: parseInt(countRes.rows[0].count),
        pages: Math.ceil(parseInt(countRes.rows[0].count) / parseInt(limit)),
      },
      filters_applied: { level, service, search, start_date, end_date },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/logs/stats
router.get('/stats', authenticate, async (req, res) => {
  const { time_range = '24h' } = req.query;
  const cacheKey = `stats:${time_range}`;

  try {
    const cached = await redisClient.get(cacheKey).catch(() => null);
    if (cached) return res.json(JSON.parse(cached));

    const hours = time_range === '1h' ? 1 : time_range === '7d' ? 168 : 24;
    const since = new Date(Date.now() - hours * 3600000).toISOString();

    const [totals, services, timeline] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) as total_logs,
           COUNT(*) FILTER (WHERE level='ERROR')   as error_count,
           COUNT(*) FILTER (WHERE level='WARNING') as warning_count,
           COUNT(*) FILTER (WHERE level='INFO')    as info_count,
           COUNT(*) FILTER (WHERE level='DEBUG')   as debug_count
         FROM logs WHERE timestamp >= $1`, [since]
      ),
      pool.query(
        `SELECT service, COUNT(*) as count FROM logs
         WHERE timestamp >= $1 GROUP BY service ORDER BY count DESC LIMIT 10`, [since]
      ),
      pool.query(
        `SELECT date_trunc('hour', timestamp) as hour,
           COUNT(*) as total,
           COUNT(*) FILTER (WHERE level='ERROR')   as errors,
           COUNT(*) FILTER (WHERE level='WARNING') as warnings
         FROM logs WHERE timestamp >= $1 GROUP BY hour ORDER BY hour ASC`, [since]
      ),
    ]);

    const stats = { ...totals.rows[0], services: services.rows, timeline: timeline.rows, time_range };
    await redisClient.setEx(cacheKey, 30, JSON.stringify(stats)).catch(() => {});
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/logs/export
router.get('/export', authenticate, async (req, res) => {
  const { format = 'json', level, service, start_date, end_date } = req.query;
  const conditions = [];
  const params = [];
  let p = 1;

  if (level)      { conditions.push(`level = $${p++}`);       params.push(level); }
  if (service)    { conditions.push(`service ILIKE $${p++}`); params.push(`%${service}%`); }
  if (start_date) { conditions.push(`timestamp >= $${p++}`);  params.push(start_date); }
  if (end_date)   { conditions.push(`timestamp <= $${p++}`);  params.push(end_date); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const { rows } = await pool.query(
      `SELECT * FROM logs ${where} ORDER BY timestamp DESC LIMIT 10000`, params
    );

    if (format === 'csv') {
      const csv = [
        'id,timestamp,level,message,service,source_ip,created_at',
        ...rows.map(r =>
          `"${r.id}","${r.timestamp}","${r.level}","${r.message.replace(/"/g, '""')}","${r.service}","${r.source_ip}","${r.created_at}"`
        ),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=logs.csv');
      return res.send(csv);
    }

    res.setHeader('Content-Disposition', 'attachment; filename=logs.json');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
