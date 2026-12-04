# TODO.md

> Planned work by phase. Checked = implemented in the current working state (last updated after the caregiver
> **Access management** tab shipped).

## Phase 1 — Requirements & System Design ✅ (mostly done via proposal)

- [x] Objectives, functional/non-functional requirements
- [x] Functional Diagram, DFD, Context Diagram, Architectural Diagram, ERD
- [x] Finalize ERD into actual Postgres migration files

## Phase 2 — Core Module Development

- [x] Set up Go project skeleton (`cmd/api`, `internal/*`)
- [x] Set up Postgres + run initial migration from ERD
- [x] `sqlc` config (consciously closed — DB access uses `db` helper + parameterized SQL; see D8)
- [x] Auth: signup/login, JWT issuing, role middleware
- [x] Check-in submission endpoint (mood, activity, context note)
- [x] Caregiver dashboard shell (React) — role-routed with triage, elder detail (trend chart + alert history), notifications tab

## Phase 3 — Behavioral Intelligence Development

- [x] `internal/baseline`: rolling mean/stddev computation over 7-day window
- [x] `internal/baseline`: compute `checkin_frequency` (fraction of expected check-ins submitted over the window)
- [x] Cold-start handling (<7 days history → conservative thresholds)
- [x] `internal/anomaly`: deviation detection logic
- [x] `internal/anomaly`: `frequency_deviation` detection (sustained drop in checkin_frequency vs. baseline)
- [x] Severity classification (magnitude in stddevs + duration in days)
- [x] Scheduled worker to recompute baselines daily

## Phase 4 — Notification Development

- [x] WebSocket live alerts (`internal/notification/websocket.go`) — hub keyed by `caregiver_id`,
      JWT-authenticated on connect, pushed inline from `internal/anomaly` and the missed-check-in
      worker (see D13; FCM intentionally not adopted for now)
- [x] Retry logic for undelivered notifications
- [x] Multi-caregiver acknowledgment logic (ack-once, log who/when)
- [x] Family viewer: high-severity-only notify
- [x] Caregiver **Access** tab — assign elders to self, grant family access, revoke access, list granted family
      (backend `GET /api/family/members` + `POST /api/caregiver/assign`; UI in `CaregiverDashboard.jsx`)

## Phase 5 — Integration & Testing

- [x] Synthetic check-in data generator (`scripts/seed_synthetic_data.go`)
- [x] Inject known anomalies at controlled rate/magnitude
- [x] Measure recall (target ≥90%) and false-positive rate (target <10%)
- [x] Tune deviation thresholds against test results
- [x] End-to-end test: check-in → baseline update → anomaly → alert → ack
- [x] Protect elder records with caregiver/family assignment checks; prevent unauthorized alert acknowledgements
- [x] Detect and dispatch missed-check-in alerts from the scheduled worker (one open alert per lapse)
- [x] Suppress duplicate notifications for an existing anomaly

## Phase 6 — Evaluation & Refinement

- [x] Review against functional/non-functional requirements — see `EVALUATION.md`.
- [x] Refine thresholds based on deterministic synthetic test data — 100% recall for 20 injected
      extreme deviations and 0% false positives for 100 normal samples (earlier threshold set — re-run after D18 alignment;
      see "Paper alignment"); real-user validation remains a limitation.
- [x] Polish dashboard — trend charts, triage view, and caregiver-authorized Excel activity reports.
- [x] Audit log review for Data Privacy Act compliance — access, check-in, alert, health-note, report,
      and admin-view actions are logged; deployment security requirements are documented in `EVALUATION.md`.
- [x] Prep for final defense — evidence and demonstration checklist are in `EVALUATION.md`.

## Paper alignment (docs ↔ proposal)

Docs now follow the proposal (D18–D20). Open work to make the code and evidence match:

- [x] Align mood/activity detection with D18: σ_min = 0.5, exclusion of |z| ≥ 1.5 days from the baseline,
      3-consecutive-day flag rule, 2.5 cold-start threshold, severity bands, and +1 level at 5+ days.
- [x] Align `frequency_deviation` with D18's z-score model (`behavioral_baselines.stddev_frequency` + `scoreFrequencyZ`, with fixed-threshold fallback for short histories).
- [x] Extend the synthetic evaluation to the D19 dataset (`TestD19EvaluationProtocol`: 30 histories × 30 days, ≥3.5 SD shift for 5+ days) and report recall (100%), false-positive rate (0%), plus 1.5–<3.5 SD sensitivity analysis.
- [x] Offline-sync reliability test (`TestOfflineSyncReliability`: 100/100 = 100% without loss or duplication).
- [ ] Availability test: automated health checks (`backend/scripts/check_availability.ps1` implemented) run continuously for ≥7 days on deployed host (target 99.9%).
- [x] Sync protocol: added `check_ins.checkin_date` + unique `(user_id, checkin_date)`, `synced_at`; last-write-wins with server receipt tiebreaker; >24h future clock clamp; lock past-day edits after 11:59 PM local.
- [x] Add `health_notes.anomaly_id` (note linked to an alert, per proposal ERD).
- [x] Decide assignment authority: Admin-only (`POST /api/admin/assign`); caregiver self-assignment (`POST /api/caregiver/assign`) disabled (`403 Forbidden`).
- [x] Smartwatch conceptual prototype (high-fidelity non-functional preview modal in `ElderCheckinPage.tsx`).
- [x] Adjust escalation plan wording: progressive server-side escalation tiers documented alongside device-local reminder deferral (D17/D20).

## Bugs

- [x] Elder check-in heading no longer renders an empty name.

## Backlog / Nice-to-have

- [x] Downloadable Excel (.xlsx) activity reports — caregiver-authorized server-side export with
      check-in history, alert log, and summary sheet (see D14 — PDF/CSV not adopted)
- [x] Health notes UI: caregiver note composer and chronological note history in elder detail
- [x] Health notes API: caregivers can create and list notes for assigned elders (`GET`/`POST /api/health-notes`)
- [x] Audit log viewer for admins (read-only recent actions, search, refresh, and access audit trail)
- [x] Admin Elder View: seven-day check-in statistics, open-alert counts, and active caregiver partnerships

### Behavioral intelligence / alerting enhancements
- [x] Trend-aware severity: track whether a deviation is worsening, stable, or
      improving across consecutive days, not just a single-day flag
- [x] Caregiver feedback loop: let a caregiver mark an alert as false positive/reviewed
      (annotation only — display and triage use, does not feed back into baseline or
      threshold computation; see D16, resolved to preserve D2's explainable-only stance)
- [x] Missed check-in escalation tiers: progressive 24h (Tier 1), 48h (Tier 2), and >72h (Tier 3) escalation tracked on `anomalies.escalation_tier`; external emergency-contact SMS/call remains deferred pending consent & provider (D17).
- [x] Surface elder-submitted `notes`/`context_note` alongside the related anomaly alert,
      so caregivers see the elder's own explanation, not just a severity score
- [x] Baseline reset action for caregivers — lets them manually invalidate a stale
      baseline (e.g. after a hospital stay) instead of waiting for false anomalies to age out

### Elder-facing UX
- [x] Elder-side input alternatives: emoji-scale and voice note options alongside
      the numeric 1-5 mood/activity input

### Recommended next focus (UI/UX first)

The core backend flow is complete enough for the current scope. Prioritize a polished,
accessible experience before adding broad new backend modules:

- [x] Simplify elder check-ins with vector SVG icon scales, large touch targets, plain language,
      optional voice input, and clear submit confirmation.
- [x] Make alert cards immediately actionable: severity, what changed, onset date,
      elder context note, and acknowledge/review controls in one place.
- [x] Add helpful dashboard empty, loading, and failure states, including clear
      check-in and acknowledgement feedback.
- [x] Improve accessibility and mobile use: high contrast, larger text, visible focus
      states, keyboard navigation, and responsive layouts.
- [x] Implement missed-check-in escalation tiers (Tier 1/2/3 in `internal/anomaly` + `cmd/worker`); external emergency contact dispatch remains deferred per D17.

### Caregiver-facing UX
- [ ] Caregiver alert digest: batch low-severity alerts into a daily summary
      instead of real-time push for everything
- [ ] Scheduled report emailing: auto-generate and email a weekly PDF report
      to caregivers instead of manual download

### Frontend follow-up (priority order)
- [x] Make Family Viewer access invitation-only: remove or restrict public family signup so
      a caregiver grant is the sole supported access path, preserving the D6 privacy boundary.
- [x] Add offline-ready elder check-ins: queue a completed check-in locally when offline,
      show its pending state clearly, and synchronize it automatically after reconnecting.
      (Web client only; the proposal's full sync protocol is tracked under "Paper alignment".)
- [x] Expand frontend tests for elder check-in submission and errors, Family Viewer's restricted
      view, caregiver triage/acknowledgement/report download, and WebSocket-driven updates.
- [x] Replace `frontend/README.md`'s default Vite content with frontend setup, environment
      variables, role routes, test commands, and API configuration; reconcile the main docs'
      React Native and offline-ready statements with the delivered responsive web app.
- [x] Code-split role dashboards with lazy-loaded routes to reduce the production JavaScript
      bundle (currently above Vite's 500 kB warning threshold).

### Security / reliability (RA 10173 + 5-minute alert SLA)
- [x] JWT refresh/rotation instead of a flat ~24h expiry with no refresh token
- [x] Login rate limiting / attempt throttling
- [x] Audit log the viewing of audit logs by admins (see D15)
- [x] Log failed notification delivery attempts to a table (not just silent retry),
      so the 5-minute alert SLA can be demonstrated with real data during the defense

## End-to-end audit remediation (2026-10-21)

> Audit outcome: suitable as a local demonstration/prototype, but **not yet deployable
> with real user data**. Complete the P0 items before any external pilot or production
> deployment. See `EVALUATION.md` for the proposal-evaluation evidence still required.

### P0 — privacy, authorization, and data integrity blockers

- [x] Remove unrestricted caregiver discovery of elder records. `GET /api/caregiver/elders` now returns only elders actively assigned to that caregiver.
- [x] Replace caregiver self-assignment (`POST /api/caregiver/assign`) with admin-controlled assignment (`POST /api/admin/assign`); caregiver self-assign returns `403 Forbidden`.
- [x] Enforce one check-in per elder per local calendar day at database level (`checkin_date` + unique `(user_id, checkin_date)`), last-write-wins, 24h clock clamp, and 11:59 PM past-day lock.
- [x] Restrict CORS to configured `CORS_ALLOWED_ORIGINS` (wildcard `*` removed).
- [x] Require `DB_SSLMODE != disable` and strong `JWT_SECRET` when `ENVIRONMENT=production` (reverse-proxy HTTPS/WSS still required on deployed host).
- [x] Validate WebSocket origins (`OriginPatterns`) and stop passing bearer JWTs in the WebSocket query string (replaced with single-use `POST /api/notifications/ws-ticket` `?ticket=...`).
- [ ] Move reRelationship to Seniorfresh-token storage out of browser `localStorage` into Secure, HttpOnly, SameSite cookies (CSP and security headers are now enabled on the API; cookie migration requires same-site HTTPS reverse-proxy routing).
- [x] Improve anomaly persistence and notification reliability: non-fatal dispatch errors are logged server-side and durable notifications retry automatically via `RetryPending`.

### P1 — reliability and security hardening before pilot

- [ ] Replace the custom iterated SHA-256 password hashing with Argon2id or bcrypt when deploying with external `golang.org/x/crypto` network access.
- [x] Add API operational hardening: 1 MiB max request-body size, HTTP read/write/idle timeouts, graceful shutdown, panic recovery, and `/api/health` + `/api/ready` checks.
- [ ] Deploy the baseline/missed-check-in worker as a supervised scheduled service in production (supports `--interval` flag for frequent runs).
- [ ] Run notification retry processing as a standalone supervised service and add production metrics/alerting for queue age and API availability.
- [x] Do not return internal detector/database error text to clients in check-in responses; errors are logged server-side.
- [x] Verify data-access endpoints enforce explicit role and relationship checks (`TestCaregiverAndFamilyAuthorizationBoundaries`).

### P1 — test and evidence gaps

- [x] Fix the failing frontend test in `CaregiverDashboard.test.tsx` (ambiguous "mood deviation" query); all 27 frontend tests pass.
- [x] Run the PostgreSQL-backed check-in → anomaly → notification → acknowledgement E2E test (`BASELIUM_TEST_DATABASE=baselium_test`).
- [x] Add automated authorization tests (`TestCaregiverAndFamilyAuthorizationBoundaries`) proving unassigned caregivers cannot enumerate or access protected records.
- [x] Add integration tests for WS tickets (`TestWSTicketSingleUse`), same-day sync/locking (`TestDailySyncUniquenessLastWriteWinsAndPastLock`), and offline sync reliability (`TestOfflineSyncReliability`).
- [x] Run the D19 evaluation (`TestD19EvaluationProtocol`: 30 synthetic 30-day histories, 100% recall, 0% FP, plus 1.5–<3.5 SD sensitivity analysis).
- [x] Resolve the `frequency_deviation` mismatch (`stddev_frequency` + D18 z-score scoring).

### P2 — usability, accessibility, and launch readiness

- [x] Overhaul desktop & responsive UI/UX for elder, caregiver, family, and admin flows with warm palette and plain-language word labels instead of confusing numbers/IDs (`humanize.ts`).
- [ ] Conduct a real-user accessibility & device walkthrough with representative seniors and caregivers.
- [ ] Document production runbooks (deployment, backup/restore, secret rotation, incident response, retention, and monitoring ownership) before live pilot.
