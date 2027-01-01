package httpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/realtime"
	"github.com/DoronMaor/loba/services/backend/internal/routing"
)

func TestHealthEndpoint(t *testing.T) {
	router := NewRouter(Dependencies{Version: "test-1"})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if body["status"] != "ok" || body["version"] != "test-1" {
		t.Fatalf("unexpected health body: %#v", body)
	}
}

func TestReadyEndpointDegradedWhenCheckFails(t *testing.T) {
	router := NewRouter(Dependencies{
		Checks: map[string]ReadinessCheck{
			"postgres": func(context.Context) error { return nil },
			"redis":    func(context.Context) error { return errors.New("connection refused") },
		},
	})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/ready", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503, got %d", rec.Code)
	}
}

func TestNotFoundReturnsProblemDetails(t *testing.T) {
	router := NewRouter(Dependencies{})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/does-not-exist", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/problem+json" {
		t.Fatalf("expected application/problem+json, got %q", ct)
	}
}

func TestDevTokenMiddlewareLocksDownAPI(t *testing.T) {
	router := NewRouter(Dependencies{DevAPIToken: "secret-123"})

	for _, tc := range []struct {
		path string
		auth string
		want int
	}{
		{"/api/v1/health", "", http.StatusOK},
		{"/api/v1/ready", "", http.StatusOK},
		{"/api/v1/vehicles", "", http.StatusUnauthorized},
		{"/api/v1/vehicles", "Bearer wrong", http.StatusUnauthorized},
		{"/api/v1/vehicles", "Bearer secret-123", http.StatusOK},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.path, nil)
		if tc.auth != "" {
			req.Header.Set("Authorization", tc.auth)
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Errorf("%s auth=%q: got %d, want %d", tc.path, tc.auth, rec.Code, tc.want)
		}
	}
}

func TestDeparturesRejectsInvalidDirectionID(t *testing.T) {
	router := NewRouter(Dependencies{})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/stops/123/departures?directionId=2", nil)
	rec := httptest.NewRecorder()

	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

type stubCandidateProvider struct{ items []routing.Itinerary }

func (p stubCandidateProvider) FetchCandidates(context.Context, routing.PlanRequest) ([]routing.Itinerary, error) {
	return p.items, nil
}

func TestRoutePlanAndGetItinerary(t *testing.T) {
	t0 := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	planner := routing.NewService(stubCandidateProvider{items: []routing.Itinerary{
		{
			Legs: []routing.Leg{{Mode: "bus", RouteShortName: "51", EstimatedStart: t0, EstimatedEnd: t0.Add(15 * time.Minute), Provenance: "schedule"}},
			Fare: &routing.Fare{Currency: "ILS", AmountMinor: 600, Basis: "estimate"},
		},
	}}, "schedule", nil)
	router := NewRouter(Dependencies{Planner: planner})

	body := `{"originLat":31.89,"originLon":34.81,"destinationLat":31.91,"destinationLon":34.82}`
	req := httptest.NewRequest(http.MethodPost, "/api/v1/routes/plan", bytes.NewBufferString(body))
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 from plan, got %d: %s", rec.Code, rec.Body.String())
	}
	var res routing.PlanResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatal(err)
	}
	if len(res.Itineraries) != 1 || res.Itineraries[0].ID == "" {
		t.Fatalf("expected 1 itinerary with ID, got %#v", res)
	}

	getReq := httptest.NewRequest(http.MethodGet, "/api/v1/itineraries/"+res.Itineraries[0].ID, nil)
	getRec := httptest.NewRecorder()
	router.ServeHTTP(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("expected 200 fetching itinerary, got %d", getRec.Code)
	}

	missReq := httptest.NewRequest(http.MethodGet, "/api/v1/itineraries/missing", nil)
	missRec := httptest.NewRecorder()
	router.ServeHTTP(missRec, missReq)
	if missRec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing itinerary, got %d", missRec.Code)
	}
}

func TestVehiclesEndpointReturnsFreshnessAndRespectsBBox(t *testing.T) {
	tr := realtime.NewTracker(2 * time.Minute)
	tr.Ingest(realtime.VehicleObservation{
		VehicleID: "v-1", RouteID: "51", Lat: 32.08, Lon: 34.78, ObservedAt: time.Now().UTC(), State: realtime.StateLive,
	})
	router := NewRouter(Dependencies{VehicleTracker: tr, RealtimeMode: "live"})

	req := httptest.NewRequest(http.MethodGet, "/api/v1/vehicles?bbox=34.7,32.0,34.9,32.2", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body struct {
		Source   string                        `json:"source"`
		Status   string                        `json:"status"`
		Vehicles []realtime.VehicleObservation `json:"vehicles"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Source != "live" || body.Status != "available" || len(body.Vehicles) != 1 {
		t.Fatalf("unexpected vehicles response: %#v", body)
	}
}

func TestDirectLookupAndPlaceSearchValidation(t *testing.T) {
	router := NewRouter(Dependencies{})
	for _, tc := range []struct {
		path string
		want int
	}{
		{"/api/v1/stops/s1", http.StatusServiceUnavailable},
		{"/api/v1/lines/l1", http.StatusServiceUnavailable},
		{"/api/v1/places/search", http.StatusBadRequest},
		{"/api/v1/places/search?q=rehovot", http.StatusServiceUnavailable},
		{"/api/v1/routes/plan", http.StatusServiceUnavailable},
	} {
		req := httptest.NewRequest(http.MethodGet, tc.path, nil)
		if tc.path == "/api/v1/routes/plan" {
			req = httptest.NewRequest(http.MethodPost, tc.path, bytes.NewBufferString(`{}`))
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != tc.want {
			t.Errorf("%s: got %d, want %d", tc.path, rec.Code, tc.want)
		}
	}
}

func TestSearchLocation(t *testing.T) {
	router := NewRouter(Dependencies{})
	for _, path := range []string{"/lines?q=6", "/stops/search?mode=rail", "/places/search?q=park"} {
		for _, body := range []string{"{}", `{"lat":32}`, `{"lon":35,"lat":91}`, `{"lon":181,"lat":0}`, `{"lat":0,"lon":0}{}`, `{"lat":0,"lon":0,"extra":1}`} {
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1"+path, bytes.NewBufferString(body)))
			if rec.Code != http.StatusBadRequest || rec.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("%s expected private validation error, got %d", path, rec.Code)
			}
		}
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/lines?q=6", bytes.NewBufferString(`{"lat":0,"lon":0}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("valid location rejected with %d", rec.Code)
	}
}
