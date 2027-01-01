package transit

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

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

func TestParseGTFSTimeRejectsSignedAndMalformed(t *testing.T) {
	for _, raw := range []string{"", "8:00", "+1:00:00", "-0:05:00", "08:+5:00", "08:60:00", "08:00:60", "48:00:00"} {
		if _, err := ParseGTFSTime(raw); err == nil {
			t.Errorf("expected error for %q", raw)
		}
	}
}

func TestDatasetValidateRejectsNaNCoordinates(t *testing.T) {
	ds := &Dataset{
		Version: "test-v1",
		Stops:   map[string]Stop{"s1": {ID: "s1", Name: "תחנה", Lat: math.NaN(), Lon: 34.78}},
		Routes:  map[string]Route{"r1": {ID: "r1", ShortName: "51", Mode: ModeBus}},
		Trips:   map[string]Trip{"t1": {ID: "t1", RouteID: "r1"}},
	}
	if err := ds.Validate(); err == nil {
		t.Fatalf("expected validation error for NaN latitude")
	}
}

func TestOpenCSVStripsBOMAndWhitespace(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("stops.txt")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte("\ufeff stop_id , \ufeffstop_name \n1,Central\n")); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	_, rc, idx, err := openCSV(zr.File[0])
	if err != nil {
		t.Fatal(err)
	}
	defer rc.Close()
	if idx["stop_id"] != 0 || idx["stop_name"] != 1 {
		t.Fatalf("unexpected header index map: %#v", idx)
	}
}

func TestChecksumPrefixHandlesShortStrings(t *testing.T) {
	if got := checksumPrefix("", 8); got != "" {
		t.Fatalf("got %q, want empty", got)
	}
	if got := checksumPrefix("abc", 8); got != "abc" {
		t.Fatalf("got %q, want abc", got)
	}
	if got := checksumPrefix("0123456789abcdef", 8); got != "01234567" {
		t.Fatalf("got %q, want 01234567", got)
	}
}

func TestScheduleParsersEdgeCases(t *testing.T) {
	mapRow := func(m map[string]string) func(string) string {
		return func(k string) string { return m[k] }
	}
	if vals, err := stopTimeValues(mapRow(map[string]string{"trip_id": "t1", "stop_id": "s1", "stop_sequence": "1"})); err != nil || vals != nil {
		t.Fatalf("expected untimed stop to be skipped, got %v, %v", vals, err)
	}
	if _, err := stopTimeValues(mapRow(map[string]string{"trip_id": "t1", "stop_id": "s1", "stop_sequence": "1", "arrival_time": "08:00:00", "pickup_type": "4"})); err == nil {
		t.Fatalf("expected invalid pickup_type error")
	}
	if _, err := tripValues(mapRow(map[string]string{"trip_id": "t1", "route_id": "r1", "service_id": "sv1", "direction_id": "2"})); err == nil {
		t.Fatalf("expected invalid direction_id error")
	}
	if _, err := calendarValues(mapRow(map[string]string{"service_id": "sv1", "monday": "1", "tuesday": "0", "wednesday": "0", "thursday": "0", "friday": "0", "saturday": "0", "sunday": "0", "start_date": "20261225", "end_date": "20261224"})); err == nil {
		t.Fatalf("expected error for end_date before start_date")
	}
	if _, err := exceptionValues(mapRow(map[string]string{"service_id": "sv1", "date": "20261225", "exception_type": "3"})); err == nil {
		t.Fatalf("expected invalid exception_type error")
	}
	if _, err := shapeValues(mapRow(map[string]string{"shape_id": "sh1", "shape_pt_sequence": "1", "shape_pt_lon": "NaN", "shape_pt_lat": "32.0"})); err == nil {
		t.Fatalf("expected NaN shape point error")
	}
}

type fakeCache map[string][]byte

func (f fakeCache) GetJSON(_ context.Context, key string, dst any) bool {
	raw, ok := f[key]
	if !ok {
		return false
	}
	return json.Unmarshal(raw, dst) == nil
}

func (f fakeCache) SetJSON(_ context.Context, key string, val any, _ time.Duration) {
	raw, err := json.Marshal(val)
	if err == nil {
		f[key] = raw
	}
}

func TestStoreRailStationModesReadsFromCache(t *testing.T) {
	fc := fakeCache{}
	fc.SetJSON(context.Background(), "gtfs:42:rail_modes", map[string]Mode{"100": ModeRail}, time.Minute)
	s := NewStore(nil).WithCache(fc)
	got, err := s.railStationModes(context.Background(), 42)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got["100"] != ModeRail {
		t.Fatalf("expected rail mode from cache, got %#v", got)
	}
}

func TestDeparturesCacheKeyScopingAndBucketing(t *testing.T) {
	t1 := time.Date(2026, 12, 25, 10, 0, 10, 0, time.UTC)
	t2 := time.Date(2026, 12, 25, 10, 0, 50, 0, time.UTC)
	t3 := time.Date(2026, 12, 25, 10, 1, 5, 0, time.UTC)
	dir0 := 0
	dir1 := 1
	none := DepartureFilter{}
	r51 := DepartureFilter{RouteID: "51"}
	r51d0 := DepartureFilter{RouteID: "51", DirectionID: &dir0}
	r51d1 := DepartureFilter{RouteID: "51", DirectionID: &dir1}

	if departuresCacheKey(7, "s1", "", t1, none) != departuresCacheKey(7, "s1", "", t2, none) {
		t.Fatalf("expected same 1-minute bucket key")
	}
	if departuresCacheKey(7, "s1", "", t1, none) == departuresCacheKey(7, "s1", "", t3, none) {
		t.Fatalf("expected different bucket key across minutes")
	}
	if departuresCacheKey(7, "s1", "", t1, none) == departuresCacheKey(8, "s1", "", t1, none) {
		t.Fatalf("expected different key across dataset versions")
	}
	if departuresCacheKey(7, "s1", "", t1, none) == departuresCacheKey(7, "s1", "", t1, r51) {
		t.Fatalf("expected different key when routeId filter is set")
	}
	if departuresCacheKey(7, "s1", "", t1, r51d0) == departuresCacheKey(7, "s1", "", t1, r51d1) {
		t.Fatalf("expected different key for different directionId filters")
	}
	if got := departuresCacheKey(7, "s1", "2026-12-26", t1, r51d0); got != "gtfs:7:departures:v3:s1:51:0:2026-12-26" {
		t.Fatalf("unexpected dated key: %s", got)
	}
}

func TestGTFSLastModifiedCheck(t *testing.T) {
	t1 := time.Date(2026, 12, 29, 17, 44, 12, 0, time.UTC)
	t2 := t1.Add(time.Minute)

	if shouldDownloadGTFS(&t1, &t1) {
		t.Fatal("expected identical Last-Modified to skip download")
	}
	if !shouldDownloadGTFS(&t2, &t1) {
		t.Fatal("expected newer Last-Modified to trigger download")
	}
	if !shouldDownloadGTFS(nil, &t1) || !shouldDownloadGTFS(&t1, nil) {
		t.Fatal("expected missing Last-Modified to trigger download")
	}

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodHead {
			t.Errorf("expected HEAD request, got %s", r.Method)
		}
		switch r.URL.Path {
		case "/ok":
			w.Header().Set("Last-Modified", t1.Format(http.TimeFormat))
			w.WriteHeader(http.StatusOK)
		case "/missing":
			w.WriteHeader(http.StatusOK)
		case "/bad":
			w.Header().Set("Last-Modified", "not-a-date")
			w.WriteHeader(http.StatusOK)
		default:
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
	}))
	defer server.Close()

	got, err := headGTFSLastModified(context.Background(), server.Client(), server.URL+"/ok")
	if err != nil || got == nil || !got.Equal(t1) {
		t.Fatalf("expected parsed Last-Modified %v, got %v (err=%v)", t1, got, err)
	}
	if got, err := headGTFSLastModified(context.Background(), server.Client(), server.URL+"/missing"); err != nil || got != nil {
		t.Fatalf("expected nil header with nil err, got %v (err=%v)", got, err)
	}
	if got, err := headGTFSLastModified(context.Background(), server.Client(), server.URL+"/bad"); err != nil || got != nil {
		t.Fatalf("expected unparseable header to return nil, got %v (err=%v)", got, err)
	}
	if _, err := headGTFSLastModified(context.Background(), server.Client(), server.URL+"/unsupported"); err == nil {
		t.Fatal("expected error for non-200 HEAD response")
	}
}
