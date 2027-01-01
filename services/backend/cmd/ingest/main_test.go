package main

import (
	"testing"
	"time"
)

func TestNextRefresh(t *testing.T) {
	loc, err := time.LoadLocation("Asia/Jerusalem")
	if err != nil {
		t.Fatal(err)
	}
	const layout = "2006-01-02 15:04"
	for _, tc := range []struct {
		name, now, clock, want string
	}{
		{"before the scheduled time", "2026-12-10 03:45", "04:00", "2026-12-10 04:00"},
		{"after the scheduled time", "2026-12-10 09:10", "04:00", "2026-12-11 04:00"},
		{"strictly after the previous run", "2026-12-10 04:00", "04:00", "2026-12-11 04:00"},
		{"spring DST", "2026-03-26 04:00", "04:00", "2026-03-27 04:00"},
		{"autumn DST", "2026-10-24 04:00", "04:00", "2026-10-25 04:00"},
		{"custom clock", "2026-12-31 23:30", "22:15", "2027-01-01 22:15"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			now, err := time.ParseInLocation(layout, tc.now, loc)
			if err != nil {
				t.Fatal(err)
			}
			clock, ok := parseRefreshTime(tc.clock)
			if !ok {
				t.Fatalf("invalid test clock %q", tc.clock)
			}
			if got := nextRefresh(now, clock).Format(layout); got != tc.want {
				t.Fatalf("next refresh = %s, want %s", got, tc.want)
			}
		})
	}
}

func TestParseRefreshTime(t *testing.T) {
	for _, invalid := range []string{"4:00", "24:00", "04:60", "04:00:00", "04:00Z", "4"} {
		if _, ok := parseRefreshTime(invalid); ok {
			t.Errorf("accepted invalid clock %q", invalid)
		}
	}
}
