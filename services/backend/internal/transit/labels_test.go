package transit

import "testing"

func TestPassengerLabels(t *testing.T) {
	if city := stopCity("רחוב: רחוב הדוגמה עיר: עיר  א-ב רציף: 2 קומה: 1"); city != "עיר א-ב" {
		t.Fatal(city)
	}
	if city := stopCity("רחוב: דוגמה"); city != "" {
		t.Fatal(city)
	}
	if city := railCity("צפון-מערב-עיר א-ב", "צפון-מערב"); city != "עיר א-ב" {
		t.Fatal(city)
	}
	if city := railCity("תחנה אחרת-עיר", "צפון"); city != "" {
		t.Fatal(city)
	}
	for _, tc := range []struct{ headsign, name, city string }{
		{"עיר_מסוף  מרכז", "מסוף מרכז", "עיר"},
		{"מרכז", "מרכז", "יישוב"},
		{"", "תחנה", "יישוב"},
		{"א<->ב-10", "תחנה", "יישוב"},
	} {
		name, city := destinationParts(tc.headsign, "תחנה", "יישוב")
		if name != tc.name || city != tc.city {
			t.Errorf("got %s / %s", name, city)
		}
	}
}

func TestPublicEndpoints(t *testing.T) {
	var e endpoints
	e.add(8, "depot", false, false)
	e.add(6, "exit", false, true)
	e.add(3, "middle", true, true)
	e.add(2, "origin", true, false)
	e.add(1, "garage", false, false)
	if e.origin != "origin" || e.terminal != "exit" {
		t.Fatal(e)
	}
}

func TestDisplayStopRestriction(t *testing.T) {
	for _, tc := range []struct{ pickup, dropOff, want string }{
		{"", "", ""}, {"0", "1", "pickup_only"}, {"1", "0", "dropoff_only"},
		{"1", "1", "no_service"}, {"2", "3", ""}, {"1", "2", "dropoff_only"},
	} {
		if got := stopRestriction(tc.pickup, tc.dropOff); got != tc.want {
			t.Errorf("access (%q,%q) = %q, want %q", tc.pickup, tc.dropOff, got, tc.want)
		}
	}
}

func TestRailTerminalAccessIsNotARestrictedSection(t *testing.T) {
	for _, mode := range []Mode{ModeBus, ModeRail, ModeLightRail} {
		stops := []Stop{
			{Restriction: "pickup_only"}, {Restriction: "no_service", NoPickup: true},
			{Restriction: "dropoff_only", NoPickup: true}, {Restriction: "dropoff_only", NoPickup: true},
		}
		normalizeTerminalAccess(mode, stops)
		if !stops[3].NoPickup || stops[1].Restriction != "no_service" || stops[2].Restriction != "dropoff_only" {
			t.Fatalf("%s lost actual access rules", mode)
		}
		if mode == ModeBus {
			if stops[0].Restriction != "pickup_only" || stops[3].Restriction != "dropoff_only" {
				t.Fatal("bus access changed")
			}
		} else if stops[0].Restriction != "" || stops[3].Restriction != "" {
			t.Fatalf("%s showed terminal restrictions", mode)
		}
	}
}
