package transit

import (
	"archive/zip"
	"context"
	"fmt"
	"io"
	"os"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

type scheduleCounts struct{ trips, stopTimes, serviceRules int64 }

func copySchedules(ctx context.Context, tx pgx.Tx, version int64, files map[string]*zip.File) (scheduleCounts, error) {
	var counts scheduleCounts
	for _, table := range []struct {
		file, name string
		columns    []string
		parse      func(func(string) string) ([]any, error)
		count      *int64
	}{
		{"trips.txt", "trips", []string{"trip_id", "route_id", "service_id", "direction_id", "trip_headsign", "shape_id"}, tripValues, &counts.trips},
		{"stop_times.txt", "stop_times", []string{"trip_id", "stop_sequence", "stop_id", "arrival_seconds", "departure_seconds", "pickup_type"}, stopTimeValues, &counts.stopTimes},
		{"calendar.txt", "calendars", []string{"service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"}, calendarValues, &counts.serviceRules},
		{"calendar_dates.txt", "calendar_dates", []string{"service_id", "service_date", "exception_type"}, exceptionValues, &counts.serviceRules},
	} {
		file := files[table.file]
		if file == nil || file.UncompressedSize64 == 0 {
			continue
		}
		n, err := copyScheduleTable(ctx, tx, version, file, table.name, table.columns, table.parse)
		if err != nil {
			return counts, fmt.Errorf("import %s: %w", table.file, err)
		}
		*table.count += n
	}
	if counts.trips == 0 || counts.stopTimes == 0 || counts.serviceRules == 0 {
		return counts, fmt.Errorf("GTFS schedule is incomplete: %+v", counts)
	}
	return counts, nil
}

func copyScheduleTable(ctx context.Context, tx pgx.Tx, version int64, file *zip.File, table string, columns []string, parse func(func(string) string) ([]any, error)) (int64, error) {
	r, closeCSV, idx, err := openCSV(file)
	if err != nil {
		return 0, err
	}
	defer closeCSV.Close()
	r.ReuseRecord = true
	rowNum := 1
	return tx.CopyFrom(ctx, pgx.Identifier{table}, append([]string{"dataset_version_id"}, columns...), pgx.CopyFromFunc(func() ([]any, error) {
		for {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			row, err := r.Read()
			if err == io.EOF {
				return nil, nil
			}
			rowNum++
			if err != nil {
				return nil, fmt.Errorf("row %d: %w", rowNum, err)
			}
			values, err := parse(func(key string) string { return colVal(row, idx, key) })
			if err != nil {
				return nil, fmt.Errorf("row %d: %w", rowNum, err)
			}
			if values != nil {
				return append([]any{version}, values...), nil
			}
		}
	}))
}

func tripValues(value func(string) string) ([]any, error) {
	id, route, service := value("trip_id"), value("route_id"), value("service_id")
	if id == "" || route == "" || service == "" {
		return nil, fmt.Errorf("missing trip, route or service identifier")
	}
	direction := 0
	if raw := value("direction_id"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 0 || parsed > 1 {
			return nil, fmt.Errorf("invalid direction ID")
		}
		direction = parsed
	}
	return []any{id, route, service, direction, value("trip_headsign"), value("shape_id")}, nil
}

func stopTimeValues(value func(string) string) ([]any, error) {
	arrival, departure := value("arrival_time"), value("departure_time")
	// An untimed intermediate stop stays in the original archive.
	if arrival == "" && departure == "" {
		return nil, nil
	}
	if arrival == "" {
		arrival = departure
	}
	if departure == "" {
		departure = arrival
	}
	a, err := ParseGTFSTime(arrival)
	if err != nil {
		return nil, err
	}
	d, err := ParseGTFSTime(departure)
	if err != nil {
		return nil, err
	}
	seq, err := strconv.Atoi(value("stop_sequence"))
	trip, stop := value("trip_id"), value("stop_id")
	if err != nil || seq < 0 || trip == "" || stop == "" {
		return nil, fmt.Errorf("invalid stop time identity")
	}
	pickup := 0
	if raw := value("pickup_type"); raw != "" {
		pickup, err = strconv.Atoi(raw)
		if err != nil || pickup < 0 || pickup > 3 {
			return nil, fmt.Errorf("invalid pickup type")
		}
	}
	return []any{trip, seq, stop, a, d, pickup}, nil
}

func calendarValues(value func(string) string) ([]any, error) {
	service := value("service_id")
	if service == "" {
		return nil, fmt.Errorf("missing service identifier")
	}
	row := []any{service}
	for _, day := range []string{"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"} {
		flag := value(day)
		if flag != "0" && flag != "1" {
			return nil, fmt.Errorf("invalid weekday flag")
		}
		row = append(row, flag == "1")
	}
	start, err := time.Parse("20060102", value("start_date"))
	if err != nil {
		return nil, err
	}
	end, err := time.Parse("20060102", value("end_date"))
	if err != nil || end.Before(start) {
		return nil, fmt.Errorf("invalid calendar end date")
	}
	return append(row, start, end), nil
}

func exceptionValues(value func(string) string) ([]any, error) {
	service, date := value("service_id"), value("date")
	when, err := time.Parse("20060102", date)
	kind, kindErr := strconv.Atoi(value("exception_type"))
	if err != nil || kindErr != nil || service == "" || (kind != 1 && kind != 2) {
		return nil, fmt.Errorf("invalid calendar exception")
	}
	return []any{service, when, kind}, nil
}

func copyArchive(ctx context.Context, tx pgx.Tx, version int64, path string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	buffer := make([]byte, 1024*1024)
	part := 0
	_, err = tx.CopyFrom(ctx, pgx.Identifier{"gtfs_archive_parts"}, []string{"dataset_version_id", "part_number", "content"}, pgx.CopyFromFunc(func() ([]any, error) {
		n, err := io.ReadFull(file, buffer)
		if err == io.EOF {
			return nil, nil
		}
		if err != nil && err != io.ErrUnexpectedEOF {
			return nil, err
		}
		part++
		return []any{version, part, buffer[:n]}, nil
	}))
	return err
}
