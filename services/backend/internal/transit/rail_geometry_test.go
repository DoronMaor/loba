package transit

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"math"
	"testing"
)

func buildTestRailZip(t *testing.T, statuses []string, lines [][]railPoint) []byte {
	t.Helper()
	var shp bytes.Buffer
	shp.Write(make([]byte, 100))
	binary.BigEndian.PutUint32(shp.Bytes()[0:4], 9994)
	binary.LittleEndian.PutUint32(shp.Bytes()[28:32], 1000)
	binary.LittleEndian.PutUint32(shp.Bytes()[32:36], 3)

	for i, line := range lines {
		recLen := 44 + 4 + len(line)*16
		var hdr [8]byte
		binary.BigEndian.PutUint32(hdr[0:4], uint32(i+1))
		binary.BigEndian.PutUint32(hdr[4:8], uint32(recLen/2))
		shp.Write(hdr[:])

		rec := make([]byte, recLen)
		binary.LittleEndian.PutUint32(rec[0:4], 3)
		binary.LittleEndian.PutUint32(rec[36:40], 1)
		binary.LittleEndian.PutUint32(rec[40:44], uint32(len(line)))
		binary.LittleEndian.PutUint32(rec[44:48], 0)
		for j, pt := range line {
			off := 48 + j*16
			binary.LittleEndian.PutUint64(rec[off:off+8], math.Float64bits(pt.x))
			binary.LittleEndian.PutUint64(rec[off+8:off+16], math.Float64bits(pt.y))
		}
		shp.Write(rec)
	}
	binary.BigEndian.PutUint32(shp.Bytes()[24:28], uint32(shp.Len()/2))

	const statusFieldLen = 32
	hdrLen := 65
	recLen := 1 + statusFieldLen
	dbf := make([]byte, hdrLen+len(statuses)*recLen)
	dbf[0] = 3
	binary.LittleEndian.PutUint32(dbf[4:8], uint32(len(statuses)))
	binary.LittleEndian.PutUint16(dbf[8:10], uint16(hdrLen))
	binary.LittleEndian.PutUint16(dbf[10:12], uint16(recLen))
	copy(dbf[32:], "ISACTIVE")
	dbf[43] = 'C'
	dbf[48] = statusFieldLen
	dbf[64] = 0x0D
	for i, s := range statuses {
		base := hdrLen + i*recLen
		dbf[base] = ' '
		copy(dbf[base+1:base+recLen], s)
	}

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, body := range map[string][]byte{"RAIL_STRATEGIC.shp": shp.Bytes(), "RAIL_STRATEGIC.dbf": dbf} {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write(body); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestParseActiveRailPolylinesFiltersInactive(t *testing.T) {
	zipBytes := buildTestRailZip(t,
		[]string{"פעיל", "לא פעיל", "פעיל"},
		[][]railPoint{
			{{180000, 660000}, {180500, 660000}},
			{{190000, 670000}, {190500, 670000}},
			{{180500, 660000}, {181000, 660000}},
		},
	)
	polys, err := parseActiveRailPolylines(zipBytes)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(polys) != 2 {
		t.Fatalf("expected 2 active polylines, got %d", len(polys))
	}
	if polys[0][0].x != 180000 || polys[1][1].x != 181000 {
		t.Fatalf("unexpected polyline coordinates: %+v", polys)
	}
}

func TestRailGraphRoutesAcrossSegmentsAndBridgesSmallGap(t *testing.T) {
	polys := [][]railPoint{
		{{0, 0}, {500, 0}, {1000, 0}},
		{{1050, 0}, {1500, 0}, {2000, 0}},
	}
	wgs := [][][2]float64{
		{{34.80, 32.00}, {34.81, 32.00}, {34.82, 32.00}},
		{{34.821, 32.00}, {34.83, 32.00}, {34.84, 32.00}},
	}
	g := buildRailGraph("test-sha", polys, wgs)
	shape := g.routeBetweenStops([]railPoint{{0, 10}, {1000, 0}, {2000, -10}})
	if len(shape) != 6 {
		t.Fatalf("expected 6 points along routed rail path, got %d: %v", len(shape), shape)
	}
	if shape[0] != [2]float64{34.80, 32.00} || shape[len(shape)-1] != [2]float64{34.84, 32.00} {
		t.Fatalf("unexpected start/end points: %v", shape)
	}
	// Stop far outside snap threshold returns nil instead of a fabricated line.
	if got := g.routeBetweenStops([]railPoint{{0, 0}, {50000, 50000}}); got != nil {
		t.Fatalf("expected nil for unreachable stop, got %v", got)
	}
}
