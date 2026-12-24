package notifications

import (
	"context"
	"sync"
	"time"
)

type Message struct {
	ID         string
	DeviceID   string
	Kind       string // departure | approaching | transfer | disruption | reroute
	TitleKey   string
	BodyKey    string
	ExpiresAt  time.Time
	DedupToken string
}

// Sender abstracts APNs/FCM and local mock delivery.
type Sender interface {
	Send(ctx context.Context, msg Message) error
}

// MockSender deduplicates and records non-expired notifications for local/test runs.
type MockSender struct {
	mu   sync.Mutex
	seen map[string]struct{}
	Sent []Message
}

func NewMockSender() *MockSender {
	return &MockSender{seen: make(map[string]struct{})}
}

func (m *MockSender) Send(_ context.Context, msg Message) error {
	if !msg.ExpiresAt.IsZero() && time.Now().UTC().After(msg.ExpiresAt) {
		return nil
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if msg.DedupToken != "" {
		if _, exists := m.seen[msg.DedupToken]; exists {
			return nil
		}
		m.seen[msg.DedupToken] = struct{}{}
	}
	m.Sent = append(m.Sent, msg)
	return nil
}
