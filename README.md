# Baselium+

A hardware-free behavioral monitoring system for the elderly that builds a **per-elder 7-day rolling statistical baseline** from daily self-reported check-ins and sends **explainable real-time alerts** to caregivers when behavior deviates.

## Key Features

- **Offline-First Daily Check-Ins:** Responsive web check-in for mood (1–5), activity level (1–5), and optional context notes with local queuing, one-check-in-per-day enforcement, last-write-wins sync, and 11:59 PM edit locking.
- **Rolling Statistical Baselines:** Computes per-elder rolling mean, standard deviation, and check-in frequency over a 7-day window (with a conservative cold-start threshold for new users), without relying on wearables or black-box ML models.
- **Explainable Anomaly Detection:** Classifies deviations (`mood_deviation`, `activity_deviation`, `frequency_deviation`, `missed_checkin`) into `low`, `medium`, and `high` severities with human-readable metric, magnitude, and duration context.
- **Real-Time Caregiver Dashboard:** WebSocket-powered live notifications, severity-sorted triage view, trend charts, health notes linked to alerts, and downloadable Excel reports.
- **Role-Based Access & Audit Logging:** Supports **Elder**, **Caregiver**, **Family Viewer** (read-only status, high-severity alerts only), and **Admin** roles with JWT access tokens, rotating refresh tokens, and audit logs.

## Tech Stack

- **Backend:** Go (`net/http`), PostgreSQL (`lib/pq`), JWT (`golang-jwt/jwt/v5`), WebSockets (`coder/websocket`)
- **Frontend:** React, TypeScript, Vite, Recharts, Lucide Icons
- **Testing:** Go `testing` (including synthetic D19 evaluation & Postgres integration tests), Vitest, React Testing Library

## Repository Structure

```text
├── backend/
│   ├── cmd/api/            # HTTP & WebSocket API server
│   ├── cmd/worker/         # Baseline computation & anomaly detection worker
│   ├── internal/           # auth, checkin, baseline, anomaly, notification, dashboard, family, healthnote, admin, db
│   ├── migrations/         # PostgreSQL migrations (0001–0007)
│   └── scripts/            # Admin seeder, synthetic data generator, availability probe
├── frontend/               # React + TypeScript web app (Elder, Caregiver, Family, Admin views)
└── documentation/          # Architecture, ERD, decisions, testing & evaluation docs
```

## Quick Start

### 1. Database & Environment
Create a PostgreSQL database (default: `baselium`) and apply the SQL files in `backend/migrations/` in order (`0001_init.sql` through `0007_checkin_sync_and_frequency.sql`).

Copy the environment template and configure your database credentials and JWT secret:

```powershell
cp backend/.env.example backend/.env
```

### 2. Backend (API & Worker)
From `backend/`:

```powershell
# Start the API server (default port 8080)
go run ./cmd/api

# Run the baseline/anomaly worker (or pass --once for a single pass)
go run ./cmd/worker
```

Optional seed scripts from `backend/`:

```powershell
go run ./scripts/seed_admin
go run ./scripts/seed_synthetic_data --user-id 1 --scenario normal
```

### 3. Frontend
From `frontend/`:

```powershell
npm install
npm run dev
```

## Testing

From `backend/`:

```powershell
go test ./... -v
```

From `frontend/`:

```powershell
npm test
npm run typecheck
npm run build
```

## Documentation

More detailed project documentation lives in [`documentation/`](./documentation/):
- [`documentation/README.md`](./documentation/README.md) — system overview & Mermaid ERD
- [`documentation/PROJECT_CONTEXT.md`](./documentation/PROJECT_CONTEXT.md) — goals, architecture, rules, and statistical constraints
- [`documentation/TESTING.md`](./documentation/TESTING.md) — evaluation protocol and integration test guide
- [`documentation/APPLICATION_STATUS.md`](./documentation/APPLICATION_STATUS.md) — current implementation status
