package realtime

import (
	"math"
	"testing"
	"time"
)

func TestTrackerRejectsOutOfOrderAndGPSJumps(t *testing.T) {
	tr := NewTracker(2 * time.Minute)
	t0 := time.Date(2026, 12, 24, 9, 0, 0, 0, time.UTC)

	if ok := tr.Ingest(VehicleObservation{
		VehicleID: "v-1", Lat: 32.0741, Lon: 34.7919, ObservedAt: t0, State: StateSimulated,
	}); !ok {
		t.Fatalf("expected initial observation to be accepted")
	}

	// Out-of-order observation must be rejected.
	if ok := tr.Ingest(VehicleObservation{
		VehicleID: "v-1", Lat: 32.0750, Lon: 34.7920, ObservedAt: t0.Add(-10 * time.Second), State: StateSimulated,
	}); ok {
		t.Fatalf("expected out-of-order observation to be rejected")
	}

	// Impossible 100km jump in 5 seconds must be rejected.
	if ok := tr.Ingest(VehicleObservation{
		VehicleID: "v-1", Lat: 31.0000, Lon: 34.7919, ObservedAt: t0.Add(5 * time.Second), State: StateSimulated,
	}); ok {
		t.Fatalf("expected GPS jump to be rejected")
	}

	// Stale marking on viewport query.
	res := tr.QueryViewport(34.7, 32.0, 34.9, 32.2, t0.Add(5*time.Minute))
	if len(res) != 1 || res[0].State != StateStale {
		t.Fatalf("expected 1 stale vehicle, got %#v", res)
	}
}

func TestTrackerRejectsNaNCoordinates(t *testing.T) {
	tr := NewTracker(2 * time.Minute)
	t0 := time.Date(2026, 12, 24, 9, 0, 0, 0, time.UTC)

	if ok := tr.Ingest(VehicleObservation{
		VehicleID: "v-nan", Lat: math.NaN(), Lon: 34.7919, ObservedAt: t0, State: StateLive,
	}); ok {
		t.Fatalf("expected NaN latitude to be rejected")
	}
	if ok := tr.Ingest(VehicleObservation{
		VehicleID: "v-nan", Lat: 32.0741, Lon: math.NaN(), ObservedAt: t0, State: StateLive,
	}); ok {
		t.Fatalf("expected NaN longitude to be rejected")
	}
}
