package auth

import (
	"context"
	"errors"
	"net/http"
	"strings"
)

type contextKey string

const principalKey contextKey = "loba_principal"

var (
	ErrUnauthenticated = errors.New("unauthenticated")
	ErrForbidden       = errors.New("forbidden")
)

type Principal struct {
	Subject   string
	Anonymous bool
}

// TokenVerifier abstracts Supabase JWT verification (signature, iss, aud, exp, alg).
type TokenVerifier interface {
	Verify(ctx context.Context, rawToken string) (Principal, error)
}

func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalKey, p)
}

func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalKey).(Principal)
	return p, ok
}

// RequireOwnership enforces object-level authorization independently of authentication.
func RequireOwnership(ctx context.Context, resourceOwnerID string) error {
	p, ok := PrincipalFromContext(ctx)
	if !ok || p.Anonymous || p.Subject == "" {
		return ErrUnauthenticated
	}
	if p.Subject != resourceOwnerID {
		return ErrForbidden
	}
	return nil
}

// Middleware extracts a Bearer token if present and populates Principal (or anonymous).
func Middleware(verifier TokenVerifier) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if !strings.HasPrefix(authHeader, "Bearer ") {
				next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), Principal{Anonymous: true})))
				return
			}
			token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
			p, err := verifier.Verify(r.Context(), token)
			if err != nil {
				http.Error(w, "invalid token", http.StatusUnauthorized)
				return
			}
			next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
		})
	}
}
