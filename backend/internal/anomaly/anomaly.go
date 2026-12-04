// Package anomaly implements deviation detection and severity classification
// per DECISIONS.md D5/D18. Lives separately from internal/baseline per the
// coding rule "anomaly logic lives only in internal/anomaly and
// internal/baseline — no anomaly-detection math inline in handlers."
package anomaly

import (
	"database/sql"
	"fmt"
	"math"
	"time"

	"baselium/backend/internal/baseline"
)

// Thresholds are intentionally simple constants (not tunable via ML) so
// they stay explainable — see PROJECT_CONTEXT.md "No ML models."
const (
	deviationThresholdStddevs = baseline.DeviationThreshold
	sustainedDays             = 3
	escalationDays            = 5
	frequencyDropThreshold    = 0.5 // fallback when historical frequency baseline is unavailable
	missedCheckinTier1Hours   = 24  // Tier 1: gentle/medium reminder after 24h
	missedCheckinTier2Hours   = 48  // Tier 2: high priority caregiver alert after 48h
	missedCheckinTier3Hours   = 72  // Tier 3: urgent follow-up escalation after 72h
)

type Anomaly struct {
	AnomalyID          int
	UserID             int
	BaselineID         int
	CheckinID          *int
	AnomalyType        string // mood_deviation, activity_deviation, frequency_deviation, missed_checkin
	Severity           string // low, medium, high
	DeviationMetric    string
	DeviationMagnitude float64
	DurationDays       int
	TrendDirection     string
	EscalationTier     int
	Reason             string // human-readable explainable reason
}

// DetectForCheckin recomputes the baseline if missing and evaluates the new
// check-in against it. Returns any anomalies raised.
func DetectForCheckin(db *sql.DB, userID, checkinID int) ([]Anomaly, error) {
	bl, err := baseline.GetActive(db, userID)
	if err != nil {
		return nil, err
	}
	if bl == nil {
		bl, err = baseline.Compute(db, userID)
		if err != nil {
			return nil, err
		}
	}

	var mood, activity int
	if err := db.QueryRow(`SELECT mood, activity_level FROM check_ins WHERE checkin_id = $1`, checkinID).
		Scan(&mood, &activity); err != nil {
		return nil, err
	}

	var found []Anomaly

	if bl.IsColdStart {
		// D4/D18: cold-start uses a conservative 2.5-z threshold and does not
		// apply the normal three-consecutive-day rule.
		if a := checkColdStartDeviation(userID, bl.BaselineID, checkinID, "mood_deviation", "mood", float64(mood), bl.AvgMood, bl.StddevMood); a != nil {
			found = append(found, *a)
		}
		if a := checkColdStartDeviation(userID, bl.BaselineID, checkinID, "activity_deviation", "activity_level", float64(activity), bl.AvgActivity, bl.StddevActivity); a != nil {
			found = append(found, *a)
		}
	} else {
		if a := checkDeviation(userID, bl.BaselineID, checkinID, "mood_deviation", "mood",
			float64(mood), bl.AvgMood, bl.StddevMood, consecutiveDeviatingDays(db, userID, "mood", bl)); a != nil {
			found = append(found, *a)
		}
		if a := checkDeviation(userID, bl.BaselineID, checkinID, "activity_deviation", "activity_level",
			float64(activity), bl.AvgActivity, bl.StddevActivity, consecutiveDeviatingDays(db, userID, "activity", bl)); a != nil {
			found = append(found, *a)
		}
		if a := checkFrequencyDeviation(db, userID, bl, checkinID); a != nil {
			found = append(found, *a)
		}
	}

	for i := range found {
		if err := persist(db, &found[i]); err != nil {
			return found, err
		}
	}
	return found, nil
}

// checkFrequencyDeviation aligns frequency_deviation with D18's z-score model
// when historical frequency records exist, falling back to fixed threshold when
// insufficient historical weeks exist.
func checkFrequencyDeviation(db *sql.DB, userID int, bl *baseline.Baseline, checkinID int) *Anomaly {
	var priorMean float64
	var priorCount int
	_ = db.QueryRow(
		`SELECT COALESCE(AVG(checkin_frequency), 0), COUNT(*)
		 FROM behavioral_baselines
		 WHERE user_id = $1 AND is_active = FALSE AND is_cold_start = FALSE`,
		userID,
	).Scan(&priorMean, &priorCount)

	if priorCount >= 2 && priorMean > 0 {
		return scoreFrequencyZ(userID, bl.BaselineID, checkinID, bl.CheckinFrequency, priorMean, bl.StddevFrequency)
	}
	if bl.CheckinFrequency < frequencyDropThreshold {
		return &Anomaly{
			UserID: userID, BaselineID: bl.BaselineID, CheckinID: &checkinID,
			AnomalyType: "frequency_deviation", Severity: severityForFrequency(bl.CheckinFrequency),
			DeviationMetric: "checkin_frequency", DeviationMagnitude: round2(bl.CheckinFrequency),
			DurationDays: baseline.WindowDays, EscalationTier: 1,
			Reason: fmt.Sprintf("Check-in frequency dropped to %.0f%% of expected over the last %d days.", bl.CheckinFrequency*100, baseline.WindowDays),
		}
	}
	return nil
}

// scoreFrequencyZ scores a drop in check-in frequency using D18's z-score rule.
func scoreFrequencyZ(userID, baselineID, checkinID int, currentFreq, meanFreq, stddevFreq float64) *Anomaly {
	if currentFreq >= meanFreq {
		return nil
	}
	magnitude := (meanFreq - currentFreq) / math.Max(stddevFreq, baseline.FreqStddevFloor)
	if magnitude < deviationThresholdStddevs {
		return nil
	}
	severity := classifySeverity(magnitude, baseline.WindowDays)
	return &Anomaly{
		UserID: userID, BaselineID: baselineID, CheckinID: &checkinID,
		AnomalyType: "frequency_deviation", Severity: severity,
		DeviationMetric: "checkin_frequency", DeviationMagnitude: round2(magnitude),
		DurationDays: baseline.WindowDays, EscalationTier: 1,
		Reason: fmt.Sprintf("Check-in frequency deviated %.1f std devs below the elder's typical %.0f%% rate (now %.0f%%).",
			magnitude, meanFreq*100, currentFreq*100),
	}
}

func checkDeviation(userID, baselineID, checkinID int, anomalyType, metric string, value, mean, stddev float64, duration int) *Anomaly {
	magnitude := math.Abs(value-mean) / math.Max(stddev, baseline.StddevFloor)
	if magnitude < deviationThresholdStddevs || duration < sustainedDays {
		return nil
	}
	severity := classifySeverity(magnitude, duration)
	return &Anomaly{
		UserID: userID, BaselineID: baselineID, CheckinID: &checkinID,
		AnomalyType: anomalyType, Severity: severity,
		DeviationMetric: metric, DeviationMagnitude: round2(magnitude), DurationDays: duration, EscalationTier: 1,
		Reason: fmt.Sprintf("%s deviated %.1f std devs from the %d-day baseline (mean %.1f), sustained %d day(s).",
			metric, magnitude, baseline.WindowDays, mean, duration),
	}
}

func checkColdStartDeviation(userID, baselineID, checkinID int, anomalyType, metric string, value, mean, stddev float64) *Anomaly {
	magnitude := math.Abs(value-mean) / math.Max(stddev, baseline.StddevFloor)
	if magnitude < 2.5 {
		return nil
	}
	return &Anomaly{
		UserID: userID, BaselineID: baselineID, CheckinID: &checkinID,
		AnomalyType: anomalyType, Severity: classifySeverity(magnitude, 1),
		DeviationMetric: metric, DeviationMagnitude: round2(magnitude), DurationDays: 1, EscalationTier: 1,
		Reason: fmt.Sprintf("Cold-start precaution: %s deviated %.1f std devs from the current baseline (mean %.1f).", metric, magnitude, mean),
	}
}

// classifySeverity implements D18's magnitude bands and five-day escalation.
func classifySeverity(magnitude float64, durationDays int) string {
	severity := "low"
	if magnitude >= 3 {
		severity = "high"
	} else if magnitude >= 2 {
		severity = "medium"
	}
	if durationDays < escalationDays {
		return severity
	}
	if severity == "low" {
		return "medium"
	}
	if severity == "medium" {
		return "high"
	}
	return severity
}

func severityForFrequency(freq float64) string {
	switch {
	case freq < 0.25:
		return "high"
	case freq < frequencyDropThreshold:
		return "medium"
	default:
		return "low"
	}
}

// consecutiveDeviatingDays counts how many of the most recent days (up to
// the window) also deviated on this metric, giving the "duration" half of
// D5's magnitude+duration severity rule.
func consecutiveDeviatingDays(db *sql.DB, userID int, metric string, bl *baseline.Baseline) int {
	col := "mood"
	mean, stddev := bl.AvgMood, bl.StddevMood
	if metric == "activity" {
		col = "activity_level"
		mean, stddev = bl.AvgActivity, bl.StddevActivity
	}
	rows, err := db.Query(fmt.Sprintf(
		`SELECT %s, checkin_time FROM check_ins WHERE user_id = $1 ORDER BY checkin_time DESC LIMIT $2`, col),
		userID, baseline.WindowDays)
	if err != nil {
		return 1
	}
	defer rows.Close()

	streak := 0
	for rows.Next() {
		var v int
		var t time.Time
		if err := rows.Scan(&v, &t); err != nil {
			break
		}
		if math.Abs(float64(v)-mean)/math.Max(stddev, baseline.StddevFloor) >= deviationThresholdStddevs {
			streak++
		} else {
			break
		}
	}
	if streak == 0 {
		streak = 1
	}
	return streak
}

// missedCheckinTier classifies missed check-ins into progressive escalation tiers:
// Tier 1 (24-48h): medium alert; Tier 2 (48-72h): high alert; Tier 3 (>72h): urgent escalation.
func missedCheckinTier(hoursSinceLast float64) (tier int, severity string, durationDays int) {
	durationDays = int(hoursSinceLast / 24)
	if durationDays < 1 {
		durationDays = 1
	}
	switch {
	case hoursSinceLast > missedCheckinTier3Hours:
		return 3, "high", durationDays
	case hoursSinceLast > missedCheckinTier2Hours:
		return 2, "high", durationDays
	case hoursSinceLast > missedCheckinTier1Hours:
		return 1, "high", durationDays // D5: any missed check-in >24h is high severity
	default:
		return 1, "low", 1
	}
}

// RecordMissedCheckin flags a missed check-in with tier metadata.
func RecordMissedCheckin(db *sql.DB, userID int, hoursSinceLast float64) (*Anomaly, error) {
	bl, err := baseline.GetActive(db, userID)
	if err != nil {
		return nil, err
	}
	baselineID := 0
	if bl != nil {
		baselineID = bl.BaselineID
	}
	tier, severity, days := missedCheckinTier(hoursSinceLast)
	reason := fmt.Sprintf("No check-in for %.0f hours (escalation tier %d).", hoursSinceLast, tier)
	if tier == 3 {
		reason = fmt.Sprintf("No check-in for %.0f hours (urgent tier 3 follow-up recommended).", hoursSinceLast)
	}
	a := &Anomaly{
		UserID: userID, BaselineID: baselineID,
		AnomalyType: "missed_checkin", Severity: severity,
		DeviationMetric: "hours_since_last_checkin", DeviationMagnitude: round2(hoursSinceLast),
		DurationDays: days, EscalationTier: tier,
		Reason: reason,
	}
	if err := persist(db, a); err != nil {
		return nil, err
	}
	return a, nil
}

// EnsureMissedCheckin records or escalates one open missed-check-in anomaly per
// lapse. It only returns an anomaly when newly created or escalated to a higher tier.
func EnsureMissedCheckin(db *sql.DB, userID int, hoursSinceLast float64) (*Anomaly, error) {
	var existingID, existingTier int
	err := db.QueryRow(
		`SELECT anomaly_id, COALESCE(escalation_tier, 1)
		 FROM anomalies
		 WHERE user_id = $1 AND anomaly_type = 'missed_checkin' AND is_resolved = FALSE
		 ORDER BY detected_at DESC LIMIT 1`,
		userID,
	).Scan(&existingID, &existingTier)
	if err == nil {
		newTier, _, _ := missedCheckinTier(hoursSinceLast)
		if newTier <= existingTier {
			return nil, nil
		}
		return RecordMissedCheckin(db, userID, hoursSinceLast)
	}
	if err != sql.ErrNoRows {
		return nil, err
	}
	return RecordMissedCheckin(db, userID, hoursSinceLast)
}

func persist(db *sql.DB, a *Anomaly) error {
	if a.EscalationTier == 0 {
		a.EscalationTier = 1
	}
	// One open anomaly represents one ongoing condition. Updating it preserves
	// its history while preventing repeated worker/check-in executions from
	// creating alert storms.
	var existingID int
	var previousMagnitude float64
	err := db.QueryRow(`SELECT anomaly_id, COALESCE(deviation_magnitude, 0) FROM anomalies WHERE user_id = $1 AND anomaly_type = $2 AND is_resolved = FALSE ORDER BY detected_at DESC LIMIT 1`, a.UserID, a.AnomalyType).Scan(&existingID, &previousMagnitude)
	if err == nil {
		a.TrendDirection = trendDirection(previousMagnitude, a.DeviationMagnitude)
		_, err = db.Exec(
			`UPDATE anomalies
			 SET baseline_id=$2, checkin_id=$3,
			     severity=CASE WHEN $4='high' OR (severity='low' AND $4='medium') THEN $4 ELSE severity END,
			     deviation_metric=$5, deviation_magnitude=$6,
			     duration_days=GREATEST(duration_days, $7), trend_direction=$8,
			     escalation_tier=GREATEST(COALESCE(escalation_tier, 1), $9),
			     detected_at=now()
			 WHERE anomaly_id=$1`,
			existingID, nullableBaselineID(a.BaselineID), a.CheckinID, a.Severity,
			a.DeviationMetric, a.DeviationMagnitude, a.DurationDays, a.TrendDirection, a.EscalationTier,
		)
		a.AnomalyID = existingID
		return err
	}
	if err != sql.ErrNoRows {
		return err
	}

	var baselineID interface{}
	if a.BaselineID != 0 {
		baselineID = a.BaselineID
	}
	a.TrendDirection = "stable"
	err = db.QueryRow(
		`INSERT INTO anomalies (user_id, baseline_id, checkin_id, anomaly_type, severity, deviation_metric, deviation_magnitude, duration_days, trend_direction, escalation_tier)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING anomaly_id`,
		a.UserID, baselineID, a.CheckinID, a.AnomalyType, a.Severity, a.DeviationMetric, a.DeviationMagnitude, a.DurationDays, a.TrendDirection, a.EscalationTier,
	).Scan(&a.AnomalyID)
	return err
}

func nullableBaselineID(id int) interface{} {
	if id == 0 {
		return nil
	}
	return id
}

func round2(f float64) float64 { return math.Round(f*100) / 100 }

func trendDirection(previous, current float64) string {
	const tolerance = 0.1
	if current > previous+tolerance {
		return "worsening"
	}
	if current < previous-tolerance {
		return "improving"
	}
	return "stable"
}
