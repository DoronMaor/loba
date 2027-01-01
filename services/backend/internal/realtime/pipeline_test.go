package realtime

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/transit"
	gtfs "github.com/MobilityData/gtfs-realtime-bindings/golang/gtfs"
	"google.golang.org/protobuf/proto"
)

type testSnapshotCache chan Snapshot

func (c testSnapshotCache) GetJSON(context.Context, string, any) bool { return false }
func (c testSnapshotCache) SetJSON(ctx context.Context, _ string, value any, _ time.Duration) {
	select {
	case c <- value.(Snapshot):
	case <-ctx.Done():
	}
}

type countingAdapter struct {
	Adapter
	calls atomic.Int32
}

func (a *countingAdapter) Decode(body []byte) (Batch, error) {
	a.calls.Add(1)
	return a.Adapter.Decode(body)
}

func TestWorkerReprojectsOn304WithoutRenewingVehicle(t *testing.T) {
	observed := time.Now().UTC().Truncate(time.Second)
	body, err := proto.Marshal(&gtfs.FeedMessage{
		Header: &gtfs.FeedHeader{GtfsRealtimeVersion: proto.String("2.0")},
		Entity: []*gtfs.FeedEntity{
			{Id: proto.String("vehicle"), Vehicle: &gtfs.VehiclePosition{
				Position:  &gtfs.Position{Latitude: proto.Float32(32), Longitude: proto.Float32(34)},
				Timestamp: proto.Uint64(uint64(observed.Unix())), Trip: &gtfs.TripDescriptor{TripId: proto.String("trip")},
			}},
			{Id: proto.String("alert"), Alert: &gtfs.Alert{InformedEntity: []*gtfs.EntitySelector{{RouteId: proto.String("route")}}}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("If-None-Match") == `"fixture"` {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		w.Header().Set("ETag", `"fixture"`)
		_, _ = w.Write(body)
	}))
	defer server.Close()
	buildIndex := func(version int64, stop string) *transit.LiveIndex {
		trip := &transit.LiveTrip{ID: "trip", Route: "route", Stops: map[string][]int{stop: {1}}}
		return &transit.LiveIndex{Version: version, Trips: map[string]*transit.LiveTrip{"trip": trip}, ByRoute: map[string][]*transit.LiveTrip{"route": {trip}}}
	}
	var index atomic.Pointer[transit.LiveIndex]
	index.Store(buildIndex(1, "old"))
	written := make(testSnapshotCache)
	adapter := &countingAdapter{Adapter: GTFSRealtime{Source: "fixture"}}
	p := Pipeline{Poller: &Poller{Client: server.Client(), URL: server.URL}, Adapter: adapter, Source: "fixture",
		Mode: StateSimulated, Interval: 10 * time.Millisecond, MaxAge: time.Minute, Cache: written, Index: &index, Logger: slog.New(slog.NewTextHandler(io.Discard, nil))}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	done := make(chan struct{})
	go func() { defer close(done); p.Run(ctx) }()
	defer func() { cancel(); <-done }()
	receive := func() Snapshot {
		select {
		case result := <-written:
			return result
		case <-ctx.Done():
			t.Fatal("worker did not publish")
			return Snapshot{}
		}
	}
	first := receive()
	if first.Version != 1 || len(first.Alerts) != 1 || len(first.Vehicles) != 1 || first.Alerts[0].Stops[0] != "old" {
		t.Fatalf("bad initial snapshot: %+v", first)
	}
	index.Store(buildIndex(2, "new"))
	next := receive()
	for next.Version != 2 {
		next = receive()
	}
	if adapter.calls.Load() != 1 || !next.CheckedAt.After(first.CheckedAt) || !next.FetchedAt.Equal(first.FetchedAt) ||
		len(next.Vehicles) != 1 || !next.Vehicles[0].ObservedAt.Equal(observed) || next.Alerts[0].Stops[0] != "new" {
		t.Fatalf("bad conditional snapshot: %+v, decodes=%d", next, adapter.calls.Load())
	}
	if len(next.Viewport(-180, -90, 180, 90, observed.Add(2*time.Minute))) != 0 {
		t.Fatal("304 extended vehicle freshness")
	}
}
