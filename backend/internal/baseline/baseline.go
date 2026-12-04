// Package baseline implements the rolling-window statistical baseline
// described in DECISIONS.md D2/D3/D4/D12/D18. No ML — plain arithmetic, on
// purpose, for explainability (PROJECT_CONTEXT.md "Coding Rules").
package baseline

import (
	"database/sql"
	"math"
	"time"
)

const (
	WindowDays         = 7
	StddevFloor        = 0.5
	FreqStddevFloor    = 0.15
	DeviationThreshold = 1.5
)

type Baseline struct {
	BaselineID       int
	UserID           int
	AvgMood          float64
	AvgActivity      float64
	StddevMood       float64
	StddevActivity   float64
	CheckinFrequency float64 // D12: fraction of expected check-ins actually submitted
	StddevFrequency  float64 // D18: historical stddev of weekly check-in frequency
	SampleSize       int
	PeriodDays       int
	IsColdStart      bool // D4
	ComputedAt       time.Time
}

type checkinSample struct {
	Mood, Activity float64
	Day            time.Time
}

// Compute recomputes the elder's baseline from the last WindowDays of
// check-ins and persists it as the new active baseline (D11: only one active
// baseline per elder — old ones are deactivated, not deleted, for audit).
func Compute(db *sql.DB, userID int) (*Baseline, error) {
	now := time.Now()
	since := now.AddDate(0, 0, -WindowDays)

	var resetAt *time.Time
	if err := db.QueryRow(`SELECT baseline_reset_at FROM users WHERE user_id = $1`, userID).Scan(&resetAt); err != nil {
		return nil, err
	}
	rows, err := db.Query(
		`SELECT mood, activity_level, checkin_time FROM check_ins
		 WHERE user_id = $1 AND checkin_time >= $2 AND ($3::timestamptz IS NULL OR checkin_time >= $3) AND is_missed = FALSE
		 ORDER BY checkin_time`, userID, since, resetAt)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var samples []checkinSample
	for rows.Next() {
		var mood, activity int
		var t time.Time
		if err := rows.Scan(&mood, &activity, &t); err != nil {
			continue
		}
		samples = append(samples, checkinSample{Mood: float64(mood), Activity: float64(activity), Day: t})
	}

	// D4: cold-start — fewer than 7 days of *history* (not 7 samples; a
	// brand-new elder with 3 days of check-ins is still cold-start even if
	// they never missed a day).
	var firstCheckinTime time.Time
	err = db.QueryRow(`SELECT MIN(checkin_time) FROM check_ins WHERE user_id = $1 AND ($2::timestamptz IS NULL OR checkin_time >= $2)`, userID, resetAt).Scan(&firstCheckinTime)
	isColdStart := err != nil || firstCheckinTime.IsZero() || time.Since(firstCheckinTime) < WindowDays*24*time.Hour

	b := &Baseline{
		UserID:      userID,
		PeriodDays:  WindowDays,
		SampleSize:  len(samples),
		IsColdStart: isColdStart,
		ComputedAt:  now,
	}

	if len(samples) > 0 {
		b.AvgMood, b.StddevMood = filteredMeanStddev(pluck(samples, func(s checkinSample) float64 { return s.Mood }))
		b.AvgActivity, b.StddevActivity = filteredMeanStddev(pluck(samples, func(s checkinSample) float64 { return s.Activity }))
	}

	// D12: checkin_frequency = fraction of expected check-ins actually
	// submitted over period_days (one expected check-in per day).
	b.CheckinFrequency = math.Min(1, float64(len(samples))/float64(WindowDays))

	// D18: compute historical frequency standard deviation across up to 4 prior
	// 7-day windows so frequency_deviation can be scored using z-scores.
	b.StddevFrequency = computeHistoricalFreqStddev(db, userID, now, resetAt, b.CheckinFrequency)

	tx, err := db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	// D11: deactivate any current active baseline, then insert the new one.
	if _, err := tx.Exec(`UPDATE behavioral_baselines SET is_active = FALSE WHERE user_id = $1 AND is_active = TRUE`, userID); err != nil {
		return nil, err
	}
	err = tx.QueryRow(
		`INSERT INTO behavioral_baselines
		 (user_id, avg_mood_score, avg_activity_level, stddev_mood, stddev_activity,
		  checkin_frequency, stddev_frequency, sample_size, period_days, is_cold_start, is_active)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE) RETURNING baseline_id`,
		userID, b.AvgMood, b.AvgActivity, b.StddevMood, b.StddevActivity,
		b.CheckinFrequency, b.StddevFrequency, b.SampleSize, b.PeriodDays, b.IsColdStart,
	).Scan(&b.BaselineID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return b, nil
}

func computeHistoricalFreqStddev(db *sql.DB, userID int, now time.Time, resetAt *time.Time, currentFreq float64) float64 {
	freqs := make([]float64, 0, 4)
	for week := 1; week <= 4; week++ {
		end := now.AddDate(0, 0, -week*WindowDays)
		start := end.AddDate(0, 0, -WindowDays)
		if resetAt != nil && end.Before(*resetAt) {
			break
		}
		var count int
		err := db.QueryRow(
			`SELECT COUNT(*) FROM check_ins
			 WHERE user_id = $1 AND checkin_time >= $2 AND checkin_time < $3
			   AND ($4::timestamptz IS NULL OR checkin_time >= $4) AND is_missed = FALSE`,
			userID, start, end, resetAt,
		).Scan(&count)
		if err != nil || count == 0 {
			continue
		}
		freqs = append(freqs, math.Min(1, float64(count)/float64(WindowDays)))
	}
	if len(freqs) == 0 {
		return 0
	}
	freqs = append(freqs, currentFreq)
	_, sd := filteredMeanStddev(freqs)
	return sd
}

// GetActive returns the elder's current active baseline, if any.
func GetActive(db *sql.DB, userID int) (*Baseline, error) {
	b := &Baseline{}
	err := db.QueryRow(
		`SELECT baseline_id, user_id, avg_mood_score, avg_activity_level, stddev_mood, stddev_activity,
		        checkin_frequency, COALESCE(stddev_frequency, 0), sample_size, period_days, is_cold_start, computed_at
		 FROM behavioral_baselines WHERE user_id = $1 AND is_active = TRUE`, userID,
	).Scan(&b.BaselineID, &b.UserID, &b.AvgMood, &b.AvgActivity, &b.StddevMood, &b.StddevActivity,
		&b.CheckinFrequency, &b.StddevFrequency, &b.SampleSize, &b.PeriodDays, &b.IsColdStart, &b.ComputedAt)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	return b, err
}

func meanStddev(values []float64) (mean, stddev float64) {
	n := float64(len(values))
	if n == 0 {
		return 0, 0
	}
	sum := 0.0
	for _, v := range values {
		sum += v
	}
	mean = sum / n
	if n < 2 {
		return mean, 0
	}
	var sq float64
	for _, v := range values {
		sq += (v - mean) * (v - mean)
	}
	stddev = math.Sqrt(sq / (n - 1)) // sample stddev
	return mean, stddev
}

// filteredMeanStddev removes samples that are already anomalous before the
// next baseline is saved, so an outlier cannot pull itself into the baseline.
func filteredMeanStddev(values []float64) (mean, stddev float64) {
	mean, stddev = meanStddev(values)
	if len(values) < 3 {
		return mean, stddev
	}
	scale := math.Max(stddev, StddevFloor)
	filtered := make([]float64, 0, len(values))
	for _, value := range values {
		if math.Abs(value-mean)/scale < DeviationThreshold {
			filtered = append(filtered, value)
		}
	}
	if len(filtered) < 2 || len(filtered) == len(values) {
		return mean, stddev
	}
	return meanStddev(filtered)
}

func pluck(samples []checkinSample, f func(checkinSample) float64) []float64 {
	out := make([]float64, len(samples))
	for i, s := range samples {
		out[i] = f(s)
	}
	return out
}
