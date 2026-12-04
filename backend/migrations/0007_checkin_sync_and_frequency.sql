-- Phase 7: D20 daily check-in uniqueness & sync metadata, D18 frequency stddev, and escalation tier.
ALTER TABLE check_ins
  ADD COLUMN IF NOT EXISTS checkin_date DATE,
  ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sync_status VARCHAR(20) NOT NULL DEFAULT 'synced',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Backfill checkin_date and synced_at for existing rows.
UPDATE check_ins
SET checkin_date = (checkin_time AT TIME ZONE 'UTC')::date,
    synced_at = COALESCE(synced_at, created_at)
WHERE checkin_date IS NULL;

-- Deduplicate any pre-existing same-day check-ins before creating the unique index.
-- Repoint any anomaly references to the latest check-in for that day first.
WITH ranked AS (
  SELECT checkin_id,
         user_id,
         checkin_date,
         FIRST_VALUE(checkin_id) OVER (
           PARTITION BY user_id, checkin_date
           ORDER BY checkin_time DESC, checkin_id DESC
         ) AS keep_id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id, checkin_date
           ORDER BY checkin_time DESC, checkin_id DESC
         ) AS rn
  FROM check_ins
)
UPDATE anomalies a
SET checkin_id = r.keep_id
FROM ranked r
WHERE a.checkin_id = r.checkin_id
  AND r.rn > 1;

WITH ranked AS (
  SELECT checkin_id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id, checkin_date
           ORDER BY checkin_time DESC, checkin_id DESC
         ) AS rn
  FROM check_ins
)
DELETE FROM check_ins
WHERE checkin_id IN (SELECT checkin_id FROM ranked WHERE rn > 1);

ALTER TABLE check_ins
  ALTER COLUMN checkin_date SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_checkins_user_date
  ON check_ins (user_id, checkin_date);

-- D18: store historical frequency standard deviation alongside checkin_frequency.
ALTER TABLE behavioral_baselines
  ADD COLUMN IF NOT EXISTS stddev_frequency DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Track missed check-in escalation tiers (1 = reminder/caregiver low-med, 2 = caregiver high, 3 = urgent escalation).
ALTER TABLE anomalies
  ADD COLUMN IF NOT EXISTS escalation_tier INTEGER NOT NULL DEFAULT 1;
