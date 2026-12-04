package checkin

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"time"

	"baselium/backend/internal/access"
	"baselium/backend/internal/anomaly"
	"baselium/backend/internal/auth"
	"baselium/backend/internal/notification"
)

type Handler struct {
	DB *sql.DB
}

func NewHandler(db *sql.DB) *Handler { return &Handler{DB: db} }

type submitRequest struct {
	Mood                  int    `json:"mood"`
	ActivityLevel         int    `json:"activity_level"`
	Notes                 string `json:"notes,omitempty"`
	ContextNote           string `json:"context_note,omitempty"`
	ClientTimestamp       string `json:"client_timestamp,omitempty"`
	TimezoneOffsetMinutes *int   `json:"timezone_offset_minutes,omitempty"`
}

// resolveEffectiveTimestamp applies D20 sync rules:
// - clamps device timestamps more than 24 hours ahead of server time
// - derives the elder's local calendar date for one-check-in-per-day and 11:59 PM locking
func resolveEffectiveTimestamp(clientTS string, now time.Time, tzOffsetMinutes *int) (effective time.Time, checkinDate string, todayDate string, wasClamped bool) {
	loc := now.Location()
	if tzOffsetMinutes != nil {
		offset := *tzOffsetMinutes
		if offset >= -840 && offset <= 840 {
			// JS getTimezoneOffset() is minutes behind UTC (e.g. UTC+8 -> -480).
			loc = time.FixedZone("client", -offset*60)
		}
	}

	effective = now
	if clientTS != "" {
		if parsed, err := time.Parse(time.RFC3339Nano, clientTS); err == nil {
			effective = parsed
		} else if parsed, err := time.Parse(time.RFC3339, clientTS); err == nil {
			effective = parsed
		}
	}

	if effective.Sub(now) > 24*time.Hour {
		effective = now
		wasClamped = true
	}

	checkinDate = effective.In(loc).Format("2006-01-02")
	todayDate = now.In(loc).Format("2006-01-02")
	return effective, checkinDate, todayDate, wasClamped
}

// Submit records or updates today's check-in for the authenticated elder using
// D20 sync rules (one check-in per day, last-write-wins, 24h clock clamp,
// and 11:59 PM lock for past days), then runs anomaly detection.
func (h *Handler) Submit(w http.ResponseWriter, r *http.Request) {
	claims := auth.FromContext(r.Context())
	if claims.Role != "elder" {
		http.Error(w, `{"error":"only elders submit check-ins"}`, http.StatusForbidden)
		return
	}
	var req submitRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}
	if req.Mood < 1 || req.Mood > 5 || req.ActivityLevel < 1 || req.ActivityLevel > 5 {
		http.Error(w, `{"error":"mood and activity_level must be 1-5"}`, http.StatusBadRequest)
		return
	}

	now := time.Now()
	effectiveTime, checkinDate, todayDate, wasClamped := resolveEffectiveTimestamp(req.ClientTimestamp, now, req.TimezoneOffsetMinutes)

	tx, err := h.DB.Begin()
	if err != nil {
		http.Error(w, `{"error":"could not save check-in"}`, http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	var existingID int
	var existingTime time.Time
	err = tx.QueryRow(
		`SELECT checkin_id, checkin_time FROM check_ins WHERE user_id = $1 AND checkin_date = $2::date FOR UPDATE`,
		claims.ProfileID, checkinDate,
	).Scan(&existingID, &existingTime)

	var checkinID int
	updatedExisting := false

	switch {
	case err == sql.ErrNoRows:
		err = tx.QueryRow(
			`INSERT INTO check_ins (user_id, checkin_time, checkin_date, mood, activity_level, notes, context_note, synced_at, sync_status)
			 VALUES ($1, $2, $3::date, $4, $5, $6, $7, now(), 'synced') RETURNING checkin_id`,
			claims.ProfileID, effectiveTime, checkinDate, req.Mood, req.ActivityLevel, req.Notes, req.ContextNote,
		).Scan(&checkinID)
		if err != nil {
			log.Printf("checkin insert failed user=%d: %v", claims.ProfileID, err)
			http.Error(w, `{"error":"could not save check-in"}`, http.StatusInternalServerError)
			return
		}
	case err != nil:
		log.Printf("checkin lookup failed user=%d: %v", claims.ProfileID, err)
		http.Error(w, `{"error":"could not save check-in"}`, http.StatusInternalServerError)
		return
	default:
		// D20: past calendar days are locked after 11:59 PM local time.
		if checkinDate < todayDate {
			http.Error(w, `{"error":"check-in for that day is locked after 11:59 PM"}`, http.StatusConflict)
			return
		}
		// Last-write-wins: ignore older offline writes when a newer same-day check-in is already synced.
		if req.ClientTimestamp != "" && effectiveTime.Before(existingTime) {
			if err := tx.Commit(); err != nil {
				http.Error(w, `{"error":"could not save check-in"}`, http.StatusInternalServerError)
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{
				"checkin_id":       existingID,
				"checkin_time":     existingTime,
				"checkin_date":     checkinDate,
				"stale_ignored":    true,
				"anomalies_raised": []interface{}{},
			})
			return
		}
		updatedExisting = true
		checkinID = existingID
		if _, err := tx.Exec(
			`UPDATE check_ins
			 SET mood = $1, activity_level = $2, notes = $3, context_note = $4,
			     checkin_time = $5, synced_at = now(), sync_status = 'synced', updated_at = now()
			 WHERE checkin_id = $6`,
			req.Mood, req.ActivityLevel, req.Notes, req.ContextNote, effectiveTime, checkinID,
		); err != nil {
			log.Printf("checkin update failed user=%d id=%d: %v", claims.ProfileID, checkinID, err)
			http.Error(w, `{"error":"could not update today's check-in"}`, http.StatusInternalServerError)
			return
		}
	}

	actionName := "submit_checkin"
	if updatedExisting {
		actionName = "update_checkin"
	}
	if _, err := tx.Exec(
		`INSERT INTO audit_logs (account_id, action, target_type, target_id) VALUES ($1, $2, 'checkin', $3)`,
		claims.AccountID, actionName, checkinID,
	); err != nil {
		log.Printf("checkin audit log failed: %v", err)
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, `{"error":"could not save check-in"}`, http.StatusInternalServerError)
		return
	}

	// Run detection against whatever baseline currently exists.
	detected, err := anomaly.DetectForCheckin(h.DB, claims.ProfileID, checkinID)
	if err != nil {
		log.Printf("anomaly detection failed checkin=%d user=%d: %v", checkinID, claims.ProfileID, err)
		writeJSON(w, http.StatusCreated, map[string]interface{}{
			"checkin_id":       checkinID,
			"checkin_time":     effectiveTime,
			"checkin_date":     checkinDate,
			"updated":          updatedExisting,
			"clock_clamped":    wasClamped,
			"anomalies_raised": []interface{}{},
		})
		return
	}

	for _, a := range detected {
		if err := notification.DispatchForAnomaly(h.DB, a.AnomalyID, claims.ProfileID, a.Severity, a.AnomalyType, a.Reason); err != nil {
			log.Printf("notification dispatch failed anomaly=%d user=%d: %v", a.AnomalyID, claims.ProfileID, err)
		}
	}

	writeJSON(w, http.StatusCreated, map[string]interface{}{
		"checkin_id":       checkinID,
		"checkin_time":     effectiveTime,
		"checkin_date":     checkinDate,
		"updated":          updatedExisting,
		"clock_clamped":    wasClamped,
		"anomalies_raised": detected,
	})
}

// History returns the elder's own check-ins (elder) or, for a caregiver, a
// given elder's check-ins (D6: never exposed to family viewers).
func (h *Handler) History(w http.ResponseWriter, r *http.Request) {
	claims := auth.FromContext(r.Context())
	userID := claims.ProfileID
	if claims.Role == "caregiver" {
		q := r.URL.Query().Get("user_id")
		if q == "" {
			http.Error(w, `{"error":"user_id query param required for caregiver"}`, http.StatusBadRequest)
			return
		}
		id, err := strconv.Atoi(q)
		if err != nil {
			http.Error(w, `{"error":"invalid user_id"}`, http.StatusBadRequest)
			return
		}
		userID = id
		allowed, err := access.CaregiverHasElder(h.DB, claims.ProfileID, userID)
		if err != nil {
			http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
			return
		}
		if !allowed {
			http.Error(w, `{"error":"elder is not assigned to you"}`, http.StatusForbidden)
			return
		}
		h.DB.Exec(`INSERT INTO audit_logs (account_id, action, target_type, target_id) VALUES ($1, 'view_checkin', 'user', $2)`,
			claims.AccountID, userID)
	} else if claims.Role != "elder" {
		http.Error(w, `{"error":"family viewers cannot view check-in history"}`, http.StatusForbidden) // D6
		return
	}

	rows, err := h.DB.Query(
		`SELECT checkin_id, checkin_time, mood, activity_level, notes, context_note, is_missed
		 FROM check_ins WHERE user_id = $1 ORDER BY checkin_time DESC LIMIT 60`, userID)
	if err != nil {
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type row struct {
		CheckinID     int       `json:"checkin_id"`
		CheckinTime   time.Time `json:"checkin_time"`
		Mood          int       `json:"mood"`
		ActivityLevel int       `json:"activity_level"`
		Notes         *string   `json:"notes"`
		ContextNote   *string   `json:"context_note"`
		IsMissed      bool      `json:"is_missed"`
	}
	out := []row{}
	for rows.Next() {
		var rr row
		if err := rows.Scan(&rr.CheckinID, &rr.CheckinTime, &rr.Mood, &rr.ActivityLevel, &rr.Notes, &rr.ContextNote, &rr.IsMissed); err != nil {
			continue
		}
		out = append(out, rr)
	}
	writeJSON(w, http.StatusOK, out)
}

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}
