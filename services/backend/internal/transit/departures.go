package transit

import (
	"context"
	"fmt"
	"time"
)

type ScheduledDeparture struct {
	DirectionID  int       `json:"directionId"`
	TripID       string    `json:"tripId"`
	StopID       string    `json:"stopId"`
	StopSequence int       `json:"stopSequence"`
	RouteID      string    `json:"routeId"`
	Line         string    `json:"line"`
	Destination  string    `json:"destination"`
	Mode         Mode      `json:"mode"`
	DepartureAt  time.Time `json:"departureAt"`
	PickupType   int       `json:"pickupType"`
}

type DepartureBoard struct {
	Source     string               `json:"source"`
	Status     string               `json:"status"`
	Departures []ScheduledDeparture `json:"departures"`
}

type DepartureFilter struct {
	RouteID     string
	DirectionID *int
}

// ScheduledDepartures returns the stop and its children. Date selects a GTFS service day;
// the upcoming view searches adjacent service days for overnight departures.
// Optional filter criteria are applied before the result limit.
func (s *Store) ScheduledDepartures(ctx context.Context, stopID, date string, now time.Time, filter DepartureFilter) (DepartureBoard, error) {
	board := DepartureBoard{Source: "scheduled", Status: "unavailable", Departures: []ScheduledDeparture{}}
	ds, err := s.ActiveDataset(ctx)
	if err != nil || ds == nil {
		return board, err
	}
	cacheKey := departuresCacheKey(ds.ID, stopID, date, now, filter)
	cacheTTL := 45 * time.Second
	if date != "" {
		cacheTTL = 2 * time.Minute
	}
	if s.cacheStore().GetJSON(ctx, cacheKey, &board) {
		return board, nil
	}
	var knownStop, hasSchedule bool
	err = s.pool.QueryRow(ctx, `
    SELECT EXISTS (SELECT 1 FROM stops WHERE dataset_version_id = $1 AND stop_id = $2),
      EXISTS (SELECT 1 FROM trips WHERE dataset_version_id = $1)
  `, ds.ID, stopID).Scan(&knownStop, &hasSchedule)
	if err != nil {
		return board, err
	}
	if !knownStop {
		board.Status = "unknown_stop"
		return board, nil
	}
	if !hasSchedule {
		return board, nil
	}

	var directionID *int16
	if filter.DirectionID != nil {
		d := int16(*filter.DirectionID)
		directionID = &d
	}

	// GTFS departure offsets are whole seconds. Invert the timestamp window per
	// service day to use the stop/departure index before joining trips and calendars.
	rows, err := s.pool.Query(ctx, `
    WITH service_days AS (
      SELECT COALESCE(NULLIF($3, '')::date, ($4::timestamptz AT TIME ZONE 'Asia/Jerusalem')::date) + offset_days AS day
      FROM (VALUES (-2), (-1), (0), (1)) AS offsets(offset_days)
      WHERE $3 = '' OR offset_days = 0
    ), days AS MATERIALIZED (
      SELECT day, service_start,
        CASE WHEN $3 = '' THEN ceil(extract(epoch FROM $4::timestamptz - service_start))::integer ELSE 0 END AS earliest,
        CASE WHEN $3 = '' THEN floor(extract(epoch FROM $4::timestamptz + interval '24 hours' - service_start))::integer
          ELSE 2147483647 END AS latest
      FROM service_days
      CROSS JOIN LATERAL (
        SELECT ((day::timestamp + interval '12 hours') AT TIME ZONE 'Asia/Jerusalem') - interval '12 hours' AS service_start
      ) epoch
    ), candidates AS (
      SELECT t.direction_id, t.trip_id, st.stop_id, st.stop_sequence, r.route_id, r.route_short_name,
        COALESCE(NULLIF(passenger_destination(
          CASE WHEN r.mode='rail' AND t.trip_headsign ~ '^[0-9]+$' THEN NULL ELSE t.trip_headsign END,
          coalesce(nullif(r.terminal_name,''),r.destination_name),r.destination_city),''),r.route_short_name) AS destination, r.mode, st.pickup_type,
        days.service_start + st.departure_seconds * interval '1 second' AS departure_at
      FROM (
        SELECT stop_id FROM stops WHERE dataset_version_id = $1 AND stop_id = $2
        UNION ALL
        SELECT stop_id FROM stops WHERE dataset_version_id = $1 AND parent_station = $2 AND stop_id <> $2
      ) boarding
      CROSS JOIN days
      JOIN stop_times st ON st.dataset_version_id = $1 AND st.stop_id = boarding.stop_id
        AND st.departure_seconds BETWEEN days.earliest AND days.latest
      JOIN trips t ON t.dataset_version_id = $1 AND t.trip_id = st.trip_id
      JOIN routes r ON r.dataset_version_id = $1 AND r.route_id = t.route_id
      LEFT JOIN calendars c ON c.dataset_version_id = $1 AND c.service_id = t.service_id
        AND days.day BETWEEN c.start_date AND c.end_date
      LEFT JOIN calendar_dates x ON x.dataset_version_id = $1 AND x.service_id = t.service_id
        AND x.service_date = days.day
      WHERE st.pickup_type <> 1
        AND ($5 = '' OR t.route_id = $5)
        AND ($6::smallint IS NULL OR t.direction_id = $6::smallint)
        AND COALESCE(x.exception_type = 1, CASE extract(isodow FROM days.day)
          WHEN 1 THEN c.monday WHEN 2 THEN c.tuesday WHEN 3 THEN c.wednesday WHEN 4 THEN c.thursday
          WHEN 5 THEN c.friday WHEN 6 THEN c.saturday WHEN 7 THEN c.sunday END, false)
    )
    SELECT direction_id, trip_id, stop_id, stop_sequence, route_id, route_short_name, destination, mode, departure_at, pickup_type
    FROM candidates
    ORDER BY departure_at, trip_id, stop_sequence
    LIMIT CASE WHEN $3 = '' THEN 60 ELSE 2000 END
  `, ds.ID, stopID, date, now, filter.RouteID, directionID)
	if err != nil {
		return board, err
	}
	defer rows.Close()
	for rows.Next() {
		var d ScheduledDeparture
		if err := rows.Scan(&d.DirectionID, &d.TripID, &d.StopID, &d.StopSequence, &d.RouteID, &d.Line, &d.Destination, &d.Mode, &d.DepartureAt, &d.PickupType); err != nil {
			return board, err
		}
		board.Departures = append(board.Departures, d)
	}
	if err := rows.Err(); err != nil {
		return board, err
	}
	board.Status = "available"
	s.cacheStore().SetJSON(ctx, cacheKey, board, cacheTTL)
	return board, nil
}

func departuresCacheKey(datasetID int64, stopID, date string, now time.Time, filter DepartureFilter) string {
	route := filter.RouteID
	if route == "" {
		route = "*"
	}
	dir := "*"
	if filter.DirectionID != nil {
		dir = fmt.Sprintf("%d", *filter.DirectionID)
	}
	if date != "" {
		return fmt.Sprintf("gtfs:%d:departures:v3:%s:%s:%s:%s", datasetID, stopID, route, dir, date)
	}
	return fmt.Sprintf("gtfs:%d:departures:v3:%s:%s:%s:live:%d", datasetID, stopID, route, dir, now.UTC().Unix()/60)
}
