# Baselium+

A behavioral monitoring system for the elderly that builds a **per-elder statistical baseline** from daily self-reported check-ins, and alerts caregivers in real time when behavior deviates from that baseline — with an explainable reason attached, not just a generic notification.

## What it does
- Elders check in daily via a mobile app (mood, activity, optional note).
- The system learns a rolling 7-day statistical baseline per elder.
- Deviations from that baseline are detected, classified by severity, and pushed to caregivers as in-app alerts.
- Caregivers get a dashboard with trends, alert history, downloadable reports, and (if managing multiple elders) a severity-sorted triage view.
- Family members can be granted read-only access, and are notified only on high-severity anomalies.

## Who it's for
| Role | Access |
|---|---|
| **Elder** | Submits daily check-ins, receives reminders |
| **Caregiver** | Full dashboard, alerts, reports, manages elder/family access |
| **Family Viewer** | Read-only status view, high-severity alerts only |
| **Admin** | Account management, caregiver–elder assignment, system overview, audit-log viewer |

## Tech stack
- **Elder client (current):** responsive React web check-in screen (React Native deferred)
- **Web:** React
- **Backend:** Go (stdlib `net/http`; `sqlc` not adopted — see D8)
- **Database:** PostgreSQL
- **Notifications:** WebSockets for active dashboards (FCM deferred, D13)
- **Auth:** JWT access tokens + rotating refresh tokens, role-based (elder / caregiver / family / admin)

## Repo layout (backend)
```
internal/
├── auth/          # JWT, role middleware
├── checkin/       # daily check-in capture
├── baseline/      # rolling mean/stddev/frequency computation
├── anomaly/       # deviation detection + severity classification
├── notification/  # WebSocket, retry logic (FCM deferred)
├── dashboard/     # trends, triage view, reports
├── family/        # read-only access grant/revoke
├── healthnote/    # caregiver health notes linked to elders/alerts
└── db/            # PostgreSQL connection helper
```

## Entity-Relationship Diagram

> Editable Mermaid ERD — matches the DBML schema this project is built from. Edit this block directly (add/remove fields or tables) and it re-renders anywhere Mermaid is supported (GitHub, most Markdown editors, VS Code with a Mermaid extension).

```mermaid
erDiagram
    ACCOUNTS ||--o| ADMINS : "has profile"
    ACCOUNTS ||--o| USERS : "has profile"
    ACCOUNTS ||--o| CAREGIVERS : "has profile"
    ACCOUNTS ||--o| FAMILY_ACCESS : "has profile"
    USERS ||--o{ FAMILY_ACCESS : "grants access to"
    CAREGIVERS ||--o{ FAMILY_ACCESS : "granted by"
    USERS ||--o{ USER_CAREGIVER : "assigned"
    CAREGIVERS ||--o{ USER_CAREGIVER : "assigned"
    USERS ||--o{ CHECK_INS : "submits"
    USERS ||--o{ BEHAVIORAL_BASELINES : "has"
    USERS ||--o{ ANOMALIES : "flagged for"
    BEHAVIORAL_BASELINES ||--o{ ANOMALIES : "compared against"
    CHECK_INS ||--o| ANOMALIES : "may trigger"
    ANOMALIES ||--o{ NOTIFICATIONS : "generates"
    CAREGIVERS ||--o{ NOTIFICATIONS : "receives"
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERY_ATTEMPTS : "logs"
    USERS ||--o{ HEALTH_NOTES : "documented in"
    CAREGIVERS ||--o{ HEALTH_NOTES : "authors"
    ACCOUNTS ||--o{ AUDIT_LOGS : "performs"
    ACCOUNTS ||--o{ REFRESH_TOKENS : "holds"

    ACCOUNTS {
        int account_id PK
        varchar email UK
        varchar password_hash
        varchar role "admin, caregiver, elder, family"
        boolean is_active
        timestamp created_at
        timestamp last_login
    }

    ADMINS {
        int admin_id PK
        int account_id FK
        varchar full_name
        timestamp created_at
    }

    USERS {
        int user_id PK
        int account_id FK
        varchar full_name
        date date_of_birth
        varchar gender
        text address
        varchar contact_number
        timestamp created_at
    }

    CAREGIVERS {
        int caregiver_id PK
        int account_id FK
        varchar full_name
        varchar contact_number
        varchar relationship
        timestamp created_at
    }

    FAMILY_ACCESS {
        int family_id PK
        int account_id FK
        int user_id FK "elder being viewed"
        varchar full_name
        varchar relationship
        int granted_by FK "caregiver"
        boolean is_active
        timestamp created_at
    }

    USER_CAREGIVER {
        int id PK
        int user_id FK
        int caregiver_id FK
        timestamp assigned_at
        boolean is_active
    }

    CHECK_INS {
        int checkin_id PK
        int user_id FK
        timestamp checkin_time
        date checkin_date "unique per user_id + date"
        int mood "1-5"
        int activity_level "1-5"
        text notes
        text context_note
        boolean is_missed
        varchar sync_status
        timestamp synced_at
        timestamp created_at
        timestamp updated_at
    }

    BEHAVIORAL_BASELINES {
        int baseline_id PK
        int user_id FK
        float avg_mood_score
        float avg_activity_level
        float stddev_mood
        float stddev_activity
        float checkin_frequency "fraction of expected checkins submitted"
        float stddev_frequency "historical weekly frequency stddev"
        int sample_size
        int period_days
        boolean is_cold_start
        boolean is_active
        timestamp computed_at
    }

    ANOMALIES {
        int anomaly_id PK
        int user_id FK
        int baseline_id FK
        int checkin_id FK "nullable, missed checkin"
        varchar anomaly_type "mood_deviation, activity_deviation, frequency_deviation, missed_checkin"
        varchar severity "low, medium, high"
        varchar deviation_metric
        float deviation_magnitude "in stddevs"
        int duration_days
        varchar trend_direction "worsening, stable, improving"
        varchar review_status "reviewed, false_positive"
        int escalation_tier "1-3"
        timestamp detected_at
        boolean is_resolved
    }

    NOTIFICATIONS {
        int notification_id PK
        int anomaly_id FK
        int caregiver_id FK
        text message
        timestamp sent_at
        int delivery_attempts
        timestamp delivered_at
        timestamp next_delivery_at
        boolean is_read
        timestamp acknowledged_at
    }

    NOTIFICATION_DELIVERY_ATTEMPTS {
        int delivery_attempt_id PK
        int notification_id FK
        timestamp attempted_at
        boolean delivered
        text error_detail
    }

    REFRESH_TOKENS {
        int refresh_token_id PK
        int account_id FK
        varchar token_hash UK "SHA-256 of opaque token"
        timestamp expires_at
        timestamp revoked_at
        int replaced_by FK
        timestamp created_at
    }

    LOGIN_FAILURES {
        int failure_id PK
        varchar email
        varchar remote_addr
        timestamp attempted_at
    }

    HEALTH_NOTES {
        int note_id PK
        int user_id FK
        int caregiver_id FK
        int anomaly_id FK "optional linked alert"
        text note_text
        timestamp created_at
    }

    AUDIT_LOGS {
        int log_id PK
        int account_id FK
        varchar action "view_checkin, export_report, acknowledge_alert"
        varchar target_type
        int target_id
        timestamp created_at
    }
```

**Schema vs. proposal ERD (Fig. 6):** the proposal's ERD has 12 tables. This schema has 15 — it adds `refresh_tokens`, `login_failures` and `notification_delivery_attempts` (security and delivery-evidence tables) plus delivery columns on `notifications` and sync/refinement columns (`check_ins.checkin_date`, `check_ins.synced_at`, `health_notes.anomaly_id`, `behavioral_baselines.stddev_frequency`). See D20 and `TODO.md`.

The raw source of truth for this schema (DBML format, used to generate the actual Postgres migrations) lives in `schema.dbml` — edit that file if you're going to run migrations, and update this Mermaid block to match so the docs don't drift.

Health notes support an optional `anomaly_id`, allowing a caregiver to connect a follow-up note to the specific alert it documents.

## Docs
- [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) — goals, architecture, coding rules, constraints, implementation status
- [`TODO.md`](./TODO.md) — current tasks by phase
- [`DECISIONS.md`](./DECISIONS.md) — why key architectural decisions were made (D18–D20: detection rules, evaluation protocol, undelivered proposal items)
- [`APPLICATION_STATUS.md`](./APPLICATION_STATUS.md) — what is implemented right now
- [`TESTING.md`](./TESTING.md) / [`EVALUATION.md`](./EVALUATION.md) — test commands, evaluation protocol, limitations
