package realtime

import (
	"math"
	"sync"
	"time"
)

type FreshnessState string

const (
	StateLive        FreshnessState = "live"
	StateSimulated   FreshnessState = "simulated"
	StateStale       FreshnessState = "stale"
	StateUnavailable FreshnessState = "unavailable"
)

type VehicleObservation struct {
	VehicleID  string         `json:"vehicleId"`
	OperatorID string         `json:"operatorId"`
	RouteID    string         `json:"routeId"`
	TripID     string         `json:"tripId"`
	Lat        float64        `json:"lat"`
	Lon        float64        `json:"lon"`
	Bearing    float64        `json:"bearing"`
	ObservedAt time.Time      `json:"observedAt"`
	IngestedAt time.Time      `json:"ingestedAt"`
	Source     string         `json:"source"` // siri | simulator
	State      FreshnessState `json:"state"`
}

// Tracker maintains bounded, freshness-aware vehicle snapshots and rejects GPS jumps/out-of-order updates.
type Tracker struct {
	mu          sync.RWMutex
	vehicles    map[string]VehicleObservation
	maxAge      time.Duration
	maxSpeedMPS float64
	maxVehicles int
	maxSkew     time.Duration
}

const defaultMaxVehicles = 20000

func NewTracker(maxAge time.Duration) *Tracker {
	if maxAge <= 0 {
		maxAge = 3 * time.Minute
	}
	return &Tracker{
		vehicles:    make(map[string]VehicleObservation),
		maxAge:      maxAge,
		maxSpeedMPS: 45.0, // ~162 km/h upper bound for Israeli rail/bus plausibility
		maxVehicles: defaultMaxVehicles,
		maxSkew:     2 * time.Minute,
	}
}

// Ingest validates ordering, clock skew, and physical plausibility before updating the snapshot.
func (t *Tracker) Ingest(obs VehicleObservation) bool {
	if obs.VehicleID == "" || math.IsNaN(obs.Lat) || math.IsNaN(obs.Lon) || obs.Lat < -90 || obs.Lat > 90 || obs.Lon < -180 || obs.Lon > 180 {
		return false
	}
	now := time.Now().UTC()
	if obs.ObservedAt.IsZero() || obs.ObservedAt.After(now.Add(t.maxSkew)) {
		return false
	}

	t.mu.Lock()
	defer t.mu.Unlock()

	if prev, exists := t.vehicles[obs.VehicleID]; exists {
		// Reject out-of-order observations.
		if !obs.ObservedAt.After(prev.ObservedAt) {
			return false
		}
		dt := obs.ObservedAt.Sub(prev.ObservedAt).Seconds()
		if dt > 0 {
			dist := haversineMeters(prev.Lat, prev.Lon, obs.Lat, obs.Lon)
			if dist/dt > t.maxSpeedMPS {
				return false
			}
		}
	} else if len(t.vehicles) >= t.maxVehicles {
		cutoff := now.Add(-2 * t.maxAge)
		for id, v := range t.vehicles {
			if v.ObservedAt.Before(cutoff) {
				delete(t.vehicles, id)
			}
		}
		if len(t.vehicles) >= t.maxVehicles {
			return false
		}
	}

	t.vehicles[obs.VehicleID] = obs
	return true
}

// QueryViewport returns vehicles within [west, south, east, north] with freshness labeled at now.
func (t *Tracker) QueryViewport(west, south, east, north float64, now time.Time) []VehicleObservation {
	t.mu.RLock()
	defer t.mu.RUnlock()

	out := make([]VehicleObservation, 0)
	for _, v := range t.vehicles {
		if v.Lon < west || v.Lon > east || v.Lat < south || v.Lat > north {
			continue
		}
		if now.Sub(v.ObservedAt) > t.maxAge {
			v.State = StateStale
		}
		out = append(out, v)
	}
	return out
}

func haversineMeters(lat1, lon1, lat2, lon2 float64) float64 {
	const earthRadius = 6371000.0
	dLat := (lat2 - lat1) * math.Pi / 180
	dLon := (lon2 - lon1) * math.Pi / 180
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*math.Pi/180)*math.Cos(lat2*math.Pi/180)*
			math.Sin(dLon/2)*math.Sin(dLon/2)
	return 2 * earthRadius * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
}
