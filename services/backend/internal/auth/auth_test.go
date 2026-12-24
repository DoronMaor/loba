package auth

import (
	"context"
	"errors"
	"testing"
)

func TestRequireOwnershipEnforcesCrossUserIsolation(t *testing.T) {
	ctx := WithPrincipal(context.Background(), Principal{Subject: "user-a"})

	if err := RequireOwnership(ctx, "user-a"); err != nil {
		t.Fatalf("expected owner access to succeed, got %v", err)
	}
	if err := RequireOwnership(ctx, "user-b"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("expected ErrForbidden for cross-user access, got %v", err)
	}
	anonCtx := WithPrincipal(context.Background(), Principal{Anonymous: true})
	if err := RequireOwnership(anonCtx, "user-a"); !errors.Is(err, ErrUnauthenticated) {
		t.Fatalf("expected ErrUnauthenticated for anonymous access, got %v", err)
	}
}
