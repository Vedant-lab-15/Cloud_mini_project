const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Verify JWT token
const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const apiKey = req.headers['x-api-key'];

  // Support API key auth for log ingestion
  if (apiKey) {
    try {
      const result = await pool.query('SELECT id, role FROM users WHERE api_key = $1', [apiKey]);
      if (result.rows.length === 0) return res.status(401).json({ error: 'Invalid API key' });
      req.user = result.rows[0];
      return next();
    } catch (err) {
      return res.status(500).json({ error: 'Auth error' });
    }
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Role-based access control
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

module.exports = { authenticate, authorize };
