package transit

import "testing"

func TestParseGTFSTimeSupportsOvernight(t *testing.T) {
	sec, err := ParseGTFSTime("25:15:30")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := 25*3600 + 15*60 + 30
	if sec != want {
		t.Fatalf("got %d, want %d", sec, want)
	}
}

func TestMapGTFSRouteType(t *testing.T) {
	if got := MapGTFSRouteType(3); got != ModeBus {
		t.Fatalf("expected bus, got %s", got)
	}
	if got := MapGTFSRouteType(2); got != ModeRail {
		t.Fatalf("expected rail, got %s", got)
	}
	if got := MapGTFSRouteType(0); got != ModeLightRail {
		t.Fatalf("expected light_rail, got %s", got)
	}
}

func TestDatasetValidateRejectsBrokenForeignKeys(t *testing.T) {
	ds := &Dataset{
		Version: "test-v1",
		Stops:   map[string]Stop{"s1": {ID: "s1", Name: "תחנה", Lat: 32.08, Lon: 34.78}},
		Routes:  map[string]Route{"r1": {ID: "r1", ShortName: "51", Mode: ModeBus}},
		Trips:   map[string]Trip{"t1": {ID: "t1", RouteID: "missing-route"}},
	}
	if err := ds.Validate(); err == nil {
		t.Fatalf("expected validation error for missing route")
	}
}
