package cache

import (
	"context"
	"testing"
	"time"
)

func TestNoopCache(t *testing.T) {
	c := NewRedis(nil, nil)
	var got string
	if c.GetJSON(context.Background(), "k", &got) {
		t.Fatalf("expected noop cache miss")
	}
	c.SetJSON(context.Background(), "k", "value", time.Minute)
	if c.GetJSON(context.Background(), "k", &got) {
		t.Fatalf("expected noop cache miss after set")
	}
}
