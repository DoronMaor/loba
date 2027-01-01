package transit

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/binary"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestRailSegmentCatalog(t *testing.T) {
	const page = `{"success":true,"result":{"total":2,"records":[{"OBJECTID":"1","ISACTIVE":"פעיל"},{"OBJECTID":"2","ISACTIVE":"לא פעיל"}]}}`
	if err := validateRailSegments([]byte(page)); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{
		"<html>blocked</html>",
		`{"success":true,"result":{"total":2,"records":[{"OBJECTID":"1","ISACTIVE":"פעיל"}]}}`,
		`{"success":true,"result":{"total":1,"records":[{"OBJECTID":"1","ISACTIVE":"unknown"}]}}`,
		`{"success":true,"result":{"total":2,"records":[{"OBJECTID":"1","ISACTIVE":"פעיל"},{"OBJECTID":"1","ISACTIVE":"פעיל"}]}}`,
	} {
		if validateRailSegments([]byte(bad)) == nil {
			t.Fatal("accepted invalid segment catalog")
		}
	}
}

func TestRailArchiveValidation(t *testing.T) {
	archive := func(status string) []byte {
		var buf bytes.Buffer
		w := zip.NewWriter(&buf)
		shp := make([]byte, 188)
		binary.BigEndian.PutUint32(shp, 9994)
		binary.BigEndian.PutUint32(shp[24:], 94)
		binary.LittleEndian.PutUint32(shp[28:], 1000)
		binary.LittleEndian.PutUint32(shp[32:], 3)
		binary.BigEndian.PutUint32(shp[100:], 1)
		binary.BigEndian.PutUint32(shp[104:], 40)
		binary.LittleEndian.PutUint32(shp[108:], 3)
		binary.LittleEndian.PutUint32(shp[144:], 1)
		binary.LittleEndian.PutUint32(shp[148:], 2)
		dbf := make([]byte, 76)
		dbf[0], dbf[4], dbf[8], dbf[10] = 3, 1, 65, 11
		copy(dbf[32:], status)
		for file, data := range map[string][]byte{"layer/RAIL_STRATEGIC.shp": shp, "layer/RAIL_STRATEGIC.dbf": dbf} {
			out, err := w.Create(file)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := out.Write(data); err != nil {
				t.Fatal(err)
			}
		}
		if err := w.Close(); err != nil {
			t.Fatal(err)
		}
		return buf.Bytes()
	}
	good := archive("ISACTIVE")
	if err := validateRailShape(good); err != nil {
		t.Fatal(err)
	}
	for _, bad := range [][]byte{good[:len(good)/2], archive("NAME"), []byte("not a zip")} {
		if validateRailShape(bad) == nil {
			t.Fatal("accepted invalid shape resource")
		}
	}
}

func TestRailSourceRefreshesEveryRun(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/blocked" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		_, _ = w.Write([]byte(r.URL.Path))
	}))
	defer server.Close()
	src := railSource{limit: 4, validate: func([]byte) error { return nil }}
	for _, path := range []string{"/one", "/two", "/blocked", "/oversized"} {
		src.url = server.URL + path
		data, err := fetchRailSource(context.Background(), server.Client(), src)
		if len(path) == 4 {
			if err != nil || string(data) != path {
				t.Fatal("stale or missing response")
			}
		} else if err == nil || data != nil {
			t.Fatal("accepted failed download")
		}
	}
}

func TestDiscoverRailSources(t *testing.T) {
	const catalogJSON = `{
		"success": true,
		"result": {
			"resources": [
				{
					"id": "65c4cc65-1dde-4535-9cd0-28b164dc90fe",
					"name": "RAIL_STRATEGIC_SHP",
					"format": "SHP",
					"url": "https://e.data.gov.il/dataset/d828a2a1/resource/65c4cc65-1dde-4535-9cd0-28b164dc90fe/download/rail_strategic.zip",
					"last_modified": "2021-03-07T14:02:36.476552",
					"datastore_active": false
				},
				{
					"id": "786456ec-3e97-42d7-839b-a2df1020034f",
					"name": "RAIL_STRATEGIC_CSV",
					"format": "CSV",
					"url": "https://e.data.gov.il/dataset/d828a2a1/resource/786456ec-3e97-42d7-839b-a2df1020034f/download/rail_strategic.csv",
					"last_modified": "2021-03-07T14:03:18.040123",
					"datastore_active": true
				},
				{
					"id": "evil-id",
					"name": "RAIL_STRATEGIC_SHP",
					"format": "SHP",
					"url": "https://evil.example/rail.zip",
					"last_modified": "2025-01-01T00:00:00Z",
					"datastore_active": false
				}
			]
		}
	}`
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ok":
			_, _ = w.Write([]byte(catalogJSON))
		case "/empty":
			_, _ = w.Write([]byte(`{"success":true,"result":{"resources":[]}}`))
		case "/fail":
			w.WriteHeader(http.StatusInternalServerError)
		}
	}))
	defer server.Close()

	sources, err := discoverRailSources(context.Background(), server.Client(), server.URL+"/ok")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(sources) != 2 {
		t.Fatalf("expected 2 sources, got %d", len(sources))
	}
	if sources[0].format != "shp_zip" || sources[0].id != "65c4cc65-1dde-4535-9cd0-28b164dc90fe" || sources[0].lastModified == nil {
		t.Fatalf("unexpected shp_zip source: %+v", sources[0])
	}
	wantShapeURL := "https://data.gov.il/dataset/d828a2a1/resource/65c4cc65-1dde-4535-9cd0-28b164dc90fe/download/rail_strategic.zip"
	if sources[0].url != wantShapeURL {
		t.Fatalf("expected public data.gov.il URL %q, got %q", wantShapeURL, sources[0].url)
	}
	if sources[1].format != "segments" || sources[1].id != "786456ec-3e97-42d7-839b-a2df1020034f" || sources[1].lastModified == nil {
		t.Fatalf("unexpected segments source: %+v", sources[1])
	}

	if _, err := discoverRailSources(context.Background(), server.Client(), server.URL+"/empty"); err == nil {
		t.Fatal("expected error for empty catalog")
	}
	if _, err := discoverRailSources(context.Background(), server.Client(), server.URL+"/fail"); err == nil {
		t.Fatal("expected error for failed catalog")
	}
}

func TestShouldFetchRailSource(t *testing.T) {
	t1 := time.Date(2021, 3, 7, 14, 2, 36, 476552000, time.UTC)
	t2 := t1.Add(time.Hour)
	src := railSource{id: "res-1", lastModified: &t1}

	if !shouldFetchRailSource("", nil, src) {
		t.Fatal("expected first fetch to download")
	}
	if !shouldFetchRailSource("res-old", &t1, src) {
		t.Fatal("expected replaced resource ID to download")
	}
	if !shouldFetchRailSource("res-1", nil, src) {
		t.Fatal("expected missing stored timestamp to download")
	}
	if !shouldFetchRailSource("res-1", &t2, src) {
		t.Fatal("expected changed timestamp to download")
	}
	if shouldFetchRailSource("res-1", &t1, src) {
		t.Fatal("expected matching ID and timestamp to skip download")
	}
	if !shouldFetchRailSource("res-1", &t1, railSource{id: "res-1", lastModified: nil}) {
		t.Fatal("expected missing published timestamp to download")
	}
}
