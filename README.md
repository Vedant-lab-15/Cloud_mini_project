# Cloud Log Monitor

A production-ready, real-time log monitoring and alerting system built with a cloud-native architecture.

[![Node.js](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-blue)](https://postgresql.org)
[![Redis](https://img.shields.io/badge/Redis-7-red)](https://redis.io)
[![React](https://img.shields.io/badge/React-18-61dafb)](https://reactjs.org)
[![Tests](https://img.shields.io/badge/Tests-15%20passing-brightgreen)](#testing)

---

## Overview

Cloud Log Monitor collects logs from any application via a REST API, processes them in real-time, evaluates configurable alert rules, and delivers notifications through email or Slack. A live WebSocket-powered dashboard visualizes everything as it happens.

The system includes a **cloud simulation layer** — all AWS service calls (CloudWatch metrics, SNS alerts, Lambda) are abstracted behind a single interface that runs locally for development and switches to real AWS with one environment variable change.

---

## Architecture

```
Applications / Services
        │
        ▼  POST /api/logs
┌───────────────────────┐
│   Express REST API    │  ← JWT + API Key auth
│   Node.js 18          │  ← Rate limiting, input validation
└──────────┬────────────┘
           │
    ┌──────┴──────┐
    ▼             ▼
PostgreSQL      Redis
(logs, alerts,  (stats cache,
 users)          30s TTL)
    │
    ▼
Alert Engine ──→ Email / Slack / SNS (simulated)
    │
    ▼
WebSocket ──→ React Dashboard (real-time)
    │
    ▼
CloudWatch Metrics (simulated → real AWS)
```

**Cloud services abstracted (simulation → live AWS):**

| Local (Simulation) | AWS (Live) |
|---|---|
| PostgreSQL `cloud_metrics` table | CloudWatch `PutMetricData` |
| PostgreSQL `cloud_alerts` table | SNS `Publish` |
| Local `./archives/` folder | S3 `PutObject` |
| Express handler | Lambda function |

---

## Quick Start

**One command:**

```bash
cd cloud-log-monitor
chmod +x start.sh && ./start.sh
```

The script handles everything: checks prerequisites, starts PostgreSQL/Redis, runs migrations, seeds demo data, installs dependencies, and launches both servers.

- Frontend: http://localhost:3000
- API: http://localhost:5000
- Login: `admin@logmonitor.com` / `admin123`

---

## Manual Setup

**Prerequisites:** Node.js 18+, PostgreSQL 15, Redis 7

```bash
# 1. Install dependencies
npm install --prefix backend
npm install --prefix frontend

# 2. Configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your DB credentials

# 3. Database setup
node backend/src/config/migrate.js
node backend/src/config/seed.js
node scripts/generate_cloud_demo_data.js

# 4. Start backend
node backend/src/server.js

# 5. Start frontend (new terminal)
npm start --prefix frontend
```

---

## Project Structure

```
cloud-log-monitor/
├── backend/
│   ├── src/
│   │   ├── app.js              # Express app (no server.listen)
│   │   ├── server.js           # HTTP + WebSocket server
│   │   ├── config/
│   │   │   ├── db.js           # PostgreSQL pool
│   │   │   ├── redis.js        # Redis client
│   │   │   ├── migrate.js      # Schema migrations
│   │   │   └── seed.js         # Demo data
│   │   ├── middleware/
│   │   │   └── auth.js         # JWT + API key middleware
│   │   ├── routes/
│   │   │   ├── auth.js         # Login, register, /me
│   │   │   ├── logs.js         # Ingest, query, stats, export
│   │   │   ├── alerts.js       # Alert CRUD + history
│   │   │   └── cloud.js        # Cloud simulation endpoints
│   │   └── services/
│   │       ├── alertService.js # Alert evaluation engine
│   │       └── cloudService.js # AWS abstraction layer
│   ├── __tests__/
│   │   └── logs.test.js        # 15 integration tests
│   ├── .env.example
│   └── package.json
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── Dashboard.js    # KPIs, charts, live stream
│       │   ├── Logs.js         # Log explorer with filters
│       │   ├── Alerts.js       # Alert rules + history
│       │   ├── CloudDashboard.js # AWS resources + metrics
│       │   └── Settings.js     # Profile, API key, config
│       ├── hooks/
│       │   └── useWebSocket.js # WS with exponential backoff
│       └── services/
│           └── api.js          # Axios with JWT interceptor
├── infrastructure/
│   ├── main.tf                 # AWS resources (Terraform)
│   ├── variables.tf
│   └── terraform.tfvars.example
├── scripts/
│   ├── generate_logs.js        # Simulate app sending logs
│   └── generate_cloud_demo_data.js
├── docker-compose.yml
├── start.sh                    # One-shot startup script
└── README.md
```

---

## API Reference

All endpoints return JSON. Authenticated endpoints require `Authorization: Bearer <token>` or `X-API-Key: <key>`.

### Auth

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | — | Returns JWT token |
| GET | `/api/auth/me` | JWT | Current user profile |
| POST | `/api/auth/register` | — | Create account |

### Logs

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/logs` | Optional API Key | Ingest a log entry |
| GET | `/api/logs` | JWT | List logs (paginated, filterable) |
| GET | `/api/logs/stats` | JWT | Aggregated stats by time range |
| GET | `/api/logs/export` | JWT | Export as CSV or JSON |

**Ingest a log:**
```bash
curl -X POST http://localhost:5000/api/logs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <your-api-key>" \
  -d '{"level":"ERROR","message":"DB connection failed","service":"auth-service"}'
```

**Query parameters for GET /api/logs:**
- `page`, `limit` — pagination
- `level` — ERROR | WARNING | INFO | DEBUG
- `service` — partial match
- `search` — searches message and service
- `start_date`, `end_date` — ISO 8601

### Alerts

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/alerts` | JWT | List all rules |
| POST | `/api/alerts` | JWT (editor+) | Create rule |
| PUT | `/api/alerts/:id` | JWT (editor+) | Update rule |
| DELETE | `/api/alerts/:id` | JWT (admin) | Delete rule |
| GET | `/api/alerts/history` | JWT | Trigger history |
| POST | `/api/alerts/history/:id/acknowledge` | JWT | Acknowledge |

### Cloud

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/cloud/stats` | JWT | Simulation stats |
| GET | `/api/cloud/resources` | JWT | AWS resource list |
| GET | `/api/cloud/metrics` | JWT | CloudWatch metrics |
| POST | `/api/cloud/simulate-deploy` | JWT | Deployment simulation |

---

## Log Schema

```json
{
  "level": "ERROR",
  "message": "Database connection failed",
  "service": "auth-service",
  "metadata": {
    "error_code": "DB_001",
    "retry_count": 3
  }
}
```

`level` must be one of: `ERROR`, `WARNING`, `INFO`, `DEBUG`. `message` max 10,000 characters.

---

## Alert Rules

Alerts fire when a pattern matches more than `threshold` logs within `time_window_seconds`. Patterns support full PostgreSQL regex syntax.

```json
{
  "name": "High Error Rate",
  "pattern": "ERROR",
  "time_window_seconds": 300,
  "threshold": 5,
  "severity": "high",
  "notification_channels": ["email", "slack"]
}
```

---

## Testing

```bash
node backend/node_modules/.bin/jest --runInBand --forceExit
```

15 tests covering: auth (login, wrong password, missing fields), log ingestion (all levels, API key auth, validation, message length), pagination, stats, and alert CRUD.

---

## Generate Test Traffic

```bash
# Send logs every 2 seconds indefinitely
node scripts/generate_logs.js

# Send exactly 100 logs then stop
node scripts/generate_logs.js 100

# Custom interval (500ms)
node scripts/generate_logs.js 50 500
```

---

## Docker

```bash
docker-compose up --build
```

Starts PostgreSQL, Redis, backend, and nginx-served frontend. Migrations and seed run automatically on first boot.

---

## AWS Deployment

```bash
cd infrastructure
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars: set alert_email

terraform init
terraform apply
# Outputs the API Gateway URL
```

To switch from simulation to live AWS, set in `backend/.env`:
```
CLOUD_SIMULATION=false
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
SNS_TOPIC_ARN=arn:aws:sns:...
```

**Estimated monthly cost (production):**

| Service | Cost |
|---------|------|
| ECS Fargate (2 tasks) | $18.50 |
| RDS Aurora Serverless | $29.00 |
| ElastiCache t3.micro | $12.00 |
| API Gateway | $3.50 |
| Lambda | $0.20 |
| CloudWatch + SNS | $0.55 |
| **Total** | **~$63.75/mo** |

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `5000` | Backend port |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_NAME` | `logmonitor` | Database name |
| `DB_USER` | `postgres` | DB user |
| `DB_PASSWORD` | `postgres` | DB password |
| `REDIS_HOST` | `localhost` | Redis host |
| `JWT_SECRET` | — | **Change in production** |
| `CLOUD_SIMULATION` | `true` | `false` to use real AWS |
| `SMTP_USER` | — | Gmail address for alerts |
| `SMTP_PASS` | — | Gmail app password |
| `SLACK_WEBHOOK_URL` | — | Slack incoming webhook |

---

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@logmonitor.com | admin123 |
| Viewer | viewer@logmonitor.com | viewer123 |

---

## Tech Stack

**Backend:** Node.js 18, Express 4, PostgreSQL 15, Redis 7, WebSocket (ws), JWT, bcrypt, nodemailer

**Frontend:** React 18, Recharts, React Router 6, Axios, date-fns, react-hot-toast

**Infrastructure:** Docker, Docker Compose, Terraform (AWS), nginx

**Testing:** Jest 29, Supertest
