package transit

import (
	"archive/zip"
	"context"
	"fmt"
	"io"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
)

func cleanLabel(s string) string {
	return strings.Join(strings.Fields(strings.ReplaceAll(s, "_", " ")), " ")
}

func stopCity(desc string) string {
	_, city, ok := strings.Cut(desc, "עיר:")
	if !ok {
		return ""
	}
	city, _, _ = strings.Cut(city, "רציף:")
	city, _, _ = strings.Cut(city, "קומה:")
	return cleanLabel(city)
}

// Rail long names use station-city. Match the complete station first so
// hyphens in station and locality names remain intact.
func railCity(endpoint, station string) string {
	if station != "" {
		if city, ok := strings.CutPrefix(cleanLabel(endpoint), station+"-"); ok {
			return cleanLabel(city)
		}
	}
	return ""
}

func destinationParts(headsign, terminal, city string) (string, string) {
	if before, after, ok := strings.Cut(headsign, "_"); ok && cleanLabel(before) != "" && cleanLabel(after) != "" {
		city = before
		headsign = after
	}
	name := cleanLabel(headsign)
	if name == "" || strings.Contains(name, "<->") {
		name = cleanLabel(terminal)
	}
	return name, cleanLabel(city)
}

type endpoints struct {
	first, last      int
	origin, terminal string
}

func (e *endpoints) add(seq int, stop string, board, exit bool) {
	if board && (e.origin == "" || seq < e.first) {
		e.first, e.origin = seq, stop
	}
	if exit && (e.terminal == "" || seq > e.last) {
		e.last, e.terminal = seq, stop
	}
}

// The feed encodes normal rail terminal operation as no alighting at
// departure and no boarding at arrival. Neither is a restricted section.
// Keep the independent pickup eligibility and any actual intermediate rules.
func normalizeTerminalAccess(mode Mode, stops []Stop) {
	if (mode != ModeRail && mode != ModeLightRail) || len(stops) < 2 {
		return
	}
	first, last := &stops[0], &stops[len(stops)-1]
	if first.Restriction == "pickup_only" {
		first.Restriction = ""
	}
	if last.Restriction == "dropoff_only" {
		last.Restriction = ""
	}
}

func stopRestriction(pickup, dropOff string) string {
	switch {
	case pickup == "1" && dropOff == "1":
		return "no_service"
	case pickup == "1":
		return "dropoff_only"
	case dropOff == "1":
		return "pickup_only"
	default:
		return ""
	}
}

// Re-read only public catalog data. This also works for archived versions
// whose normalized stop_times didn't retain drop_off_type.
func populateLabels(ctx context.Context, tx pgx.Tx, version int64, files map[string]*zip.File) error {
	if files["stops.txt"] == nil || files["stop_times.txt"] == nil {
		return fmt.Errorf("missing GTFS label inputs")
	}
	rows, err := tx.Query(ctx, `SELECT route_id,trip_id,direction_id,coalesce(trip_headsign,''),mode,route_long_name,
 row_number() OVER (PARTITION BY route_id ORDER BY direction_id) = 1
 FROM display_trips JOIN routes USING(dataset_version_id,route_id) WHERE dataset_version_id=$1 ORDER BY route_id,direction_id`, version)
	if err != nil {
		return err
	}
	type trip struct {
		route, headsign, mode, longName string
		direction                       int
		endpoints
	}
	trips := map[string]*trip{}
	var restrictions [][]any
	for rows.Next() {
		var id string
		var tr trip
		var primary bool
		if err := rows.Scan(&tr.route, &id, &tr.direction, &tr.headsign, &tr.mode, &tr.longName, &primary); err != nil {
			rows.Close()
			return err
		}
		// All directions need access rules. Only the primary direction supplies route labels.
		if primary {
			trips[id] = &tr
		} else {
			trips[id] = nil
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	type station struct{ name, city string }
	stops := map[string]station{}
	if _, err := tx.Exec(ctx, `CREATE TEMP TABLE label_cities(dataset_version_id bigint,stop_id text,city text) ON COMMIT DROP;
 CREATE TEMP TABLE label_routes(route_id text, direction smallint, origin text, origin_city text, terminal text, destination text, city text, service_number text) ON COMMIT DROP`); err != nil {
		return err
	}
	_, err = copyScheduleTable(ctx, tx, version, files["stops.txt"], "label_cities", []string{"stop_id", "city"}, func(v func(string) string) ([]any, error) {
		id := v("stop_id")
		if _, ok := stops[id]; ok {
			return nil, nil
		}
		city := stopCity(v("stop_desc"))
		stops[id] = station{cleanLabel(v("stop_name")), city}
		if city == "" {
			return nil, nil
		}
		return []any{id, city}, nil
	})
	if err != nil {
		return err
	}
	reader, closer, index, err := openCSV(files["stop_times.txt"])
	if err != nil {
		return err
	}
	defer closer.Close()
	reader.ReuseRecord = true
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		row, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		v := func(k string) string { return colVal(row, index, k) }
		tripID := v("trip_id")
		tr, displayed := trips[tripID]
		if !displayed {
			continue
		}
		if v("arrival_time") == "" && v("departure_time") == "" {
			continue
		}
		seq, err := strconv.Atoi(v("stop_sequence"))
		if err != nil {
			return err
		}
		pickup, dropOff := v("pickup_type"), v("drop_off_type")
		if rule := stopRestriction(pickup, dropOff); rule != "" {
			restrictions = append(restrictions, []any{version, tripID, seq, rule})
		}
		if tr != nil {
			tr.add(seq, v("stop_id"), pickup != "1", dropOff != "1")
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM display_stop_access WHERE dataset_version_id=$1`, version); err != nil {
		return err
	}
	if _, err := tx.CopyFrom(ctx, pgx.Identifier{"display_stop_access"}, []string{"dataset_version_id", "trip_id", "stop_sequence", "restriction"}, pgx.CopyFromRows(restrictions)); err != nil {
		return err
	}
	records := make([][]any, 0, len(trips))
	for _, tr := range trips {
		if tr == nil {
			continue
		}
		origin, terminal := stops[tr.origin], stops[tr.terminal]
		// The Israeli rail feed publishes the train number in trip_headsign.
		// Keep the original string (including leading zeroes) separate from the destination.
		number := ""
		if tr.mode == "rail" {
			if tr.headsign != "" && strings.Trim(tr.headsign, "0123456789") == "" {
				number = tr.headsign
				tr.headsign = ""
			}
			if a, b, ok := strings.Cut(tr.longName, "<->"); ok {
				if origin.city == "" {
					origin.city = railCity(a, origin.name)
				}
				if terminal.city == "" {
					terminal.city = railCity(b, terminal.name)
				}
			}
		}
		dest, city := destinationParts(tr.headsign, terminal.name, terminal.city)
		records = append(records, []any{tr.route, tr.direction, origin.name, origin.city, terminal.name, dest, city, number})
	}
	_, err = tx.CopyFrom(ctx, pgx.Identifier{"label_routes"}, []string{"route_id", "direction", "origin", "origin_city", "terminal", "destination", "city", "service_number"}, pgx.CopyFromRows(records))
	if err != nil {
		return err
	}
	if _, err = tx.Exec(ctx, `UPDATE stops s SET city=c.city FROM label_cities c WHERE s.dataset_version_id=$1 AND s.stop_id=c.stop_id AND s.city IS DISTINCT FROM c.city`, version); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `UPDATE routes r SET display_direction=d.direction,origin_name=d.origin,origin_city=d.origin_city,
 route_short_name=CASE WHEN btrim(r.route_short_name)='' THEN d.service_number ELSE r.route_short_name END,
 terminal_name=d.terminal,destination_name=d.destination,destination_city=d.city
 FROM label_routes d WHERE r.dataset_version_id=$1 AND r.route_id=d.route_id`, version)
	return err
}
