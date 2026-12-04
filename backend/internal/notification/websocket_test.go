package notification

import "testing"

func TestWSTicketSingleUse(t *testing.T) {
	hub := NewHub()
	ticket, err := hub.IssueTicket(42)
	if err != nil || ticket == "" {
		t.Fatalf("IssueTicket failed: %v", err)
	}
	cgID, ok := hub.ConsumeTicket(ticket)
	if !ok || cgID != 42 {
		t.Fatalf("first ConsumeTicket = (%d, %v), want (42, true)", cgID, ok)
	}
	if _, ok := hub.ConsumeTicket(ticket); ok {
		t.Fatal("expected second ConsumeTicket of same single-use ticket to fail")
	}
	if _, ok := hub.ConsumeTicket(""); ok {
		t.Fatal("expected empty ticket to fail")
	}
}
