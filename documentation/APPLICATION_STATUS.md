# APPLICATION_STATUS.md

> What is implemented and running in Baselium+ right now (as of the current working state).
> This file tracks the *live* state of the codebase — update it whenever features ship or change.

## Overview

Baselium+ is a full-stack behavioral monitoring system for the elderly. It runs locally as:

| Component | Stack | Run command | Default URL |
|---|---|---|---|
| Backend API | Go (stdlib net/http) | `go run cmd/api/main.go` (or `.\baselium-api.exe`) | `http://localhost:8080` |
| Baseline worker | Go | `go run cmd/worker/main.go` | — (daily scheduler; `--once` for manual/cron use) |
| Frontend | React + Vite | `npm run dev` | `http://localhost:5173` |
| Database | PostgreSQL 16 | Windows service `postgresql-x64-16` | `localhost:5432` / db `baselium` |

Four roles exist: **Elder**, **Caregiver**, **Family Viewer**, and **Admin**, each with its own routed page.

---

## What's implemented

### Testing (Backend & Frontend) ✅
- **Backend**: `go test ./...` (with `BASELIUM_TEST_DATABASE` set for PostgreSQL integration tests) covers baseline math, D18 severity/frequency scoring, D19 30-history synthetic evaluation + sensitivity analysis, end-to-end check-in → alert → acknowledgement, daily sync uniqueness/locking/100% offline-sync reliability, single-use WebSocket ticket auth, and caregiver/family authorization boundaries.
- **Frontend**: **Vitest** + React Testing Library (`humanize.test.ts`, `api.test.ts`, `ElderCheckin.test.tsx`, `FamilyStatus.test.tsx`, `CaregiverDashboard.test.tsx`, `CaregiverLiveUpdates.test.tsx`). See [`TESTING.md`](./TESTING.md).

### Authentication & Accounts ✅
- Signup / login. Family accounts are invitation-only (created via a caregiver grant); the admin account is seeded with `scripts/seed_admin`.
- JWT-based auth (HMAC-SHA256, role embedded in claims): 15-minute access tokens plus opaque refresh tokens (stored hashed, rotated and revoked on refresh).
- Login throttling: five failed attempts in 15 minutes per email or source address.
- Role-guarded middleware (`auth.Require(...)`) on protected endpoints, plus CORS origin allowlisting, security headers, body size limits, request timeouts, panic recovery, graceful shutdown, and `/api/health` + `/api/ready`.
- Password hashing with salted SHA-256 + 100k iterations (`backend/internal/auth/password.go`).
- Role-specific profile rows: `users` (elder), `caregivers`, `family_access`, `admins`.
- Audit logging on signup / login / check-in / health-note / alert acknowledgement / admin views (`audit_logs`).

### Elder Check-in ✅
- Friendly desktop & mobile responsive check-in UI (`frontend/src/features/elder/pages/ElderCheckinPage.tsx`) using plain-language labels (`Very Low`–`Great`, `Resting`–`Very Active`), large circular icon chips, voice note input, and a live summary card.
- Enforces **D20 daily sync rules**: one check-in per elder per calendar day (`checkin_date`), last-write-wins updates until 11:59 PM local time, past-day edit locking (`409 Conflict`), >24h future device clock clamping, and offline local queuing with automatic sync on reconnect.
- Includes a high-fidelity non-functional **Smartwatch Companion (Concept)** preview dialog.

### Caregiver Dashboard ✅
- **Triage & Senior Roster** (`frontend/src/features/caregiver/pages/CaregiverDashboardPage.tsx`): assigned seniors sorted worst-first by open severity (high > medium > low), restricted strictly to elders actively assigned to that caregiver (`GET /api/caregiver/elders` and `POST /api/caregiver/assign` enforce admin-only assignment).
- Per-elder **detail** view: forest-green plain-language wellness summary card, trend chart with word-formatted mood/activity axes, alert history with plain-language explanations, alert acknowledgement/review controls, health notes linked to alerts (`anomaly_id`), baseline reset, and Excel `.xlsx` report export.
- **Notifications** tab: live alerts delivered via origin-checked WebSocket authenticated with a short-lived single-use ticket (`POST /api/notifications/ws-ticket`), keeping JWTs out of URLs.
- **Family & Access** tab: grant and revoke invitation-only family viewer access (`POST /api/family/grant`, `POST /api/family/revoke`, `GET /api/family/members`).

### Family Viewer ✅
- Read-only status card (`frontend/src/features/family/pages/FamilyStatusPage.tsx`): elder's name, friendly last check-in time, and plain-language alert status.
- Follows design rule **D6**: family sees no detailed check-in history and only high-severity alerts.

### Admin ✅
- System overview: account counts, open alerts, assignment totals, account activation/deactivation and password reset.
- Admin-controlled caregiver–elder assignment (`POST /api/admin/assign`), resolving real `caregiver_id`s.
- Read-only activity/audit-log viewer (viewing is itself logged, D15) and elder statistics (weekly check-in rhythm, plain-language typical mood/activity, open alerts, active caregiver partnerships).

### Behavioral Intelligence ✅
- `internal/baseline` computes 7-day rolling mean, stddev, `checkin_frequency`, and historical `stddev_frequency` with cold-start handling (<7 days).
- `internal/anomaly` implements D18 detection (`σ_min = 0.5`, exclusion of `|z| ≥ 1.5`, 3-day rule, 2.5 cold-start threshold, severity bands, 5-day escalation, and z-score `frequency_deviation` scoring) plus progressive 3-tier `missed_checkin` escalation (24h / 48h / 72h).
- `cmd/worker/main.go` recomputes baselines and checks missed check-ins on a configurable schedule (`--once` or `--interval`).

### Database Schema ✅
15 tables defined in `schema.dbml` and applied via `backend/migrations/0001`–`0007`:
`accounts`, `admins`, `users`, `caregivers`, `family_access`, `user_caregiver`,
`check_ins`, `behavioral_baselines`, `anomalies`, `notifications`,
`notification_delivery_attempts`, `refresh_tokens`, `login_failures`,
`health_notes`, `audit_logs`.

---

## Remaining external / deployment items
- **Native React Native mobile app** (from proposal): intentionally deferred in favor of the responsive web check-in screen (D9, D20).
- **Real-world 7-day availability run & clinical/user validation**: `backend/scripts/check_availability.ps1` automates `/api/health` + `/api/ready` checks, while continuous 7-day hosting monitoring, production TLS, external secret management, and real-user validation remain deployment/study steps (`EVALUATION.md`).
- **Production hardening options**: `golang.org/x/crypto` Argon2id/bcrypt password hashing (currently stdlib 100k-round salted SHA-256 due to offline module constraint) and moving refresh tokens from `localStorage` to `HttpOnly` cookies on HTTPS origins.

## Test credentials
See [`TEST_CREDENTIALS.md`](./TEST_CREDENTIALS.md) for the accounts created for manual testing.

## Related docs
- [`README.md`](./README.md) — architecture, ERD, roles.
- [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) — goals, constraints.
- [`DECISIONS.md`](./DECISIONS.md) — why choices were made.
- [`TODO.md`](./TODO.md) — planned work by phase.
