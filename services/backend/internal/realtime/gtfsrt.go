package realtime

import (
	"errors"
	"math"
	"slices"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/transit"
	gtfs "github.com/MobilityData/gtfs-realtime-bindings/golang/gtfs"
	"google.golang.org/protobuf/proto"
)

type Selector struct {
	Agency      string  `json:"agencyId,omitempty"`
	Route       string  `json:"routeId,omitempty"`
	Trip        string  `json:"tripId,omitempty"`
	Stop        string  `json:"stopId,omitempty"`
	ServiceDate string  `json:"serviceDate,omitempty"`
	StartTime   string  `json:"startTime,omitempty"`
	Direction   *uint32 `json:"directionId,omitempty"`
	RouteType   *int32  `json:"routeType,omitempty"`
}
type Period struct {
	Start *time.Time `json:"start,omitempty"`
	End   *time.Time `json:"end,omitempty"`
}
type Translation struct {
	Language string `json:"language,omitempty"`
	Text     string `json:"text"`
}
type Alert struct {
	ID          string        `json:"id"`
	Selectors   []Selector    `json:"selectors,omitempty"`
	Periods     []Period      `json:"periods,omitempty"`
	Title       []Translation `json:"title,omitempty"`
	Description []Translation `json:"description,omitempty"`
	Trips       []string      `json:"tripIds,omitempty"`
	Stops       []string      `json:"stopIds,omitempty"`
	Scope       string        `json:"scope"`
}
type StopUpdate struct {
	Stop                         string
	Sequence                     *uint32
	Arrival, Departure           *time.Time
	ArrivalDelay, DepartureDelay *int32
	Relationship                 string
}
type TripUpdate struct {
	ID           string
	Selector     Selector
	Relationship string
	ObservedAt   *time.Time
	Stops        []StopUpdate
}
type Snapshot struct {
	Version                          int64
	Source                           string
	Mode                             FreshnessState
	CheckedAt, FetchedAt, IngestedAt time.Time
	MaxAge                           time.Duration
	Vehicles                         []VehicleObservation
	TripUpdates                      []TripUpdate
	Alerts                           []Alert
}
type vehicleRecord struct {
	VehicleObservation
	Selector Selector
}
type Batch struct {
	Observations []vehicleRecord
	Updates      []TripUpdate
	Alerts       []Alert
}
type Adapter interface {
	Decode([]byte) (Batch, error)
}
type GTFSRealtime struct{ Source string }

func unix(value uint64) *time.Time {
	if value == 0 || value > math.MaxInt64 {
		return nil
	}
	t := time.Unix(int64(value), 0).UTC()
	return &t
}
func event(e *gtfs.TripUpdate_StopTimeEvent) *time.Time {
	if e == nil || e.GetTime() <= 0 {
		return nil
	}
	return unix(uint64(e.GetTime()))
}
func tripSelector(t *gtfs.TripDescriptor) Selector {
	if t == nil {
		return Selector{}
	}
	return Selector{Trip: t.GetTripId(), Route: t.GetRouteId(), Direction: t.DirectionId, ServiceDate: t.GetStartDate(), StartTime: t.GetStartTime()}
}
func translation(s *gtfs.TranslatedString) []Translation {
	var values []Translation
	for _, v := range s.GetTranslation() {
		values = append(values, Translation{Language: v.GetLanguage(), Text: v.GetText()})
	}
	return values
}
func (a GTFSRealtime) Decode(body []byte) (Batch, error) {
	var feed gtfs.FeedMessage
	if err := proto.Unmarshal(body, &feed); err != nil {
		return Batch{}, errors.New("invalid GTFS-RT protobuf")
	}
	if feed.GetHeader().GetIncrementality() != gtfs.FeedHeader_FULL_DATASET {
		return Batch{}, errors.New("only full GTFS-RT snapshots are supported")
	}
	var batch Batch
	for _, entity := range feed.GetEntity() {
		if entity.GetIsDeleted() {
			continue
		}
		id := a.Source + ":" + entity.GetId()
		if v := entity.GetVehicle(); v != nil && v.GetPosition() != nil {
			p := v.GetPosition()
			observed := unix(v.GetTimestamp())
			if observed != nil {
				vehicleID := v.GetVehicle().GetId()
				if vehicleID == "" {
					vehicleID = entity.GetId()
				}
				batch.Observations = append(batch.Observations, vehicleRecord{Selector: tripSelector(v.GetTrip()), VehicleObservation: VehicleObservation{
					VehicleID: a.Source + ":" + vehicleID, Lat: float64(p.GetLatitude()), Lon: float64(p.GetLongitude()), Bearing: float64(p.GetBearing()), ObservedAt: *observed, Source: a.Source,
				}})
			}
		}
		if u := entity.GetTripUpdate(); u != nil {
			update := TripUpdate{ID: id, Selector: tripSelector(u.GetTrip()), Relationship: u.GetTrip().GetScheduleRelationship().String(), ObservedAt: unix(u.GetTimestamp())}
			for _, stop := range u.GetStopTimeUpdate() {
				row := StopUpdate{Stop: stop.GetStopId(), Sequence: stop.StopSequence, Arrival: event(stop.GetArrival()), Departure: event(stop.GetDeparture()), Relationship: stop.GetScheduleRelationship().String()}
				if stop.Arrival != nil {
					row.ArrivalDelay = stop.Arrival.Delay
				}
				if stop.Departure != nil {
					row.DepartureDelay = stop.Departure.Delay
				}
				update.Stops = append(update.Stops, row)
			}
			batch.Updates = append(batch.Updates, update)
		}
		if item := entity.GetAlert(); item != nil {
			alert := Alert{ID: id, Title: translation(item.GetHeaderText()), Description: translation(item.GetDescriptionText())}
			for _, p := range item.GetActivePeriod() {
				alert.Periods = append(alert.Periods, Period{unix(p.GetStart()), unix(p.GetEnd())})
			}
			for _, s := range item.GetInformedEntity() {
				selector := tripSelector(s.GetTrip())
				selector.Agency, selector.Stop, selector.RouteType = s.GetAgencyId(), s.GetStopId(), s.RouteType
				if selector.Route != "" && s.GetRouteId() != "" && selector.Route != s.GetRouteId() {
					continue
				}
				if s.GetRouteId() != "" {
					selector.Route = s.GetRouteId()
				}
				if s.DirectionId != nil {
					if selector.Direction != nil && *selector.Direction != *s.DirectionId {
						continue
					}
					selector.Direction = s.DirectionId
				}
				alert.Selectors = append(alert.Selectors, selector)
			}
			batch.Alerts = append(batch.Alerts, alert)
		}
	}
	return batch, nil
}

func matches(i *transit.LiveIndex, t *transit.LiveTrip, s Selector) bool {
	return t != nil && (s.Route == "" || s.Route == t.Route) && (s.Agency == "" || s.Agency == t.Agency) &&
		(s.Direction == nil || int(*s.Direction) == t.Direction) && (s.RouteType == nil || int(*s.RouteType) == t.RouteType) &&
		(s.Stop == "" || len(t.Stops[s.Stop]) != 0) && i.RunsOn(t, s.ServiceDate)
}

func resolveAlert(i *transit.LiveIndex, a Alert) Alert {
	const limit = 2000
	trips, stops := map[string]bool{}, map[string]bool{}
	a.Scope = "unresolved"
	for _, s := range a.Selectors {
		var candidates []*transit.LiveTrip
		switch {
		case s.Trip != "":
			candidates = []*transit.LiveTrip{i.Trips[s.Trip]}
		case s.Stop != "":
			candidates = i.ByStop[s.Stop]
		case s.Route != "":
			candidates = i.ByRoute[s.Route]
		case s.Agency != "":
			candidates = i.ByAgency[s.Agency]
		default:
			a.Scope = "broad"
			continue
		}
		for _, t := range candidates {
			if !matches(i, t, s) {
				continue
			}
			trips[t.ID] = true
			if s.Stop != "" {
				stops[s.Stop] = true
			} else {
				for stop := range t.Stops {
					stops[stop] = true
				}
			}
			if len(trips)+len(stops) > limit {
				a.Scope = "broad"
				return a
			}
		}
	}
	for id := range trips {
		a.Trips = append(a.Trips, id)
	}
	for id := range stops {
		a.Stops = append(a.Stops, id)
	}
	slices.Sort(a.Trips)
	slices.Sort(a.Stops)
	if len(a.Trips) > 0 && a.Scope == "unresolved" {
		a.Scope = "resolved"
	}
	return a
}
