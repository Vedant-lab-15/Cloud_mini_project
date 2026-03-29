/**
 * Integration tests for the Log Monitoring API
 * Requires a running PostgreSQL + Redis (uses the real DB in test mode)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const request = require('supertest');
const app = require('../src/app'); // extracted app (no server.listen)

let token;
let apiKey;

beforeAll(async () => {
  // Login to get a JWT
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@logmonitor.com', password: 'admin123' });
  token = res.body.token;
  apiKey = res.body.user?.api_key;
});

// ── Auth ─────────────────────────────────────────────────
describe('POST /api/auth/login', () => {
  it('returns 200 and a token for valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@logmonitor.com', password: 'admin123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user.role).toBe('admin');
  });

  it('returns 401 for wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@logmonitor.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@logmonitor.com' });
    expect(res.status).toBe(400);
  });
});

// ── Log ingestion ─────────────────────────────────────────
describe('POST /api/logs', () => {
  it('ingests a valid log and returns 201', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('Authorization', `Bearer ${token}`)
      .send({ level: 'INFO', message: 'Test log from Jest', service: 'test-suite' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
  });

  it('accepts log via API key header', async () => {
    const res = await request(app)
      .post('/api/logs')
      .set('X-API-Key', apiKey)
      .send({ level: 'DEBUG', message: 'API key auth test', service: 'test-suite' });
    expect(res.status).toBe(201);
  });

  it('returns 400 when level is missing', async () => {
    const res = await request(app)
      .post('/api/logs')
      .send({ message: 'No level provided' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/level/i);
  });

  it('returns 400 for invalid level value', async () => {
    const res = await request(app)
      .post('/api/logs')
      .send({ level: 'VERBOSE', message: 'Bad level' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when message exceeds 10 000 chars', async () => {
    const res = await request(app)
      .post('/api/logs')
      .send({ level: 'INFO', message: 'x'.repeat(10001) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/10 000/);
  });

  it('accepts all valid log levels', async () => {
    for (const level of ['ERROR', 'WARNING', 'INFO', 'DEBUG']) {
      const res = await request(app)
        .post('/api/logs')
        .send({ level, message: `${level} test`, service: 'test-suite' });
      expect(res.status).toBe(201);
    }
  });
});

// ── Log retrieval ─────────────────────────────────────────
describe('GET /api/logs', () => {
  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/logs');
    expect(res.status).toBe(401);
  });

  it('returns paginated logs', async () => {
    const res = await request(app)
      .get('/api/logs?page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('pagination');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeLessThanOrEqual(10);
  });

  it('filters by level', async () => {
    const res = await request(app)
      .get('/api/logs?level=ERROR&limit=20')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    res.body.data.forEach(log => expect(log.level).toBe('ERROR'));
  });
});

// ── Stats ─────────────────────────────────────────────────
describe('GET /api/logs/stats', () => {
  it('returns stats with expected fields', async () => {
    const res = await request(app)
      .get('/api/logs/stats?time_range=24h')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('total_logs');
    expect(res.body).toHaveProperty('error_count');
    expect(res.body).toHaveProperty('services');
    expect(res.body).toHaveProperty('timeline');
  });
});

// ── Alerts ────────────────────────────────────────────────
describe('POST /api/alerts', () => {
  let createdAlertId;

  it('creates an alert rule', async () => {
    const res = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Jest Test Alert ${Date.now()}`, pattern: 'test-pattern', threshold: 3, severity: 'low' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    createdAlertId = res.body.id;
  });

  it('deletes the created alert rule', async () => {
    if (!createdAlertId) return;
    const res = await request(app)
      .delete(`/api/alerts/${createdAlertId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });
});
