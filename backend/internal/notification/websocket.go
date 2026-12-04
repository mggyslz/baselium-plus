package notification

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"baselium/backend/internal/auth"
	"github.com/coder/websocket"
)

// LiveAlert is the payload sent to an active caregiver dashboard.
type LiveAlert struct {
	Type           string    `json:"type"`
	NotificationID int       `json:"notification_id"`
	AnomalyID      int       `json:"anomaly_id"`
	Message        string    `json:"message"`
	SentAt         time.Time `json:"sent_at"`
}
type client struct {
	conn *websocket.Conn
	mu   sync.Mutex
}

type wsTicket struct {
	caregiverID int
	expiresAt   time.Time
}

// Hub keeps active browser connections grouped by caregiver profile ID and
// manages short-lived single-use connection tickets so JWTs stay out of URLs.
type Hub struct {
	mu             sync.RWMutex
	clients        map[int]map[*client]struct{}
	tickets        map[string]wsTicket
	allowedOrigins []string
}

func NewHub() *Hub {
	return &Hub{
		clients:        make(map[int]map[*client]struct{}),
		tickets:        make(map[string]wsTicket),
		allowedOrigins: []string{"http://localhost:5173", "http://127.0.0.1:5173"},
	}
}

// SetAllowedOrigins configures allowed WebSocket Origin hosts/URLs.
func (h *Hub) SetAllowedOrigins(origins []string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if len(origins) > 0 {
		h.allowedOrigins = origins
	}
}

// IssueTicket mints a 30-second single-use ticket bound to a caregiver profile.
func (h *Hub) IssueTicket(caregiverID int) (string, error) {
	raw := make([]byte, 24)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	ticket := hex.EncodeToString(raw)
	now := time.Now()
	h.mu.Lock()
	defer h.mu.Unlock()
	for k, v := range h.tickets {
		if now.After(v.expiresAt) {
			delete(h.tickets, k)
		}
	}
	h.tickets[ticket] = wsTicket{caregiverID: caregiverID, expiresAt: now.Add(30 * time.Second)}
	return ticket, nil
}

// ConsumeTicket validates and immediately burns a single-use WS ticket.
func (h *Hub) ConsumeTicket(ticket string) (int, bool) {
	if ticket == "" {
		return 0, false
	}
	now := time.Now()
	h.mu.Lock()
	defer h.mu.Unlock()
	entry, ok := h.tickets[ticket]
	if !ok {
		return 0, false
	}
	delete(h.tickets, ticket)
	if now.After(entry.expiresAt) {
		return 0, false
	}
	return entry.caregiverID, true
}

func (h *Hub) originPatterns() []string {
	h.mu.RLock()
	defer h.mu.RUnlock()
	patterns := make([]string, 0, len(h.allowedOrigins))
	for _, o := range h.allowedOrigins {
		o = strings.TrimSpace(o)
		if o == "" || o == "*" {
			continue
		}
		if u, err := url.Parse(o); err == nil && u.Host != "" {
			patterns = append(patterns, u.Host)
		} else {
			patterns = append(patterns, o)
		}
	}
	return patterns
}

func (h *Hub) add(id int, c *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.clients[id] == nil {
		h.clients[id] = make(map[*client]struct{})
	}
	h.clients[id][c] = struct{}{}
}
func (h *Hub) remove(id int, c *client) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.clients[id], c)
	if len(h.clients[id]) == 0 {
		delete(h.clients, id)
	}
}

// Publish returns true when an active dashboard accepted the alert.
func (h *Hub) Publish(caregiverID int, alert LiveAlert) bool {
	payload, err := json.Marshal(alert)
	if err != nil {
		return false
	}
	h.mu.RLock()
	clients := make([]*client, 0, len(h.clients[caregiverID]))
	for c := range h.clients[caregiverID] {
		clients = append(clients, c)
	}
	h.mu.RUnlock()
	accepted := false
	for _, c := range clients {
		c.mu.Lock()
		err := c.conn.Write(context.Background(), websocket.MessageText, payload)
		c.mu.Unlock()
		if err == nil {
			accepted = true
		} else {
			h.remove(caregiverID, c)
			_ = c.conn.Close(websocket.StatusNormalClosure, "delivery failed")
		}
	}
	return accepted
}

// ServeHTTP authenticates via short-lived single-use ?ticket= (never placing
// bearer JWTs in query strings by default) and validates Origin.
func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	caregiverID, ok := h.ConsumeTicket(r.URL.Query().Get("ticket"))
	if !ok && os.Getenv("ALLOW_LEGACY_WS_QUERY_TOKEN") == "true" {
		if claims, err := auth.ParseToken(r.URL.Query().Get("token")); err == nil && claims.Role == "caregiver" {
			caregiverID = claims.ProfileID
			ok = true
		}
	}
	if !ok {
		http.Error(w, `{"error":"valid caregiver WebSocket ticket required"}`, http.StatusUnauthorized)
		return
	}
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns: h.originPatterns(),
	})
	if err != nil {
		return
	}
	c := &client{conn: conn}
	h.add(caregiverID, c)
	defer func() {
		h.remove(caregiverID, c)
		_ = conn.Close(websocket.StatusNormalClosure, "dashboard disconnected")
	}()
	for {
		if _, _, err := conn.Read(r.Context()); err != nil {
			return
		}
	}
}
