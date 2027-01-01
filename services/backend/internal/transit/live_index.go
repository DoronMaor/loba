package transit

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type LiveTrip struct {
	ID, Route, Agency, Service string
	Direction, RouteType       int
	Stops                      map[string][]int
}

type ServiceRule struct {
	Start, End string
	Weekdays   [7]bool // Sunday first
}

type LiveIndex struct {
	Version                   int64
	Trips                     map[string]*LiveTrip
	ByRoute, ByAgency, ByStop map[string][]*LiveTrip
	Calendars                 map[string]ServiceRule
	Exceptions                map[string]map[string]bool
}

func (i *LiveIndex) RunsOn(trip *LiveTrip, date string) bool {
	if date == "" {
		return true
	}
	day, err := time.Parse("20060102", date)
	if err != nil {
		return false
	}
	if active, ok := i.Exceptions[trip.Service][date]; ok {
		return active
	}
	rule, ok := i.Calendars[trip.Service]
	return ok && date >= rule.Start && date <= rule.End && rule.Weekdays[day.Weekday()]
}

// LoadLiveIndex reads a single committed catalog version. Its maps are immutable after publication.
func LoadLiveIndex(ctx context.Context, pool *pgxpool.Pool, version int64) (*LiveIndex, error) {
	i := &LiveIndex{Version: version, Trips: map[string]*LiveTrip{}, ByRoute: map[string][]*LiveTrip{}, ByAgency: map[string][]*LiveTrip{}, ByStop: map[string][]*LiveTrip{}, Calendars: map[string]ServiceRule{}, Exceptions: map[string]map[string]bool{}}
	rows, err := pool.Query(ctx, `SELECT t.trip_id,t.route_id,r.agency_id,t.service_id,t.direction_id,r.route_type
 FROM trips t JOIN routes r USING(dataset_version_id,route_id) WHERE dataset_version_id=$1`, version)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		trip := &LiveTrip{Stops: map[string][]int{}}
		if err := rows.Scan(&trip.ID, &trip.Route, &trip.Agency, &trip.Service, &trip.Direction, &trip.RouteType); err != nil {
			return nil, err
		}
		i.Trips[trip.ID] = trip
		i.ByRoute[trip.Route] = append(i.ByRoute[trip.Route], trip)
		i.ByAgency[trip.Agency] = append(i.ByAgency[trip.Agency], trip)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	stops, err := pool.Query(ctx, `SELECT trip_id,stop_id,stop_sequence FROM stop_times WHERE dataset_version_id=$1`, version)
	if err != nil {
		return nil, err
	}
	defer stops.Close()
	for stops.Next() {
		var tripID, stop string
		var sequence int
		if err := stops.Scan(&tripID, &stop, &sequence); err != nil {
			return nil, err
		}
		trip := i.Trips[tripID]
		if trip == nil {
			return nil, fmt.Errorf("stop time references missing trip")
		}
		if len(trip.Stops[stop]) == 0 {
			i.ByStop[stop] = append(i.ByStop[stop], trip)
		}
		trip.Stops[stop] = append(trip.Stops[stop], sequence)
	}
	if err := stops.Err(); err != nil {
		return nil, err
	}
	if len(i.ByStop) == 0 {
		return nil, fmt.Errorf("schedule has no indexed stop times")
	}
	calendars, err := pool.Query(ctx, `SELECT service_id,to_char(start_date,'YYYYMMDD'),to_char(end_date,'YYYYMMDD'),sunday,monday,tuesday,wednesday,thursday,friday,saturday FROM calendars WHERE dataset_version_id=$1`, version)
	if err != nil {
		return nil, err
	}
	defer calendars.Close()
	for calendars.Next() {
		var service string
		var r ServiceRule
		if err := calendars.Scan(&service, &r.Start, &r.End, &r.Weekdays[0], &r.Weekdays[1], &r.Weekdays[2], &r.Weekdays[3], &r.Weekdays[4], &r.Weekdays[5], &r.Weekdays[6]); err != nil {
			return nil, err
		}
		i.Calendars[service] = r
	}
	if err := calendars.Err(); err != nil {
		return nil, err
	}
	exceptions, err := pool.Query(ctx, `SELECT service_id,to_char(service_date,'YYYYMMDD'),exception_type=1 FROM calendar_dates WHERE dataset_version_id=$1`, version)
	if err != nil {
		return nil, err
	}
	defer exceptions.Close()
	for exceptions.Next() {
		var service, date string
		var active bool
		if err := exceptions.Scan(&service, &date, &active); err != nil {
			return nil, err
		}
		if i.Exceptions[service] == nil {
			i.Exceptions[service] = map[string]bool{}
		}
		i.Exceptions[service][date] = active
	}
	if err := exceptions.Err(); err != nil {
		return nil, err
	}
	return i, nil
}
