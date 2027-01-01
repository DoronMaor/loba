package transit

import (
	"archive/zip"
	"bytes"
	"container/heap"
	"context"
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"path"
	"strings"

	"github.com/jackc/pgx/v5"
)

const (
	railActiveStatusUTF8 = "פעיל"
	railSnapGridMeters   = 5.0
	railBridgeGapMeters  = 350.0
	railMaxStopSnapM     = 1500.0
)

type railPoint struct {
	x, y float64
}

type railNode struct {
	x, y     float64
	lon, lat float64
}

type railEdge struct {
	to     int
	weight float64
}

type railGraph struct {
	sha256 string
	nodes  []railNode
	adj    [][]railEdge
}

// parseActiveRailPolylines reads RAIL_STRATEGIC.shp/.dbf from the stored zip and
// returns polylines (EPSG:2039 meters) for non-deleted records marked פעיל.
func parseActiveRailPolylines(zipBytes []byte) ([][]railPoint, error) {
	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		return nil, fmt.Errorf("open rail shape zip: %w", err)
	}
	var shpData, dbfData []byte
	for _, f := range zr.File {
		name := strings.ToLower(path.Base(strings.ReplaceAll(f.Name, "\\", "/")))
		if name != "rail_strategic.shp" && name != "rail_strategic.dbf" {
			continue
		}
		if f.UncompressedSize64 > 64<<20 {
			return nil, fmt.Errorf("oversized rail shape member %s", name)
		}
		rc, err := f.Open()
		if err != nil {
			return nil, err
		}
		body, err := io.ReadAll(io.LimitReader(rc, (64<<20)+1))
		rc.Close()
		if err != nil || len(body) > 64<<20 {
			return nil, fmt.Errorf("corrupt rail shape member %s", name)
		}
		if strings.HasSuffix(name, ".shp") {
			shpData = body
		} else {
			dbfData = body
		}
	}
	if len(shpData) <= 100 || len(dbfData) < 65 {
		return nil, fmt.Errorf("missing rail shapefile or attribute table")
	}

	activeFlags, err := parseDBFActiveFlags(dbfData)
	if err != nil {
		return nil, err
	}

	pos := 100
	recIdx := 0
	var polylines [][]railPoint
	for pos+8 <= len(shpData) {
		contentLen := int(binary.BigEndian.Uint32(shpData[pos+4:pos+8])) * 2
		pos += 8
		if contentLen < 4 || pos+contentLen > len(shpData) {
			return nil, fmt.Errorf("truncated shapefile record %d", recIdx)
		}
		rec := shpData[pos : pos+contentLen]
		pos += contentLen

		isActive := recIdx < len(activeFlags) && activeFlags[recIdx]
		recIdx++
		if !isActive {
			continue
		}
		shapeType := binary.LittleEndian.Uint32(rec[0:4])
		if shapeType == 0 {
			continue
		}
		if shapeType != 3 && shapeType != 13 && shapeType != 23 {
			return nil, fmt.Errorf("unsupported shape type %d", shapeType)
		}
		if len(rec) < 44 {
			return nil, fmt.Errorf("truncated polyline record %d", recIdx-1)
		}
		numParts := int(binary.LittleEndian.Uint32(rec[36:40]))
		numPoints := int(binary.LittleEndian.Uint32(rec[40:44]))
		partsOffset := 44
		ptsOffset := partsOffset + numParts*4
		if numParts <= 0 || numPoints < 2 || ptsOffset+numPoints*16 > len(rec) {
			continue
		}
		partStarts := make([]int, numParts)
		for p := 0; p < numParts; p++ {
			partStarts[p] = int(binary.LittleEndian.Uint32(rec[partsOffset+p*4 : partsOffset+(p+1)*4]))
		}
		for p := 0; p < numParts; p++ {
			start := partStarts[p]
			end := numPoints
			if p+1 < numParts {
				end = partStarts[p+1]
			}
			if start < 0 || end > numPoints || end-start < 2 {
				continue
			}
			pts := make([]railPoint, 0, end-start)
			for i := start; i < end; i++ {
				off := ptsOffset + i*16
				x := math.Float64frombits(binary.LittleEndian.Uint64(rec[off : off+8]))
				y := math.Float64frombits(binary.LittleEndian.Uint64(rec[off+8 : off+16]))
				if !math.IsNaN(x) && !math.IsNaN(y) {
					pts = append(pts, railPoint{x: x, y: y})
				}
			}
			if len(pts) >= 2 {
				polylines = append(polylines, pts)
			}
		}
	}
	if len(polylines) == 0 {
		return nil, fmt.Errorf("no active rail polylines found")
	}
	return polylines, nil
}

func parseDBFActiveFlags(dbf []byte) ([]bool, error) {
	numRec := int(binary.LittleEndian.Uint32(dbf[4:8]))
	hdrLen := int(binary.LittleEndian.Uint16(dbf[8:10]))
	recLen := int(binary.LittleEndian.Uint16(dbf[10:12]))
	if numRec <= 0 || hdrLen < 65 || recLen <= 1 || hdrLen+numRec*recLen > len(dbf) {
		return nil, fmt.Errorf("invalid DBF header")
	}

	fieldOff := 1
	statusOff, statusLen := -1, 0
	for pos := 32; pos+32 <= hdrLen && dbf[pos] != 0x0D; pos += 32 {
		rawName := dbf[pos : pos+11]
		if nul := bytes.IndexByte(rawName, 0); nul >= 0 {
			rawName = rawName[:nul]
		}
		flen := int(dbf[pos+16])
		if strings.EqualFold(strings.TrimSpace(string(rawName)), "ISACTIVE") {
			statusOff = fieldOff
			statusLen = flen
		}
		fieldOff += flen
	}
	if statusOff < 0 || statusLen <= 0 || statusOff+statusLen > recLen {
		return nil, fmt.Errorf("missing ISACTIVE field in DBF")
	}

	flags := make([]bool, numRec)
	for i := 0; i < numRec; i++ {
		rec := dbf[hdrLen+i*recLen : hdrLen+(i+1)*recLen]
		if rec[0] == '*' {
			continue
		}
		val := strings.Trim(string(rec[statusOff:statusOff+statusLen]), " \x00")
		flags[i] = val == railActiveStatusUTF8
	}
	return flags, nil
}

type gridKey struct{ gx, gy int64 }

func buildRailGraph(sha string, polylines [][]railPoint, wgs84 [][][2]float64) *railGraph {
	g := &railGraph{sha256: sha}
	nodeByKey := make(map[gridKey]int, 16384)
	endpoints := make([]int, 0, len(polylines)*2)

	addNode := func(pt railPoint, ll [2]float64) int {
		k := gridKey{
			gx: int64(math.Round(pt.x / railSnapGridMeters)),
			gy: int64(math.Round(pt.y / railSnapGridMeters)),
		}
		if id, ok := nodeByKey[k]; ok {
			return id
		}
		id := len(g.nodes)
		g.nodes = append(g.nodes, railNode{x: pt.x, y: pt.y, lon: ll[0], lat: ll[1]})
		g.adj = append(g.adj, nil)
		nodeByKey[k] = id
		return id
	}

	addEdge := func(u, v int, w float64) {
		if u == v {
			return
		}
		for _, e := range g.adj[u] {
			if e.to == v {
				return
			}
		}
		g.adj[u] = append(g.adj[u], railEdge{to: v, weight: w})
		g.adj[v] = append(g.adj[v], railEdge{to: u, weight: w})
	}

	for pi, line := range polylines {
		prev := -1
		for i, pt := range line {
			id := addNode(pt, wgs84[pi][i])
			if i == 0 || i == len(line)-1 {
				endpoints = append(endpoints, id)
			}
			if prev >= 0 && prev != id {
				w := math.Hypot(g.nodes[id].x-g.nodes[prev].x, g.nodes[id].y-g.nodes[prev].y)
				addEdge(prev, id, w)
			}
			prev = id
		}
	}

	// Bridge small endpoint gaps (e.g. station throats) to connect nearby components.
	comp := g.components()
	for i := 0; i < len(endpoints); i++ {
		u := endpoints[i]
		bestV, bestD := -1, railBridgeGapMeters
		for j := 0; j < len(g.nodes); j++ {
			if comp[u] == comp[j] {
				continue
			}
			d := math.Hypot(g.nodes[u].x-g.nodes[j].x, g.nodes[u].y-g.nodes[j].y)
			if d <= bestD {
				bestD = d
				bestV = j
			}
		}
		if bestV >= 0 {
			addEdge(u, bestV, bestD)
			oldC, newC := comp[bestV], comp[u]
			for k := range comp {
				if comp[k] == oldC {
					comp[k] = newC
				}
			}
		}
	}

	return g
}

func (g *railGraph) components() []int {
	comp := make([]int, len(g.nodes))
	for i := range comp {
		comp[i] = -1
	}
	cid := 0
	queue := make([]int, 0, 256)
	for start := range g.nodes {
		if comp[start] >= 0 {
			continue
		}
		comp[start] = cid
		queue = append(queue[:0], start)
		for head := 0; head < len(queue); head++ {
			u := queue[head]
			for _, e := range g.adj[u] {
				if comp[e.to] < 0 {
					comp[e.to] = cid
					queue = append(queue, e.to)
				}
			}
		}
		cid++
	}
	return comp
}

func (g *railGraph) snapNode(pt railPoint) int {
	best, bestD := -1, railMaxStopSnapM
	for i, n := range g.nodes {
		d := math.Hypot(n.x-pt.x, n.y-pt.y)
		if d <= bestD {
			bestD = d
			best = i
		}
	}
	return best
}

type pqItem struct {
	node int
	dist float64
}

type dijkstraPQ []pqItem

func (pq dijkstraPQ) Len() int           { return len(pq) }
func (pq dijkstraPQ) Less(i, j int) bool { return pq[i].dist < pq[j].dist }
func (pq dijkstraPQ) Swap(i, j int)      { pq[i], pq[j] = pq[j], pq[i] }
func (pq *dijkstraPQ) Push(x any)        { *pq = append(*pq, x.(pqItem)) }
func (pq *dijkstraPQ) Pop() any {
	old := *pq
	n := len(old)
	item := old[n-1]
	*pq = old[:n-1]
	return item
}

func (g *railGraph) shortestPath(src, dst int) []int {
	if src == dst {
		return []int{src}
	}
	dist := make([]float64, len(g.nodes))
	prev := make([]int, len(g.nodes))
	for i := range dist {
		dist[i] = math.Inf(1)
		prev[i] = -1
	}
	dist[src] = 0
	pq := &dijkstraPQ{{node: src, dist: 0}}
	heap.Init(pq)

	for pq.Len() > 0 {
		cur := heap.Pop(pq).(pqItem)
		if cur.dist > dist[cur.node] {
			continue
		}
		if cur.node == dst {
			break
		}
		for _, e := range g.adj[cur.node] {
			nd := cur.dist + e.weight
			if nd < dist[e.to] {
				dist[e.to] = nd
				prev[e.to] = cur.node
				heap.Push(pq, pqItem{node: e.to, dist: nd})
			}
		}
	}
	if prev[dst] < 0 {
		return nil
	}
	var path []int
	for cur := dst; cur >= 0; cur = prev[cur] {
		path = append(path, cur)
	}
	for i, j := 0, len(path)-1; i < j; i, j = i+1, j-1 {
		path[i], path[j] = path[j], path[i]
	}
	return path
}

func (g *railGraph) routeBetweenStops(stops []railPoint) [][2]float64 {
	if len(stops) < 2 || len(g.nodes) == 0 {
		return nil
	}
	snapped := make([]int, len(stops))
	for i, st := range stops {
		node := g.snapNode(st)
		if node < 0 {
			return nil
		}
		snapped[i] = node
	}

	var out [][2]float64
	for i := 0; i < len(snapped)-1; i++ {
		seg := g.shortestPath(snapped[i], snapped[i+1])
		if len(seg) == 0 {
			return nil
		}
		start := 0
		if len(out) > 0 {
			start = 1
		}
		for _, idx := range seg[start:] {
			n := g.nodes[idx]
			out = append(out, [2]float64{n.lon, n.lat})
		}
	}
	if len(out) < 2 {
		return nil
	}
	return out
}

func (s *Store) loadRailGraph(ctx context.Context) (*railGraph, error) {
	var sha string
	err := s.pool.QueryRow(ctx, `SELECT sha256 FROM rail_strategic_sources WHERE format = 'shp_zip'`).Scan(&sha)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}

	s.railGraphMu.Lock()
	if s.railGraph != nil && s.railGraph.sha256 == sha {
		cached := s.railGraph
		s.railGraphMu.Unlock()
		return cached, nil
	}
	s.railGraphMu.Unlock()

	var payload []byte
	if err := s.pool.QueryRow(ctx, `SELECT payload FROM rail_strategic_sources WHERE format = 'shp_zip'`).Scan(&payload); err != nil {
		return nil, err
	}
	polylines, err := parseActiveRailPolylines(payload)
	if err != nil {
		return nil, err
	}

	totalPts := 0
	for _, line := range polylines {
		totalPts += len(line)
	}
	xs := make([]float64, 0, totalPts)
	ys := make([]float64, 0, totalPts)
	for _, line := range polylines {
		for _, pt := range line {
			xs = append(xs, pt.x)
			ys = append(ys, pt.y)
		}
	}

	rows, err := s.pool.Query(ctx, `
		SELECT ST_X(p), ST_Y(p)
		FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS t(x, y, ord)
		CROSS JOIN LATERAL (SELECT ST_Transform(ST_SetSRID(ST_MakePoint(t.x, t.y), 2039), 4326) AS p) g
		ORDER BY t.ord
	`, xs, ys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	wgs84 := make([][][2]float64, len(polylines))
	pi, idx := 0, 0
	for rows.Next() {
		var lon, lat float64
		if err := rows.Scan(&lon, &lat); err != nil {
			return nil, err
		}
		for pi < len(polylines) && idx >= len(polylines[pi]) {
			pi++
			idx = 0
		}
		if pi < len(polylines) {
			if wgs84[pi] == nil {
				wgs84[pi] = make([][2]float64, len(polylines[pi]))
			}
			wgs84[pi][idx] = [2]float64{lon, lat}
			idx++
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	g := buildRailGraph(sha, polylines, wgs84)
	s.railGraphMu.Lock()
	s.railGraph = g
	s.railGraphMu.Unlock()
	return g, nil
}

func (s *Store) reconstructRailShape(ctx context.Context, stops []Stop) ([][2]float64, error) {
	if len(stops) < 2 {
		return nil, nil
	}
	g, err := s.loadRailGraph(ctx)
	if err != nil || g == nil {
		return nil, err
	}

	lons := make([]float64, len(stops))
	lats := make([]float64, len(stops))
	for i, st := range stops {
		lons[i] = st.Lon
		lats[i] = st.Lat
	}
	rows, err := s.pool.Query(ctx, `
		SELECT ST_X(p), ST_Y(p)
		FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS t(lon, lat, ord)
		CROSS JOIN LATERAL (SELECT ST_Transform(ST_SetSRID(ST_MakePoint(t.lon, t.lat), 4326), 2039) AS p) g
		ORDER BY t.ord
	`, lons, lats)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	pts := make([]railPoint, 0, len(stops))
	for rows.Next() {
		var p railPoint
		if err := rows.Scan(&p.x, &p.y); err != nil {
			return nil, err
		}
		pts = append(pts, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return g.routeBetweenStops(pts), nil
}
