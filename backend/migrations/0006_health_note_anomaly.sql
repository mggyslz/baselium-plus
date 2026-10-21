-- A caregiver note may document follow-up on one specific alert.
ALTER TABLE health_notes
  ADD COLUMN IF NOT EXISTS anomaly_id INTEGER REFERENCES anomalies(anomaly_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_health_notes_anomaly ON health_notes (anomaly_id);
