package routing

import (
	"testing"
	"time"
)

func TestRankItinerariesPrefersReliableOverRiskyFasterConnection(t *testing.T) {
	base := time.Date(2026, 12, 24, 8, 0, 0, 0, time.UTC)

	riskyFast := Itinerary{
		ID: "fast-risky",
		Legs: []Leg{
			{Mode: "bus", EstimatedStart: base, EstimatedEnd: base.Add(10 * time.Minute)},
			// Only 45s between legs -> missed/uncertain after walk + boarding buffer.
			{Mode: "rail", EstimatedStart: base.Add(10*time.Minute + 45*time.Second), EstimatedEnd: base.Add(22 * time.Minute)},
		},
	}

	reliable := Itinerary{
		ID: "reliable",
		Legs: []Leg{
			{Mode: "bus", EstimatedStart: base, EstimatedEnd: base.Add(10 * time.Minute)},
			{Mode: "light_rail", EstimatedStart: base.Add(15 * time.Minute), EstimatedEnd: base.Add(26 * time.Minute)},
		},
	}

	ranked := RankItineraries([]Itinerary{riskyFast, reliable}, 1.25)
	if len(ranked) != 2 {
		t.Fatalf("expected 2 itineraries, got %d", len(ranked))
	}
	if ranked[0].ID != "reliable" {
		t.Fatalf("expected reliable itinerary first, got %s (scores: %.1f vs %.1f)", ranked[0].ID, ranked[0].Score, ranked[1].Score)
	}
}
