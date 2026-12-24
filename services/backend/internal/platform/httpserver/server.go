package httpserver

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// ReadinessCheck validates an external dependency for /api/v1/ready.
type ReadinessCheck func(ctx context.Context) error

// Dependencies wires optional health/readiness probes and logger.
type Dependencies struct {
	Logger  *slog.Logger
	Version string
	Checks  map[string]ReadinessCheck
}

// ProblemDetails follows RFC 9457 for API error responses.
type ProblemDetails struct {
	Type      string `json:"type"`
	Title     string `json:"title"`
	Status    int    `json:"status"`
	Detail    string `json:"detail,omitempty"`
	RequestID string `json:"requestId,omitempty"`
}

// NewRouter constructs the /api/v1 HTTP router with standard middleware.
func NewRouter(deps Dependencies) http.Handler {
	logger := deps.Logger
	if logger == nil {
		logger = slog.Default()
	}
	version := deps.Version
	if version == "" {
		version = "0.1.0"
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(15 * time.Second))
	r.Use(requestLogger(logger))

	r.Route("/api/v1", func(r chi.Router) {
		r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			writeJSON(w, http.StatusOK, map[string]any{
				"status":  "ok",
				"service": "loba-api",
				"version": version,
				"time":    time.Now().UTC().Format(time.RFC3339),
			})
		})

		r.Get("/ready", func(w http.ResponseWriter, r *http.Request) {
			results := make(map[string]string, len(deps.Checks))
			allReady := true
			for name, check := range deps.Checks {
				if check == nil {
					continue
				}
				ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
				err := check(ctx)
				cancel()
				if err != nil {
					allReady = false
					results[name] = "unavailable"
				} else {
					results[name] = "ok"
				}
			}

			statusCode := http.StatusOK
			overall := "ready"
			if !allReady {
				statusCode = http.StatusServiceUnavailable
				overall = "degraded"
			}
			writeJSON(w, statusCode, map[string]any{
				"status":       overall,
				"dependencies": results,
			})
		})

		r.Get("/transit/status", func(w http.ResponseWriter, r *http.Request) {
			writeJSON(w, http.StatusOK, map[string]any{
				"staticDataset": map[string]any{
					"status":  "unloaded",
					"version": nil,
				},
				"realtimeFeeds": map[string]any{
					"siri": map[string]any{
						"mode":   "simulated",
						"status": "awaiting_credentials",
					},
				},
				"checkedAt": time.Now().UTC().Format(time.RFC3339),
			})
		})
	})

	r.NotFound(func(w http.ResponseWriter, r *http.Request) {
		WriteProblem(w, r, http.StatusNotFound, "Not Found", "The requested resource does not exist.")
	})

	return r
}

// WriteProblem writes an RFC 9457 application/problem+json response.
func WriteProblem(w http.ResponseWriter, r *http.Request, status int, title, detail string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(ProblemDetails{
		Type:      "about:blank",
		Title:     title,
		Status:    status,
		Detail:    detail,
		RequestID: middleware.GetReqID(r.Context()),
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func requestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)
			logger.Info("http_request",
				slog.String("method", r.Method),
				slog.String("path", r.URL.Path),
				slog.Int("status", ww.Status()),
				slog.Int64("duration_ms", time.Since(start).Milliseconds()),
				slog.String("request_id", middleware.GetReqID(r.Context())),
			)
		})
	}
}
