package realtime

import (
	"slices"
	"testing"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/transit"
	"google.golang.org/protobuf/proto"
)

func TestAlertScopeIntersectsSelectorsAndUnionsTheirResults(t *testing.T) {
	east := &transit.LiveTrip{ID: "east", Agency: "a", Route: "r", Service: "holiday", Stops: map[string][]int{"shared": {1}, "east": {2}}}
	west := &transit.LiveTrip{ID: "west", Agency: "a", Route: "r", Direction: 1, Stops: map[string][]int{"shared": {1}, "west": {2}}}
	other := &transit.LiveTrip{ID: "other", Agency: "b", Route: "s", Stops: map[string][]int{"shared": {1}}}
	index := &transit.LiveIndex{Trips: map[string]*transit.LiveTrip{"east": east, "west": west, "other": other},
		ByAgency:   map[string][]*transit.LiveTrip{"a": {east, west}, "b": {other}},
		ByRoute:    map[string][]*transit.LiveTrip{"r": {east, west}, "s": {other}},
		ByStop:     map[string][]*transit.LiveTrip{"shared": {east, west, other}},
		Exceptions: map[string]map[string]bool{"holiday": {"20270101": true}}}
	cases := []struct {
		name         string
		selectors    []Selector
		trips, stops []string
		scope        string
	}{
		{"agency", []Selector{{Agency: "a"}}, []string{"east", "west"}, []string{"east", "shared", "west"}, "resolved"},
		{"route", []Selector{{Route: "r"}}, []string{"east", "west"}, []string{"east", "shared", "west"}, "resolved"},
		{"intersection and union", []Selector{{Agency: "a", Route: "r", Direction: proto.Uint32(1), Stop: "shared"}, {Trip: "east", ServiceDate: "20270101"}}, []string{"east", "west"}, []string{"east", "shared"}, "resolved"},
		{"contradiction", []Selector{{Trip: "east", Direction: proto.Uint32(1)}}, nil, nil, "unresolved"},
		{"broad", []Selector{{}}, nil, nil, "broad"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			a := resolveAlert(index, Alert{Selectors: c.selectors})
			if a.Scope != c.scope || !slices.Equal(a.Trips, c.trips) || !slices.Equal(a.Stops, c.stops) {
				t.Fatalf("got %+v", a)
			}
		})
	}
}

func TestTripUpdateRepeatedStopNeedsSequence(t *testing.T) {
	trip := &transit.LiveTrip{Stops: map[string][]int{"loop": {1, 3}, "single": {2}}}
	updates := resolveStopUpdates(trip, []StopUpdate{{Stop: "loop"}, {Stop: "loop", Sequence: proto.Uint32(2)}, {Sequence: proto.Uint32(3)}, {Stop: "single"}})
	if len(updates) != 2 || updates[0].Stop != "loop" || *updates[0].Sequence != 3 || *updates[1].Sequence != 2 {
		t.Fatalf("unexpected matched updates: %+v", updates)
	}
}

func TestAlertExpiryUsesActivePeriod(t *testing.T) {
	now := time.Date(2027, 1, 1, 10, 0, 0, 0, time.UTC)
	later := now.Add(time.Hour)
	s := Snapshot{Alerts: []Alert{{ID: "expired", Periods: []Period{{End: &now}}}, {ID: "future", Periods: []Period{{Start: &later}}}, {ID: "active", Periods: []Period{{Start: &now, End: &later}}}}}
	if active := s.ActiveAlerts(now); len(active) != 1 || active[0].ID != "active" {
		t.Fatalf("got %+v", active)
	}
}
