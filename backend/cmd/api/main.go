package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"baselium/backend/internal/admin"
	"baselium/backend/internal/auth"
	"baselium/backend/internal/checkin"
	"baselium/backend/internal/config"
	"baselium/backend/internal/dashboard"
	"baselium/backend/internal/db"
	"baselium/backend/internal/family"
	"baselium/backend/internal/healthnote"
	"baselium/backend/internal/notification"
)

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func requiredEnv(key string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	log.Fatalf("%s must be set (copy .env.example to .env for local development)", key)
	return "" // unreachable; keeps the compiler aware this function returns.
}

func parseAllowedOrigins() []string {
	raw := env("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
	parts := strings.Split(raw, ",")
	origins := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			origins = append(origins, p)
		}
	}
	return origins
}

func withSecurityAndCORS(allowedOrigins []string, h http.Handler) http.Handler {
	allowedSet := make(map[string]struct{}, len(allowedOrigins))
	for _, o := range allowedOrigins {
		allowedSet[o] = struct{}{}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				log.Printf("panic recovered on %s %s: %v", r.Method, r.URL.Path, rec)
				http.Error(w, `{"error":"internal server error"}`, http.StatusInternalServerError)
			}
		}()

		// Limit request bodies to 1 MiB to protect against oversized payloads.
		if r.Body != nil {
			r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		}

		// Standard security headers.
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("Content-Security-Policy", "default-src 'self'")

		origin := r.Header.Get("Origin")
		if origin != "" {
			if _, ok := allowedSet[origin]; ok {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
			}
		}
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func main() {
	if err := config.LoadDotEnv(); err != nil {
		log.Fatalf("load .env: %v", err)
	}
	jwtSecret := requiredEnv("JWT_SECRET")
	sslMode := env("DB_SSLMODE", "disable")
	if strings.EqualFold(os.Getenv("ENVIRONMENT"), "production") {
		if sslMode == "disable" {
			log.Fatal("DB_SSLMODE=disable is not permitted in production")
		}
		if jwtSecret == "replace-with-a-long-random-secret" || len(jwtSecret) < 32 {
			log.Fatal("JWT_SECRET must be a strong 32+ character secret in production")
		}
	}
	auth.SetSecret(jwtSecret)

	conn, err := db.Connect(
		env("DB_HOST", "localhost"),
		env("DB_PORT", "5432"),
		requiredEnv("DB_USER"),
		requiredEnv("DB_PASSWORD"),
		env("DB_NAME", "baselium"),
		sslMode,
	)
	if err != nil {
		log.Fatalf("db connect failed: %v", err)
	}
	defer conn.Close()
	log.Println("connected to postgres")

	allowedOrigins := parseAllowedOrigins()

	authH := auth.NewHandler(conn)
	checkinH := checkin.NewHandler(conn)
	dashH := dashboard.NewHandler(conn)
	familyH := family.NewHandler(conn)
	healthNoteH := healthnote.NewHandler(conn)
	adminH := admin.NewHandler(conn)
	notifH := notification.NewHandler(conn)
	hub := notification.NewHub()
	hub.SetAllowedOrigins(allowedOrigins)
	notification.SetHub(hub)

	retryCtx, cancelRetry := context.WithCancel(context.Background())
	defer cancelRetry()
	go func() {
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-retryCtx.Done():
				return
			case <-ticker.C:
				_ = notification.RetryPending(conn, hub)
			}
		}
	}()

	mux := http.NewServeMux()

	// public & operational health/readiness
	mux.HandleFunc("POST /api/auth/signup", authH.Signup)
	mux.HandleFunc("POST /api/auth/login", authH.Login)
	mux.HandleFunc("POST /api/auth/refresh", authH.Refresh)
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})
	mux.HandleFunc("GET /api/ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		w.Header().Set("Content-Type", "application/json")
		if err := conn.PingContext(ctx); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(`{"status":"unavailable"}`))
			return
		}
		w.Write([]byte(`{"status":"ready"}`))
	})

	// elder
	mux.Handle("POST /api/checkins", auth.Require("elder")(http.HandlerFunc(checkinH.Submit)))
	mux.Handle("GET /api/checkins", auth.Require("elder", "caregiver")(http.HandlerFunc(checkinH.History)))
	mux.Handle("GET /api/health-notes", auth.Require("caregiver")(http.HandlerFunc(healthNoteH.List)))
	mux.Handle("POST /api/health-notes", auth.Require("caregiver")(http.HandlerFunc(healthNoteH.Create)))

	// caregiver
	mux.Handle("GET /api/dashboard/triage", auth.Require("caregiver")(http.HandlerFunc(dashH.Triage)))
	mux.Handle("GET /api/dashboard/trend", auth.Require("caregiver", "elder", "admin")(http.HandlerFunc(dashH.Trend)))
	mux.Handle("GET /api/dashboard/alerts", auth.Require("caregiver", "family", "admin")(http.HandlerFunc(dashH.AlertHistory)))
	mux.Handle("GET /api/dashboard/report", auth.Require("caregiver")(http.HandlerFunc(dashH.ExportReport)))
	mux.Handle("POST /api/dashboard/baseline/reset", auth.Require("caregiver")(http.HandlerFunc(dashH.ResetBaseline)))
	mux.Handle("GET /api/notifications", auth.Require("caregiver")(http.HandlerFunc(notifH.List)))
	mux.Handle("POST /api/notifications/ack", auth.Require("caregiver")(http.HandlerFunc(notifH.Ack)))
	mux.Handle("POST /api/notifications/review", auth.Require("caregiver")(http.HandlerFunc(notifH.Review)))
	mux.Handle("POST /api/notifications/ws-ticket", auth.Require("caregiver")(http.HandlerFunc(notifH.IssueWSTicket)))
	mux.Handle("GET /api/notifications/live", hub)
	mux.Handle("POST /api/family/revoke", auth.Require("caregiver")(http.HandlerFunc(familyH.Revoke)))
	mux.Handle("POST /api/family/grant", auth.Require("caregiver")(http.HandlerFunc(familyH.Grant)))
	mux.Handle("GET /api/family/members", auth.Require("caregiver")(http.HandlerFunc(familyH.Members)))
	mux.Handle("POST /api/caregiver/assign", auth.Require("caregiver")(http.HandlerFunc(familyH.Assign)))
	mux.Handle("GET /api/caregiver/elders", auth.Require("caregiver", "admin")(http.HandlerFunc(dashH.PaginatedElders)))

	// admin
	mux.Handle("GET /api/admin/overview", auth.Require("admin")(http.HandlerFunc(adminH.Overview)))
	mux.Handle("GET /api/admin/accounts", auth.Require("admin")(http.HandlerFunc(adminH.Accounts)))
	mux.Handle("GET /api/admin/elders", auth.Require("admin")(http.HandlerFunc(adminH.Elders)))
	mux.Handle("GET /api/admin/audit-logs", auth.Require("admin")(http.HandlerFunc(adminH.AuditLogs)))
	mux.Handle("POST /api/admin/assign", auth.Require("admin")(http.HandlerFunc(adminH.Assign)))
	mux.Handle("POST /api/admin/account/toggle-active", auth.Require("admin")(http.HandlerFunc(adminH.ToggleActive)))
	mux.Handle("POST /api/admin/account/reset-password", auth.Require("admin")(http.HandlerFunc(adminH.ResetPassword)))

	// family
	mux.Handle("GET /api/family/status", auth.Require("family")(http.HandlerFunc(familyH.Status)))

	addr := ":" + env("PORT", "8080")
	srv := &http.Server{
		Addr:              addr,
		Handler:           withSecurityAndCORS(allowedOrigins, mux),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		log.Printf("Baselium+ API listening on %s", addr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("shutting down Baselium+ API gracefully...")
	cancelRetry()
	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShutdown()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
}
