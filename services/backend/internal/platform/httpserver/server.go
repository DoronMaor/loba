package httpserver

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/auth"
	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
	"github.com/DoronMaor/loba/services/backend/internal/realtime"
	"github.com/DoronMaor/loba/services/backend/internal/routing"
	"github.com/DoronMaor/loba/services/backend/internal/transit"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// ReadinessCheck validates an external dependency for /api/v1/ready.
type ReadinessCheck func(ctx context.Context) error

// Dependencies wires optional health/readiness probes, transit store, planner, tracker, and logger.
type Dependencies struct {
	Logger             *slog.Logger
	Version            string
	Environment        string
	Checks             map[string]ReadinessCheck
	TransitStore       *transit.Store
	Planner            *routing.Service
	VehicleTracker     *realtime.Tracker
	RealtimeCache      cache.Cache
	RealtimeMode       string
	DevAPIToken        string
	CORSAllowedOrigins []string
	RateLimitRPM       int
	TrustProxyHeaders  bool
	AuthVerifier       auth.TokenVerifier
	RequireAuth        bool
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
	if deps.TrustProxyHeaders {
		r.Use(middleware.RealIP)
	}
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(12 * time.Second))
	r.Use(middleware.Compress(5))
	r.Use(corsMiddleware(deps.Environment, deps.CORSAllowedOrigins))
	r.Use(requestLogger(logger))
	if deps.RateLimitRPM > 0 {
		r.Use(rateLimitMiddleware(deps.RateLimitRPM))
	}
	if deps.AuthVerifier != nil {
		r.Use(auth.Middleware(deps.AuthVerifier))
	}
	if deps.DevAPIToken != "" {
		r.Use(devTokenMiddleware(deps.DevAPIToken))
	}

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
			staticStatus := map[string]any{
				"status":  "unloaded",
				"version": nil,
			}
			var datasetID int64
			if deps.TransitStore != nil {
				if ds, err := deps.TransitStore.ActiveDataset(r.Context()); err == nil && ds != nil {
					datasetID = ds.ID
					staticStatus["status"] = "active"
					staticStatus["version"] = ds.VersionTag
					staticStatus["activatedAt"] = ds.ActivatedAt
				}
			}
			rtMode := deps.RealtimeMode
			if rtMode == "" {
				rtMode = string(realtime.StateSimulated)
			}
			rtStatus := "awaiting_credentials"
			if deps.VehicleTracker != nil && rtMode == string(realtime.StateLive) {
				rtStatus = "active"
			} else if deps.VehicleTracker != nil && rtMode == string(realtime.StateSimulated) {
				rtStatus = "simulated"
			}
			feeds := map[string]any{"siri": map[string]any{"mode": rtMode, "status": rtStatus}}
			if snapshot, ok := realtime.ReadSnapshot(r.Context(), deps.RealtimeCache, datasetID); ok {
				status := "active"
				if snapshot.Mode == realtime.StateSimulated {
					status = "simulated"
				}
				feeds["gtfsRt"] = map[string]any{"mode": snapshot.Mode, "status": status, "checkedAt": snapshot.CheckedAt}
			}
			writeJSON(w, http.StatusOK, map[string]any{
				"staticDataset": staticStatus,
				"realtimeFeeds": feeds,
				"checkedAt":     time.Now().UTC().Format(time.RFC3339),
			})
		})

		r.Get("/stops", func(w http.ResponseWriter, r *http.Request) {
			west, south, east, north, ok := parseBBox(w, r)
			if !ok {
				return
			}
			if (east-west) > 5.0 || (north-south) > 5.0 {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Bounding box span must not exceed 5 degrees")
				return
			}
			if r.URL.Query().Get("group") == "true" {
				grouped, err := deps.TransitStore.ListStopMap(r.Context(), west, south, east, north)
				if err != nil {
					WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to query stop groups")
					return
				}
				writeJSON(w, http.StatusOK, grouped)
				return
			}
			if deps.TransitStore == nil {
				writeJSON(w, http.StatusOK, map[string]any{"stops": []transit.Stop{}})
				return
			}
			limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
			includeMode := r.URL.Query().Get("includeMode") == "true"
			filter := transit.AllStops
			if r.URL.Query().Get("trainOnly") == "true" {
				filter = transit.TrainStops
			} else if r.URL.Query().Get("railOnly") == "true" {
				filter = transit.RailStops
			}
			stops, err := deps.TransitStore.ListStopsByBBox(r.Context(), west, south, east, north, limit, includeMode, filter)
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to query stops")
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"stops": stops})
		})

		registerSearch(r, "/stops/search", func(w http.ResponseWriter, r *http.Request, near *transit.SearchPoint) {
			q := strings.TrimSpace(r.URL.Query().Get("q"))
			mode := transit.Mode(r.URL.Query().Get("mode"))
			if mode != "" && mode != transit.ModeRail && mode != transit.ModeLightRail {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid mode", "Expected rail or light_rail")
				return
			}
			if (q == "" && mode == "") || len(q) > 256 {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid search", "Expected a stop name, number, or rail mode")
				return
			}
			if deps.TransitStore == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Transit unavailable", "Stop search is unavailable")
				return
			}
			limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
			stops, err := deps.TransitStore.SearchStops(r.Context(), q, limit, mode, near)
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to search stops")
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"stops": stops})
		})

		r.Get("/stops/{id}", func(w http.ResponseWriter, r *http.Request) {
			if deps.TransitStore == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Transit unavailable", "Stop lookup is unavailable")
				return
			}
			stop, err := deps.TransitStore.GetStop(r.Context(), chi.URLParam(r, "id"))
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to fetch stop")
				return
			}
			if stop == nil {
				WriteProblem(w, r, http.StatusNotFound, "Unknown stop", "Stop is absent from the active dataset")
				return
			}
			writeJSON(w, http.StatusOK, stop)
		})

		r.Get("/stops/{id}/departures", func(w http.ResponseWriter, r *http.Request) {
			date := r.URL.Query().Get("date")
			if date != "" {
				if day, err := time.Parse(time.DateOnly, date); err != nil || day.Format(time.DateOnly) != date {
					WriteProblem(w, r, http.StatusBadRequest, "Invalid date", "Expected YYYY-MM-DD")
					return
				}
			}
			var filter transit.DepartureFilter
			filter.RouteID = strings.TrimSpace(r.URL.Query().Get("routeId"))
			if rawDir := strings.TrimSpace(r.URL.Query().Get("directionId")); rawDir != "" {
				dir, err := strconv.Atoi(rawDir)
				if err != nil || (dir != 0 && dir != 1) {
					WriteProblem(w, r, http.StatusBadRequest, "Invalid directionId", "Expected 0 or 1")
					return
				}
				filter.DirectionID = &dir
			}
			board, err := deps.TransitStore.ScheduledDepartures(r.Context(), chi.URLParam(r, "id"), date, time.Now(), filter)
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to query scheduled departures")
				return
			}
			if board.Status == "unknown_stop" {
				WriteProblem(w, r, http.StatusNotFound, "Unknown stop", "Stop is absent from the active dataset")
				return
			}
			writeJSON(w, http.StatusOK, board)
		})

		r.Get("/lines/{id}", func(w http.ResponseWriter, r *http.Request) {
			if deps.TransitStore == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Transit unavailable", "Line lookup is unavailable")
				return
			}
			line, err := deps.TransitStore.GetLine(r.Context(), chi.URLParam(r, "id"))
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to fetch line")
				return
			}
			if line == nil {
				WriteProblem(w, r, http.StatusNotFound, "Unknown line", "Line is absent from the active dataset")
				return
			}
			writeJSON(w, http.StatusOK, line)
		})

		r.Get("/lines/{id}/stops", func(w http.ResponseWriter, r *http.Request) {
			if deps.TransitStore == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Transit unavailable", "Line stops are unavailable")
				return
			}
			directions, err := deps.TransitStore.LineStops(r.Context(), chi.URLParam(r, "id"))
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to query line stops")
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"directions": directions})
		})

		registerSearch(r, "/lines", func(w http.ResponseWriter, r *http.Request, near *transit.SearchPoint) {
			if deps.TransitStore == nil {
				writeJSON(w, http.StatusOK, map[string]any{"lines": []transit.Route{}})
				return
			}
			q := strings.TrimSpace(r.URL.Query().Get("q"))
			if len(q) > 256 {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid search", "Expected a line search of up to 256 bytes")
				return
			}
			limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
			lines, err := deps.TransitStore.ListLines(r.Context(), q, limit, near)
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to query lines")
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"lines": lines})
		})

		registerSearch(r, "/places/search", func(w http.ResponseWriter, r *http.Request, near *transit.SearchPoint) {
			q := strings.TrimSpace(r.URL.Query().Get("q"))
			if q == "" || len(q) > 256 {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid search", "Expected a place search query of 1 to 256 bytes")
				return
			}
			if deps.TransitStore == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Places unavailable", "Place search is unavailable")
				return
			}
			limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
			places, err := deps.TransitStore.SearchPlaces(r.Context(), q, limit, near)
			if err != nil {
				WriteProblem(w, r, http.StatusInternalServerError, "Database Error", "Failed to search places")
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{"places": places})
		})

		r.Post("/routes/plan", func(w http.ResponseWriter, r *http.Request) {
			if deps.RequireAuth {
				p, ok := auth.PrincipalFromContext(r.Context())
				if !ok || p.Anonymous || p.Subject == "" {
					WriteProblem(w, r, http.StatusUnauthorized, "Unauthorized", "Authentication required for route planning.")
					return
				}
			}
			if deps.Planner == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Routing unavailable", "Route planning is not configured")
				return
			}
			var req routing.PlanRequest
			if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&req); err != nil {
				WriteProblem(w, r, http.StatusBadRequest, "Invalid request", "Expected valid JSON route plan request")
				return
			}
			res, err := deps.Planner.Plan(r.Context(), req)
			if err != nil {
				if errors.Is(err, routing.ErrNoProvider) {
					WriteProblem(w, r, http.StatusServiceUnavailable, "Routing unavailable", "No routing candidate provider is configured")
					return
				}
				if errors.Is(err, routing.ErrInvalidInput) {
					WriteProblem(w, r, http.StatusBadRequest, "Invalid route request", err.Error())
					return
				}
				logger.Error("routing_plan_failed", slog.String("error", err.Error()), slog.String("request_id", middleware.GetReqID(r.Context())))
				WriteProblem(w, r, http.StatusBadGateway, "Routing failed", "Unable to compute routes right now")
				return
			}
			writeJSON(w, http.StatusOK, res)
		})

		r.Get("/itineraries/{id}", func(w http.ResponseWriter, r *http.Request) {
			if deps.RequireAuth {
				p, ok := auth.PrincipalFromContext(r.Context())
				if !ok || p.Anonymous || p.Subject == "" {
					WriteProblem(w, r, http.StatusUnauthorized, "Unauthorized", "Authentication required to access itineraries.")
					return
				}
			}
			if deps.Planner == nil {
				WriteProblem(w, r, http.StatusServiceUnavailable, "Routing unavailable", "Route planning is not configured")
				return
			}
			it, ok := deps.Planner.GetItinerary(r.Context(), chi.URLParam(r, "id"))
			if !ok {
				WriteProblem(w, r, http.StatusNotFound, "Unknown itinerary", "Itinerary was not found or has expired")
				return
			}
			writeJSON(w, http.StatusOK, it)
		})

		readRealtime := func(ctx context.Context) (realtime.Snapshot, bool) {
			if deps.RealtimeCache == nil || deps.TransitStore == nil {
				return realtime.Snapshot{}, false
			}
			active, _ := deps.TransitStore.ActiveDataset(ctx)
			if active == nil {
				return realtime.Snapshot{}, false
			}
			return realtime.ReadSnapshot(ctx, deps.RealtimeCache, active.ID)
		}
		r.Get("/alerts", func(w http.ResponseWriter, r *http.Request) {
			snapshot, ok := readRealtime(r.Context())
			if !ok {
				writeJSON(w, http.StatusOK, map[string]any{"status": "unavailable", "alerts": []realtime.Alert{}})
				return
			}
			writeJSON(w, http.StatusOK, map[string]any{
				"status": "available", "source": snapshot.Mode, "checkedAt": snapshot.CheckedAt,
				"alerts": snapshot.ActiveAlerts(time.Now().UTC()),
			})
		})
		r.Get("/vehicles", func(w http.ResponseWriter, r *http.Request) {
			west, south, east, north, ok := parseBBox(w, r)
			if !ok {
				return
			}
			mode := deps.RealtimeMode
			if mode == "" {
				mode = string(realtime.StateSimulated)
			}
			now := time.Now().UTC()
			vehicles := []realtime.VehicleObservation{}
			status := "unavailable"
			checkedAt := now
			if snapshot, ok := readRealtime(r.Context()); ok {
				vehicles = snapshot.Viewport(west, south, east, north, now)
				mode, checkedAt = string(snapshot.Mode), snapshot.CheckedAt
				status = "available"
			} else if deps.VehicleTracker != nil && mode != string(realtime.StateUnavailable) {
				vehicles = deps.VehicleTracker.QueryViewport(west, south, east, north, now)
				status = "available"
			}
			writeJSON(w, http.StatusOK, map[string]any{
				"source":    mode,
				"status":    status,
				"vehicles":  vehicles,
				"checkedAt": checkedAt.Format(time.RFC3339),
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

func parseBBox(w http.ResponseWriter, r *http.Request) (west, south, east, north float64, ok bool) {
	west, south, east, north = 34.70, 31.85, 34.95, 32.15
	if bbox := r.URL.Query().Get("bbox"); bbox != "" {
		parts := strings.Split(bbox, ",")
		if len(parts) != 4 {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Expected bbox=west,south,east,north")
			return 0, 0, 0, 0, false
		}
		var err error
		if west, err = strconv.ParseFloat(parts[0], 64); err != nil {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Invalid west coordinate")
			return 0, 0, 0, 0, false
		}
		if south, err = strconv.ParseFloat(parts[1], 64); err != nil {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Invalid south coordinate")
			return 0, 0, 0, 0, false
		}
		if east, err = strconv.ParseFloat(parts[2], 64); err != nil {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Invalid east coordinate")
			return 0, 0, 0, 0, false
		}
		if north, err = strconv.ParseFloat(parts[3], 64); err != nil {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Invalid north coordinate")
			return 0, 0, 0, 0, false
		}
	}
	if !(west >= -180 && west < east && east <= 180 && south >= -90 && south < north && north <= 90) {
		WriteProblem(w, r, http.StatusBadRequest, "Invalid bbox", "Expected ordered longitude and latitude bounds")
		return 0, 0, 0, 0, false
	}
	return west, south, east, north, true
}

func corsMiddleware(env string, allowedOrigins []string) func(http.Handler) http.Handler {
	allowSet := make(map[string]struct{}, len(allowedOrigins))
	for _, o := range allowedOrigins {
		allowSet[o] = struct{}{}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if len(allowSet) > 0 {
				if _, ok := allowSet[origin]; ok {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Add("Vary", "Origin")
				}
			} else if env != "production" {
				w.Header().Set("Access-Control-Allow-Origin", "*")
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Accept, Content-Type, Authorization, X-Device-Id")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func rateLimitMiddleware(rpm int) func(http.Handler) http.Handler {
	type bucket struct {
		count   int
		resetAt time.Time
	}
	const maxBuckets = 10000
	var mu sync.Mutex
	buckets := make(map[string]*bucket)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/health" || r.URL.Path == "/api/v1/ready" || r.Method == http.MethodOptions {
				next.ServeHTTP(w, r)
				return
			}
			ip := r.RemoteAddr
			if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
				ip = host
			}
			now := time.Now()
			mu.Lock()
			b, ok := buckets[ip]
			if !ok {
				if len(buckets) >= maxBuckets {
					for k, existing := range buckets {
						if now.After(existing.resetAt) {
							delete(buckets, k)
						}
					}
					if len(buckets) >= maxBuckets {
						mu.Unlock()
						WriteProblem(w, r, http.StatusTooManyRequests, "Too Many Requests", "Rate limit exceeded.")
						return
					}
				}
				b = &bucket{resetAt: now.Add(time.Minute)}
				buckets[ip] = b
			}
			if now.After(b.resetAt) {
				b.count = 0
				b.resetAt = now.Add(time.Minute)
			}
			b.count++
			allowed := b.count <= rpm
			mu.Unlock()
			if !allowed {
				w.Header().Set("Retry-After", "60")
				WriteProblem(w, r, http.StatusTooManyRequests, "Too Many Requests", "Rate limit exceeded.")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func devTokenMiddleware(token string) func(http.Handler) http.Handler {
	expected := []byte("Bearer " + token)
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/api/v1/health" || r.URL.Path == "/api/v1/ready" || r.Method == http.MethodOptions {
				next.ServeHTTP(w, r)
				return
			}
			got := []byte(r.Header.Get("Authorization"))
			if len(got) != len(expected) || subtle.ConstantTimeCompare(got, expected) != 1 {
				WriteProblem(w, r, http.StatusUnauthorized, "Unauthorized", "Valid device token required.")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func requestLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)
			logger.Info("http_request",
				slog.String("method", r.Method),
				slog.String("route", chi.RouteContext(r.Context()).RoutePattern()),
				slog.Int("status", ww.Status()),
				slog.Int64("duration_ms", time.Since(start).Milliseconds()),
				slog.String("request_id", middleware.GetReqID(r.Context())),
			)
		})
	}
}

func registerSearch(router chi.Router, path string, handler func(http.ResponseWriter, *http.Request, *transit.SearchPoint)) {
	router.Get(path, func(w http.ResponseWriter, r *http.Request) { handler(w, r, nil) })
	router.Post(path, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		var point struct {
			Lat *float64 `json:"lat"`
			Lon *float64 `json:"lon"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 256))
		decoder.DisallowUnknownFields()
		if decoder.Decode(&point) != nil || decoder.Decode(new(any)) != io.EOF ||
			point.Lat == nil || point.Lon == nil || *point.Lat < -90 || *point.Lat > 90 || *point.Lon < -180 || *point.Lon > 180 {
			WriteProblem(w, r, http.StatusBadRequest, "Invalid location", "Expected latitude and longitude")
			return
		}
		handler(w, r, &transit.SearchPoint{Lat: *point.Lat, Lon: *point.Lon})
	})
}
