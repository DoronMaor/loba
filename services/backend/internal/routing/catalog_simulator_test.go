package routing

import (
	"context"
	"testing"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/transit"
)

type fixtureCatalog struct{}

func (fixtureCatalog) SimulationRoutes(context.Context, transit.SearchPoint, transit.SearchPoint, string) ([]transit.Route, error) {
	return []transit.Route{{ID: "route-a", ShortName: "8"}, {ID: "route-b", ShortName: "8"}}, nil
}
func (fixtureCatalog) LineStops(_ context.Context, id string) ([]transit.RouteDirection, error) {
	return []transit.RouteDirection{{Stops: []transit.Stop{{ID: id + "-start", Name: "Start"}, {ID: id + "-end", Name: "End"}}}}, nil
}

func TestStoredLegsKeepDistinctRouteIDsForSameNumber(t *testing.T) {
	ctx := context.Background()
	svc := NewService(NewCatalogSimulator(fixtureCatalog{}), "simulated", nil)
	res, err := svc.Plan(ctx, PlanRequest{OriginLat: 31.894, OriginLon: 34.808, DestinationLat: 31.9015, DestinationLon: 34.811, DepartAt: time.Now()})
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, it := range res.Itineraries {
		stored, ok := svc.GetItinerary(ctx, it.ID)
		if !ok {
			t.Fatal("missing itinerary")
		}
		for i, leg := range stored.Legs {
			if leg.Mode != "bus" {
				continue
			}
			if leg.RouteShortName != "8" || leg.RouteID != it.Legs[i].RouteID || leg.FromStopID != leg.RouteID+"-start" || leg.ToStopID != leg.RouteID+"-end" {
				t.Fatal("incorrect line binding")
			}
			seen[leg.RouteID] = true
		}
	}
	if !seen["route-a"] || !seen["route-b"] {
		t.Fatal("lost route identity")
	}
}
