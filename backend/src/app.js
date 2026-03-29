require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || '*', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'test' ? 'silent' : 'dev'));

const limiter = rateLimit({ windowMs: 60000, max: 500, message: { error: 'Too many requests' } });
app.use('/api/', limiter);

app.use('/api/auth',   require('./routes/auth'));
app.use('/api/logs',   require('./routes/logs'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/cloud',  require('./routes/cloud'));

app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
