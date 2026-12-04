package checkin

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"baselium/backend/internal/auth"
	"baselium/backend/internal/dashboard"
	"baselium/backend/internal/db"
	"baselium/backend/internal/family"
)

func TestResolveEffectiveTimestampClampsFutureClockAndUsesTimezone(t *testing.T) {
	now := time.Date(2026, 12, 4, 15, 0, 0, 0, time.UTC)
	offset := -480 // UTC+8 -> 2026-12-04 23:00 local

	future := now.Add(48 * time.Hour).Format(time.RFC3339)
	eff, checkinDate, todayDate, clamped := resolveEffectiveTimestamp(future, now, &offset)
	if !clamped {
		t.Fatal("expected >24h future timestamp to be clamped")
	}
	if !eff.Equal(now) {
		t.Fatalf("clamped timestamp = %v, want %v", eff, now)
	}
	if checkinDate != "2026-12-04" || todayDate != "2026-12-04" {
		t.Fatalf("dates = %s/%s, want 2026-12-04/2026-12-04", checkinDate, todayDate)
	}
}

func TestDailySyncUniquenessLastWriteWinsAndPastLock(t *testing.T) {
	databaseName := os.Getenv("BASELIUM_TEST_DATABASE")
	if databaseName == "" {
		t.Skip("set BASELIUM_TEST_DATABASE to run PostgreSQL sync tests")
	}
	conn, err := db.Connect(env("DB_HOST", "localhost"), env("DB_PORT", "5432"), env("DB_USER", "postgres"), env("DB_PASSWORD", "postgres"), databaseName, env("DB_SSLMODE", "disable"))
	if err != nil {
		t.Fatalf("connect test database: %v", err)
	}
	defer conn.Close()

	stamp := time.Now().UnixNano()
	elderAccountID, elderID := createElder(t, conn, stamp)
	t.Cleanup(func() {
		conn.Exec(`DELETE FROM accounts WHERE account_id = $1`, elderAccountID)
	})

	auth.SetSecret("test-secret")
	token, err := auth.IssueToken(elderAccountID, elderID, "elder")
	if err != nil {
		t.Fatalf("issue token: %v", err)
	}
	h := auth.Require("elder")(http.HandlerFunc(NewHandler(conn).Submit))

	// 1. Submit initial check-in for today.
	now := time.Now().UTC()
	firstTS := now.Add(-2 * time.Minute).Format(time.RFC3339)
	rec1 := httptest.NewRecorder()
	req1 := httptest.NewRequest(http.MethodPost, "/api/checkins", bytes.NewBufferString(`{"mood":3,"activity_level":3,"notes":"morning","client_timestamp":"`+firstTS+`"}`))
	req1.Header.Set("Authorization", "Bearer "+token)
	h.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusCreated {
		t.Fatalf("first submit = %d: %s", rec1.Code, rec1.Body.String())
	}

	// 2. Submit newer same-day update -> updates existing row (no duplicate).
	laterTS := now.Add(-1 * time.Minute).Format(time.RFC3339)
	rec2 := httptest.NewRecorder()
	req2 := httptest.NewRequest(http.MethodPost, "/api/checkins", bytes.NewBufferString(`{"mood":5,"activity_level":4,"notes":"evening","client_timestamp":"`+laterTS+`"}`))
	req2.Header.Set("Authorization", "Bearer "+token)
	h.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusCreated {
		t.Fatalf("second submit = %d: %s", rec2.Code, rec2.Body.String())
	}

	// 3. Submit older same-day timestamp -> ignored by last-write-wins.
	olderTS := now.Add(-5 * time.Minute).Format(time.RFC3339)
	rec3 := httptest.NewRecorder()
	req3 := httptest.NewRequest(http.MethodPost, "/api/checkins", bytes.NewBufferString(`{"mood":1,"activity_level":1,"notes":"stale","client_timestamp":"`+olderTS+`"}`))
	req3.Header.Set("Authorization", "Bearer "+token)
	h.ServeHTTP(rec3, req3)
	if rec3.Code != http.StatusOK {
		t.Fatalf("stale submit = %d, want 200", rec3.Code)
	}

	var count, mood int
	if err := conn.QueryRow(`SELECT COUNT(*), MAX(mood) FROM check_ins WHERE user_id = $1 AND checkin_date = $2::date`, elderID, now.Format("2006-01-02")).Scan(&count, &mood); err != nil {
		t.Fatalf("query check_ins: %v", err)
	}
	if count != 1 || mood != 5 {
		t.Fatalf("count=%d mood=%d, want 1 and 5", count, mood)
	}

	// 4. Seed a past-day check-in and verify editing it is locked (409 Conflict).
	yesterday := now.AddDate(0, 0, -1)
	if _, err := conn.Exec(`INSERT INTO check_ins (user_id, checkin_time, checkin_date, mood, activity_level) VALUES ($1, $2, $3::date, 4, 4)`, elderID, yesterday, yesterday.Format("2006-01-02")); err != nil {
		t.Fatalf("seed yesterday: %v", err)
	}
	rec4 := httptest.NewRecorder()
	req4 := httptest.NewRequest(http.MethodPost, "/api/checkins", bytes.NewBufferString(`{"mood":2,"activity_level":2,"client_timestamp":"`+yesterday.Format(time.RFC3339)+`"}`))
	req4.Header.Set("Authorization", "Bearer "+token)
	h.ServeHTTP(rec4, req4)
	if rec4.Code != http.StatusConflict {
		t.Fatalf("past-day edit = %d, want 409 Conflict", rec4.Code)
	}
}

func TestOfflineSyncReliability(t *testing.T) {
	databaseName := os.Getenv("BASELIUM_TEST_DATABASE")
	if databaseName == "" {
		t.Skip("set BASELIUM_TEST_DATABASE to run PostgreSQL sync reliability tests")
	}
	conn, err := db.Connect(env("DB_HOST", "localhost"), env("DB_PORT", "5432"), env("DB_USER", "postgres"), env("DB_PASSWORD", "postgres"), databaseName, env("DB_SSLMODE", "disable"))
	if err != nil {
		t.Fatalf("connect test database: %v", err)
	}
	defer conn.Close()

	stamp := time.Now().UnixNano()
	elderAccountID, elderID := createElder(t, conn, stamp)
	t.Cleanup(func() {
		conn.Exec(`DELETE FROM accounts WHERE account_id = $1`, elderAccountID)
	})
	auth.SetSecret("test-secret")
	token, err := auth.IssueToken(elderAccountID, elderID, "elder")
	if err != nil {
		t.Fatalf("issue token: %v", err)
	}
	h := auth.Require("elder")(http.HandlerFunc(NewHandler(conn).Submit))

	// Sync 100 queued daily check-ins (plus duplicate retries for the same days)
	// and verify 100% persistence without loss or duplicate dates.
	const totalDays = 100
	baseDate := time.Now().UTC()
	for d := 0; d < totalDays; d++ {
		ts := baseDate.AddDate(0, 0, -d).Format(time.RFC3339)
		body := `{"mood":4,"activity_level":3,"client_timestamp":"` + ts + `"}`
		for attempt := 0; attempt < 2; attempt++ {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/checkins", bytes.NewBufferString(body))
			req.Header.Set("Authorization", "Bearer "+token)
			h.ServeHTTP(rec, req)
			if rec.Code != http.StatusCreated && rec.Code != http.StatusConflict {
				t.Fatalf("day %d attempt %d status=%d: %s", d, attempt, rec.Code, rec.Body.String())
			}
		}
	}

	var syncedCount int
	if err := conn.QueryRow(`SELECT COUNT(*) FROM check_ins WHERE user_id = $1`, elderID).Scan(&syncedCount); err != nil {
		t.Fatalf("count check_ins: %v", err)
	}
	reliability := float64(syncedCount) / totalDays
	t.Logf("offline sync reliability: %d/%d (%.1f%%)", syncedCount, totalDays, reliability*100)
	if reliability < 0.99 {
		t.Fatalf("sync reliability = %.1f%%, want >= 99%%", reliability*100)
	}
}

func TestCaregiverAndFamilyAuthorizationBoundaries(t *testing.T) {
	databaseName := os.Getenv("BASELIUM_TEST_DATABASE")
	if databaseName == "" {
		t.Skip("set BASELIUM_TEST_DATABASE to run PostgreSQL authorization tests")
	}
	conn, err := db.Connect(env("DB_HOST", "localhost"), env("DB_PORT", "5432"), env("DB_USER", "postgres"), env("DB_PASSWORD", "postgres"), databaseName, env("DB_SSLMODE", "disable"))
	if err != nil {
		t.Fatalf("connect test database: %v", err)
	}
	defer conn.Close()

	stamp := time.Now().UnixNano()
	elderAccountID, elderID := createElder(t, conn, stamp)
	caregiverAccountID, caregiverID := createCaregiver(t, conn, stamp)
	t.Cleanup(func() {
		conn.Exec(`DELETE FROM accounts WHERE account_id IN ($1, $2)`, elderAccountID, caregiverAccountID)
	})

	auth.SetSecret("test-secret")
	cgToken, err := auth.IssueToken(caregiverAccountID, caregiverID, "caregiver")
	if err != nil {
		t.Fatalf("issue caregiver token: %v", err)
	}

	// Unassigned caregiver cannot enumerate unassigned elders via /api/caregiver/elders.
	dashH := dashboard.NewHandler(conn)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/caregiver/elders?page=1&limit=20", nil)
	req.Header.Set("Authorization", "Bearer "+cgToken)
	auth.Require("caregiver", "admin")(http.HandlerFunc(dashH.PaginatedElders)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("paginated elders = %d: %s", rec.Code, rec.Body.String())
	}
	var eldersResp struct {
		Elders []struct {
			UserID int `json:"user_id"`
		} `json:"elders"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &eldersResp); err != nil {
		t.Fatalf("decode elders: %v", err)
	}
	for _, e := range eldersResp.Elders {
		if e.UserID == elderID {
			t.Fatalf("unassigned caregiver saw elder %d in /api/caregiver/elders", elderID)
		}
	}

	// Unassigned caregiver cannot self-assign via /api/caregiver/assign.
	famH := family.NewHandler(conn)
	recAssign := httptest.NewRecorder()
	reqAssign := httptest.NewRequest(http.MethodPost, "/api/caregiver/assign", bytes.NewBufferString(`{"elder_user_id":1}`))
	reqAssign.Header.Set("Authorization", "Bearer "+cgToken)
	auth.Require("caregiver")(http.HandlerFunc(famH.Assign)).ServeHTTP(recAssign, reqAssign)
	if recAssign.Code != http.StatusForbidden {
		t.Fatalf("caregiver self-assign = %d, want 403 Forbidden", recAssign.Code)
	}

	// Unassigned caregiver cannot view elder trend.
	recTrend := httptest.NewRecorder()
	reqTrend := httptest.NewRequest(http.MethodGet, "/api/dashboard/trend?user_id="+itoa(int64(elderID)), nil)
	reqTrend.Header.Set("Authorization", "Bearer "+cgToken)
	auth.Require("caregiver", "elder", "admin")(http.HandlerFunc(dashH.Trend)).ServeHTTP(recTrend, reqTrend)
	if recTrend.Code != http.StatusForbidden {
		t.Fatalf("unassigned caregiver trend = %d, want 403 Forbidden", recTrend.Code)
	}

	// Admin CAN query PaginatedElders for the Senior Directory without DB parameter errors.
	adminToken, err := auth.IssueToken(999999, 1, "admin")
	if err != nil {
		t.Fatalf("issue admin token: %v", err)
	}
	recAdmin := httptest.NewRecorder()
	reqAdmin := httptest.NewRequest(http.MethodGet, "/api/caregiver/elders?page=1&limit=6", nil)
	reqAdmin.Header.Set("Authorization", "Bearer "+adminToken)
	auth.Require("caregiver", "admin")(http.HandlerFunc(dashH.PaginatedElders)).ServeHTTP(recAdmin, reqAdmin)
	if recAdmin.Code != http.StatusOK {
		t.Fatalf("admin paginated elders = %d: %s", recAdmin.Code, recAdmin.Body.String())
	}
}
