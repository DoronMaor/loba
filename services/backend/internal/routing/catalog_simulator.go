package routing

import (
	"context"
	"math"
	"strings"

	"github.com/DoronMaor/loba/services/backend/internal/transit"
)

type simulationCatalog interface {
	SimulationRoutes(context.Context, transit.SearchPoint, transit.SearchPoint, string) ([]transit.Route, error)
	LineStops(context.Context, string) ([]transit.RouteDirection, error)
}

// The simulator still owns timing and transfers. Only bind a displayed service
// to a catalog ID when its endpoints also come from that route's stop list.
type catalogSimulator struct{ catalog simulationCatalog }

func NewCatalogSimulator(catalog simulationCatalog) CandidateProvider {
	return catalogSimulator{catalog}
}

func (p catalogSimulator) FetchCandidates(ctx context.Context, req PlanRequest) ([]Itinerary, error) {
	plans, err := NewSimulatedProvider().FetchCandidates(ctx, req)
	if err != nil {
		return nil, err
	}
	origin := transit.SearchPoint{Lat: req.OriginLat, Lon: req.OriginLon}
	destination := transit.SearchPoint{Lat: req.DestinationLat, Lon: req.DestinationLon}
	routes := make(map[string][]transit.Route)
	for _, plan := range plans {
		for i := range plan.Legs {
			leg := &plan.Legs[i]
			if leg.RouteShortName == "" {
				continue
			}
			if _, ok := routes[leg.Mode]; !ok {
				// An unavailable catalog leaves the original simulated leg unlinked.
				routes[leg.Mode], _ = p.catalog.SimulationRoutes(ctx, origin, destination, leg.Mode)
			}
			for len(routes[leg.Mode]) > 0 {
				route := routes[leg.Mode][0]
				routes[leg.Mode] = routes[leg.Mode][1:]
				directions, err := p.catalog.LineStops(ctx, route.ID)
				if err != nil || len(directions) == 0 || len(directions[0].Stops) < 2 {
					continue
				}
				stops := directions[0].Stops
				board, exit := segment(stops, origin, destination)
				leg.RouteID = route.ID
				leg.RouteShortName = strings.TrimSpace(route.ShortName)
				if leg.RouteShortName == "" {
					// Match the catalog display fallback without using it to resolve identity.
					leg.RouteShortName = route.ID
				}
				leg.Headsign = route.DestinationName
				if leg.Headsign != "" && route.DestinationCity != "" && !strings.Contains(leg.Headsign, route.DestinationCity) {
					leg.Headsign += ", " + route.DestinationCity
				}
				leg.FromStopID, leg.FromStopName = stops[board].ID, stops[board].Name
				leg.ToStopID, leg.ToStopName = stops[exit].ID, stops[exit].Name
				leg.StopCount = exit - board
				break
			}
		}
	}
	return plans, ctx.Err()
}

// Minimize combined endpoint distance while keeping boarding before exit.
func segment(stops []transit.Stop, from, to transit.SearchPoint) (int, int) {
	board, exit, nearest := 0, 1, 0
	best, access := math.Inf(1), math.Inf(1)
	for i := 1; i < len(stops); i++ {
		prev := stops[i-1]
		if d := haversineMeters(from.Lat, from.Lon, prev.Lat, prev.Lon); d < access {
			nearest, access = i-1, d
		}
		if d := access + haversineMeters(to.Lat, to.Lon, stops[i].Lat, stops[i].Lon); d < best {
			board, exit, best = nearest, i, d
		}
	}
	return board, exit
}
