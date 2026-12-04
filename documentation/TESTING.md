# Testing Baselium+

## Automated backend checks

From `backend`:

```powershell
go test ./... -v
```

This covers baseline arithmetic, D18 severity boundaries, z-score `frequency_deviation`, 3-tier missed-checkin escalation, single-use WebSocket tickets, D20 clock-clamping/timezone date logic, the deterministic quality gate, and **`TestD19EvaluationProtocol`** (30 synthetic 30-day histories + 1.5–<3.5 SD sensitivity analysis).

## Evaluation protocol (proposal objective 3 — D19)

Implemented in `backend/internal/anomaly/evaluation_test.go`, `backend/internal/checkin/sync_test.go`, and `backend/scripts/check_availability.ps1`:

1. **Dataset & Accuracy (`TestD19EvaluationProtocol`):** 30 synthetic 30-day histories with a 7-day baseline period and a seeded >= 3.5 SD shift for 5 consecutive days. Latest run: **100.0% recall** (target >= 90%), **0.0% false-positive rate** (target < 10%). Milder 1.5–<3.5 SD sensitivity run: **100.0% recall**, **0.0% false-positive rate**.
2. **Offline sync reliability (`TestOfflineSyncReliability`):** 100 queued daily check-ins with duplicate retries synced against PostgreSQL -> **100/100 (100.0%)** without loss or duplicate dates (target >= 99%).
3. **Alert delivery SLA:** `notification_delivery_attempts` logs delivery timestamps and failures for 5-minute dispatch review.
4. **Availability probe (`backend/scripts/check_availability.ps1`):** polls `/api/health` and `/api/ready` at fixed intervals and exits non-zero if uptime < 99.9%. (Run against a deployed host over 7 continuous days for final operational evidence.)

## Frontend tests (Vitest + React Testing Library)

From `frontend`:

```powershell
npm test            # run once (vitest run)
npm run typecheck   # TypeScript check
npm run build       # production bundle
```

Test files in `frontend/src/__tests__/`:

- `humanize.test.ts` — plain-language word conversions for mood, activity, severity, trends, and weekly check-in frequency.
- `api.test.ts` — API client URL/query building, auth headers, JSON POST body, 204 handling, and error mapping.
- `ElderCheckin.test.tsx` — senior mood/activity selection, check-in submission with `client_timestamp`, offline queuing, and history toggle.
- `FamilyStatus.test.tsx` — read-only restricted family summary view.
- `CaregiverDashboard.test.tsx` — elder detail alert acknowledgement, Excel export, admin-assigned policy notice, and family grant/revoke flows.
- `CaregiverLiveUpdates.test.tsx` — WebSocket ticket-authenticated live notification reloads.

## End-to-end PostgreSQL integration tests

Use a disposable PostgreSQL database with migrations `0001`–`0007` applied:

```powershell
$env:BASELIUM_TEST_DATABASE = "baselium_test"
go test ./... -v
```

This runs:
- `TestCheckinToAlertToAcknowledgement` (baseline + 3-day D18 deviation -> anomaly -> notification -> acknowledgement)
- `TestDailySyncUniquenessLastWriteWinsAndPastLock` (one check-in/day, last-write-wins, stale rejection, 409 lock after 11:59 PM)
- `TestOfflineSyncReliability` (100% sync without loss or duplication)
- `TestCaregiverAndFamilyAuthorizationBoundaries` (unassigned caregiver blocked from elder directory enumeration, self-assign, and protected trend endpoints)

## Synthetic demo data

```powershell
go run ./scripts/seed_synthetic_data --user-id 1 --scenario normal
go run ./scripts/seed_synthetic_data --user-id 1 --scenario mood-drop
go run ./cmd/worker/main.go --once
```
