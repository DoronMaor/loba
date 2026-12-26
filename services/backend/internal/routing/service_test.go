package routing

import (
	"context"
	"testing"
	"time"
)

type stubProvider struct{ items []Itinerary }

func (p stubProvider) FetchCandidates(context.Context, PlanRequest) ([]Itinerary, error) {
	return p.items, nil
}

func TestServicePlanAssignsIDsAndPersists(t *testing.T) {
	t0 := time.Date(2026, 12, 25, 10, 0, 0, 0, time.UTC)
	svc := NewService(stubProvider{items: []Itinerary{
		{
			Legs: []Leg{{Mode: "bus", RouteShortName: "51", EstimatedStart: t0, EstimatedEnd: t0.Add(20 * time.Minute), Provenance: "schedule"}},
			Fare: &Fare{Currency: "ILS", AmountMinor: 600, Basis: "estimate"},
		},
	}}, "schedule", nil)

	res, err := svc.Plan(context.Background(), PlanRequest{
		OriginLat: 31.89, OriginLon: 34.81, DestinationLat: 31.91, DestinationLon: 34.82, DepartAt: t0,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Itineraries) != 1 || res.Itineraries[0].ID == "" {
		t.Fatalf("expected 1 itinerary with generated ID, got %#v", res.Itineraries)
	}
	got, ok := svc.GetItinerary(context.Background(), res.Itineraries[0].ID)
	if !ok || got.ID != res.Itineraries[0].ID {
		t.Fatalf("expected persisted itinerary, got %v, %v", got, ok)
	}
}

func TestServicePlanRejectsNaNCoords(t *testing.T) {
	svc := NewService(nil, "", nil)
	_, err := svc.Plan(context.Background(), PlanRequest{
		OriginLat: 31.89, OriginLon: 34.81, DestinationLat: 95, DestinationLon: 34.82,
	})
	if err == nil {
		t.Fatalf("expected error for invalid coordinates")
	}
}
