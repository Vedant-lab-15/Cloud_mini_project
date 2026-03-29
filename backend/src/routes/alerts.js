const router = require('express').Router();
const pool = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

// GET /api/alerts
router.get('/', authenticate, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT a.*, u.username as created_by_name,
        (SELECT COUNT(*) FROM alert_history ah WHERE ah.alert_id = a.id) as trigger_count,
        (SELECT COUNT(*) FROM alert_history ah WHERE ah.alert_id = a.id AND ah.status = 'pending') as pending_count
      FROM alerts a
      LEFT JOIN users u ON a.created_by = u.id
      ORDER BY a.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/alerts
router.post('/', authenticate, authorize('admin', 'editor'), async (req, res) => {
  const { name, pattern, time_window_seconds, threshold, severity, notification_channels } = req.body;
  if (!name || !pattern) return res.status(400).json({ error: 'name and pattern are required' });

  try {
    const { rows } = await pool.query(`
      INSERT INTO alerts (name, pattern, time_window_seconds, threshold, severity, notification_channels, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [name, pattern, time_window_seconds || 300, threshold || 5, severity || 'medium',
        JSON.stringify(notification_channels || ['email']), req.user.id]);
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/alerts/:id
router.put('/:id', authenticate, authorize('admin', 'editor'), async (req, res) => {
  const { name, pattern, time_window_seconds, threshold, severity, notification_channels, enabled } = req.body;
  try {
    const { rows } = await pool.query(`
      UPDATE alerts SET
        name = COALESCE($1, name),
        pattern = COALESCE($2, pattern),
        time_window_seconds = COALESCE($3, time_window_seconds),
        threshold = COALESCE($4, threshold),
        severity = COALESCE($5, severity),
        notification_channels = COALESCE($6, notification_channels),
        enabled = COALESCE($7, enabled),
        updated_at = NOW()
      WHERE id = $8
      RETURNING *
    `, [name, pattern, time_window_seconds, threshold, severity,
        notification_channels ? JSON.stringify(notification_channels) : null,
        enabled, req.params.id]);

    if (rows.length === 0) return res.status(404).json({ error: 'Alert not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM alerts WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Alert not found' });
    res.json({ message: 'Alert deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/alerts/history
router.get('/history', authenticate, async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  try {
    const { rows } = await pool.query(`
      SELECT ah.*, a.name as alert_name, a.severity,
             u.username as acknowledged_by_name
      FROM alert_history ah
      JOIN alerts a ON ah.alert_id = a.id
      LEFT JOIN users u ON ah.acknowledged_by = u.id
      ORDER BY ah.triggered_at DESC
      LIMIT $1 OFFSET $2
    `, [parseInt(limit), offset]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/alerts/history/:id/acknowledge
router.post('/history/:id/acknowledge', authenticate, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      UPDATE alert_history
      SET status = 'acknowledged', acknowledged_by = $1, acknowledged_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [req.user.id, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'History record not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
