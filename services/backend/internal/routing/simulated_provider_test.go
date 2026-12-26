package routing

import (
	"context"
	"testing"
	"time"
)

func TestSimulatedProviderShortTripPrefersWalkNoRail(t *testing.T) {
	t0 := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	svc := NewService(NewSimulatedProvider(), "simulated", nil)

	// ~0.9 km crow-flies (~1.17 km road) inside Rehovot.
	res, err := svc.Plan(context.Background(), PlanRequest{
		OriginLat: 31.8940, OriginLon: 34.8080, DestinationLat: 31.9015, DestinationLon: 34.8110, DepartAt: t0,
	})
	if err != nil {
		t.Fatalf("short plan failed: %v", err)
	}
	if res.Source != "simulated" || len(res.Itineraries) == 0 {
		t.Fatalf("unexpected short result: %#v", res)
	}
	for _, it := range res.Itineraries {
		for _, leg := range it.Legs {
			if leg.Mode == "rail" || leg.Mode == "light_rail" {
				t.Fatalf("short trip should not suggest rail/light_rail: %#v", it)
			}
		}
	}
}

func TestSimulatedProviderScalesWithDistance(t *testing.T) {
	t0 := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	svc := NewService(NewSimulatedProvider(), "simulated", nil)

	shortRes, err := svc.Plan(context.Background(), PlanRequest{
		OriginLat: 31.8940, OriginLon: 34.8080, DestinationLat: 31.9040, DestinationLon: 34.8120, DepartAt: t0,
	})
	if err != nil {
		t.Fatalf("short plan failed: %v", err)
	}
	longRes, err := svc.Plan(context.Background(), PlanRequest{
		OriginLat: 31.8940, OriginLon: 34.8080, DestinationLat: 32.0853, DestinationLon: 34.7818, DepartAt: t0,
	})
	if err != nil {
		t.Fatalf("long plan failed: %v", err)
	}
	if longRes.Source != "simulated" || len(longRes.Itineraries) != 3 {
		t.Fatalf("unexpected long result: source=%s count=%d", longRes.Source, len(longRes.Itineraries))
	}
	if longRes.Itineraries[0].TotalSeconds <= shortRes.Itineraries[0].TotalSeconds {
		t.Fatalf("expected longer trip to take more time: short=%ds long=%ds", shortRes.Itineraries[0].TotalSeconds, longRes.Itineraries[0].TotalSeconds)
	}
	seenLabels := map[string]int{}
	for _, it := range longRes.Itineraries {
		if it.ID == "" || it.Fare == nil || it.Fare.Currency != "ILS" {
			t.Fatalf("expected ID and ILS fare estimate on itinerary: %#v", it)
		}
		if it.TradeoffLabel != "" {
			seenLabels[it.TradeoffLabel]++
		}
	}
	if seenLabels["reliable"] != 1 {
		t.Fatalf("expected exactly one reliable itinerary, got labels=%#v", seenLabels)
	}
}
