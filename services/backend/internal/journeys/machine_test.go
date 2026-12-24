package journeys

import (
	"testing"
	"time"
)

func TestJourneyTransitionsAndIdempotentCompletion(t *testing.T) {
	now := time.Date(2026, 12, 24, 9, 0, 0, 0, time.UTC)
	s := &Session{ID: "j-1", State: StatePlanned}

	if err := s.Transition(StateWalkingToStop, now); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := s.Transition(StateRerouting, now.Add(10*time.Second)); err != nil {
		t.Fatalf("expected first reroute to succeed: %v", err)
	}
	_ = s.Transition(StateWaiting, now.Add(20*time.Second))
	// Second reroute within 90s cooldown must be suppressed.
	if err := s.Transition(StateRerouting, now.Add(30*time.Second)); err == nil {
		t.Fatalf("expected reroute cooldown error")
	}
	if err := s.Transition(StateCanceled, now.Add(40*time.Second)); err != nil {
		t.Fatalf("expected cancel to succeed: %v", err)
	}
	// Idempotent retry of terminal state must succeed.
	if err := s.Transition(StateCanceled, now.Add(45*time.Second)); err != nil {
		t.Fatalf("expected idempotent cancel to succeed: %v", err)
	}
}
