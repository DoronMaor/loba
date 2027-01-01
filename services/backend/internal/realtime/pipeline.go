package realtime

import (
	"context"
	"log/slog"
	"math/rand/v2"
	"slices"
	"sync/atomic"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
	"github.com/DoronMaor/loba/services/backend/internal/transit"
)

const SnapshotKey = "realtime:gtfs-rt:v1"

type Pipeline struct {
	Poller           *Poller
	Adapter          Adapter
	Source           string
	Mode             FreshnessState
	Interval, MaxAge time.Duration
	Cache            cache.Cache
	Index            *atomic.Pointer[transit.LiveIndex]
	Logger           *slog.Logger
}

func (p *Pipeline) Run(ctx context.Context) {
	timer := time.NewTimer(0)
	defer timer.Stop()
	var batch Batch
	var fetched, ingested time.Time
	var index *transit.LiveIndex
	var snapshot Snapshot
	var tracker *Tracker
	var failures int
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		// Pin one generation before fetching. A new generation takes effect at the next poll.
		pinned := p.Index.Load()
		result, err := p.Poller.Poll(ctx, func(body []byte, at time.Time) error {
			decoded, err := p.Adapter.Decode(body)
			if err != nil {
				return err
			}
			batch, fetched, ingested = decoded, at, time.Now().UTC()
			return nil
		})
		next := p.Interval
		if err != nil {
			failures = min(failures+1, 5)
			next = max(next*time.Duration(1<<failures), result.RetryAfter)
			next += time.Duration(rand.Int64N(int64(next/5) + 1))
			p.Logger.Warn("realtime_poll_failed", "source", p.Source, "reason", err)
		} else {
			failures = 0
			p.Logger.Info("realtime_checked", "source", p.Source, "not_modified", result.Unchanged)
		}
		if pinned != nil && !fetched.IsZero() && (!result.Unchanged && err == nil || index != pinned) {
			if index != pinned {
				tracker = NewTracker(p.MaxAge)
			}
			snapshot = project(batch, pinned, tracker, p.Source, p.Mode, fetched, ingested, p.MaxAge)
			index = pinned
		}
		if snapshot.Version != 0 && err == nil {
			snapshot.CheckedAt = result.CheckedAt
			// A healthy conditional check keeps the snapshot available, but never renews the source timestamps.
			p.Cache.SetJSON(ctx, SnapshotKey, snapshot, max(3*p.Interval, p.MaxAge))
		}
		timer.Reset(next)
	}
}

func project(batch Batch, i *transit.LiveIndex, tracker *Tracker, source string, mode FreshnessState, fetched, ingested time.Time, maxAge time.Duration) Snapshot {
	s := Snapshot{Version: i.Version, Source: source, Mode: mode, FetchedAt: fetched, IngestedAt: ingested, MaxAge: maxAge, Vehicles: []VehicleObservation{}, Alerts: []Alert{}, TripUpdates: []TripUpdate{}}
	selected := make(map[string]string, len(batch.Observations))
	for _, v := range batch.Observations {
		trip := i.Trips[v.Selector.Trip]
		if !matches(i, trip, v.Selector) {
			continue
		}
		v.RouteID, v.TripID, v.OperatorID = trip.Route, trip.ID, trip.Agency
		v.IngestedAt, v.State = ingested, mode
		selected[v.VehicleID] = trip.ID
		tracker.Ingest(v.VehicleObservation)
	}
	positions := tracker.QueryViewport(-180, -90, 180, 90, ingested)
	// Full snapshots remove missing entities immediately. Preserve the last valid position
	// for entities that are still present but sent a rejected observation.
	for _, v := range positions {
		if selected[v.VehicleID] == v.TripID {
			s.Vehicles = append(s.Vehicles, v)
		}
	}
	for _, u := range batch.Updates {
		trip := i.Trips[u.Selector.Trip]
		if !matches(i, trip, u.Selector) {
			continue
		}
		u.Selector.Route, u.Selector.Agency = trip.Route, trip.Agency
		u.Stops = resolveStopUpdates(trip, u.Stops)
		s.TripUpdates = append(s.TripUpdates, u)
	}
	for _, a := range batch.Alerts {
		s.Alerts = append(s.Alerts, resolveAlert(i, a))
	}
	return s
}

func resolveStopUpdates(trip *transit.LiveTrip, updates []StopUpdate) []StopUpdate {
	resolved := make([]StopUpdate, 0, len(updates))
	for _, update := range updates {
		if update.Stop == "" && update.Sequence != nil {
			for stop, sequences := range trip.Stops {
				if slices.Contains(sequences, int(*update.Sequence)) {
					update.Stop = stop
					break
				}
			}
		}
		sequences := trip.Stops[update.Stop]
		if update.Sequence == nil {
			if len(sequences) != 1 {
				continue
			}
			sequence := uint32(sequences[0])
			update.Sequence = &sequence
		} else if !slices.Contains(sequences, int(*update.Sequence)) {
			continue
		}
		resolved = append(resolved, update)
	}
	return resolved
}

func ReadSnapshot(ctx context.Context, c cache.Cache, version int64) (Snapshot, bool) {
	var s Snapshot
	if version == 0 || c == nil || !c.GetJSON(ctx, SnapshotKey, &s) || s.Version != version {
		return Snapshot{}, false
	}
	return s, true
}

func (s Snapshot) Viewport(west, south, east, north float64, now time.Time) []VehicleObservation {
	result := []VehicleObservation{}
	for _, v := range s.Vehicles {
		if now.Sub(v.ObservedAt) <= s.MaxAge && v.Lon >= west && v.Lon <= east && v.Lat >= south && v.Lat <= north {
			result = append(result, v)
		}
	}
	return result
}

func (s Snapshot) ActiveAlerts(now time.Time) []Alert {
	result := []Alert{}
	for _, a := range s.Alerts {
		active := len(a.Periods) == 0
		for _, p := range a.Periods {
			active = active || (p.Start == nil || !now.Before(*p.Start)) && (p.End == nil || now.Before(*p.End))
		}
		if active {
			result = append(result, a)
		}
	}
	return result
}
