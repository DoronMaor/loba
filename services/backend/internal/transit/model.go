package transit

import (
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

// Mode represents canonical Israeli transit modes mapped from Ministry GTFS route_type.
type Mode string

const (
	ModeBus       Mode = "bus"
	ModeRail      Mode = "rail"
	ModeLightRail Mode = "light_rail"
	ModeOther     Mode = "other"
)

// MapGTFSRouteType maps Ministry of Transport GTFS route_type values to canonical Mode.
func MapGTFSRouteType(routeType int) Mode {
	switch routeType {
	case 3:
		return ModeBus
	case 2:
		return ModeRail
	case 0:
		return ModeLightRail
	default:
		return ModeOther
	}
}

type Agency struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Timezone string `json:"timezone"`
}

type Stop struct {
	NoPickup       bool     `json:"noPickup,omitempty"`
	StopSequence   *int     `json:"stopSequence,omitempty"`
	Restriction    string   `json:"restriction,omitempty"`
	City           string   `json:"city,omitempty"`
	DistanceMeters *float64 `json:"distanceMeters,omitempty"`
	ID             string   `json:"id"`
	Code           string   `json:"code,omitempty"`
	Name           string   `json:"name"`
	NameEn         string   `json:"nameEn,omitempty"`
	Lat            float64  `json:"lat"`
	Lon            float64  `json:"lon"`
	ParentStation  string   `json:"parentStation,omitempty"`
	PlatformCode   string   `json:"platformCode,omitempty"`
	Mode           Mode     `json:"mode,omitempty"`
}

type Route struct {
	NearestStopName string   `json:"nearestStopName,omitempty"`
	OriginName      string   `json:"originName,omitempty"`
	OriginCity      string   `json:"originCity,omitempty"`
	TerminalName    string   `json:"terminalName,omitempty"`
	DestinationName string   `json:"destinationName,omitempty"`
	DestinationCity string   `json:"destinationCity,omitempty"`
	DirectionID     *int     `json:"directionId,omitempty"`
	AgencyName      string   `json:"agencyName,omitempty"`
	DistanceMeters  *float64 `json:"distanceMeters,omitempty"`
	ID              string   `json:"id"`
	AgencyID        string   `json:"agencyId"`
	ShortName       string   `json:"shortName"`
	LongName        string   `json:"longName"`
	RouteType       int      `json:"routeType"`
	Mode            Mode     `json:"mode"`
}

type Trip struct {
	ID          string `json:"id"`
	RouteID     string `json:"routeId"`
	ServiceID   string `json:"serviceId"`
	DirectionID int    `json:"directionId"`
	Headsign    string `json:"headsign,omitempty"`
	ShapeID     string `json:"shapeId,omitempty"`
}

type StopTime struct {
	TripID           string `json:"tripId"`
	StopID           string `json:"stopId"`
	StopSequence     int    `json:"stopSequence"`
	ArrivalSeconds   int    `json:"arrivalSeconds"`
	DepartureSeconds int    `json:"departureSeconds"`
}

// ParseGTFSTime parses HH:MM:SS into seconds past service-day midnight, supporting >= 24:00:00.
func ParseGTFSTime(raw string) (int, error) {
	parts := strings.Split(strings.TrimSpace(raw), ":")
	if len(parts) != 3 {
		return 0, fmt.Errorf("invalid GTFS time %q", raw)
	}
	h, err := parseGTFSTimeComponent(parts[0], 47)
	if err != nil {
		return 0, fmt.Errorf("invalid GTFS hour in %q", raw)
	}
	m, err := parseGTFSTimeComponent(parts[1], 59)
	if err != nil {
		return 0, fmt.Errorf("invalid GTFS minute in %q", raw)
	}
	s, err := parseGTFSTimeComponent(parts[2], 59)
	if err != nil {
		return 0, fmt.Errorf("invalid GTFS second in %q", raw)
	}
	return h*3600 + m*60 + s, nil
}

func parseGTFSTimeComponent(part string, maxVal int) (int, error) {
	if part == "" {
		return 0, fmt.Errorf("empty component")
	}
	for i := 0; i < len(part); i++ {
		if part[i] < '0' || part[i] > '9' {
			return 0, fmt.Errorf("non-digit component")
		}
	}
	v, err := strconv.Atoi(part)
	if err != nil || v > maxVal {
		return 0, fmt.Errorf("out of range")
	}
	return v, nil
}

// ResolveServiceTimestamp converts a YYYY-MM-DD service date + GTFS seconds into an Asia/Jerusalem timestamp.
func ResolveServiceTimestamp(serviceDate string, gtfsSeconds int) (time.Time, error) {
	loc, err := time.LoadLocation("Asia/Jerusalem")
	if err != nil {
		return time.Time{}, err
	}
	base, err := time.ParseInLocation("2006-01-02", serviceDate, loc)
	if err != nil {
		return time.Time{}, fmt.Errorf("invalid service date %q: %w", serviceDate, err)
	}
	// GTFS defines service-day noon minus 12 hours to remain consistent across DST transitions.
	noon := time.Date(base.Year(), base.Month(), base.Day(), 12, 0, 0, 0, loc)
	midnight := noon.Add(-12 * time.Hour)
	return midnight.Add(time.Duration(gtfsSeconds) * time.Second), nil
}

// Dataset holds a validated in-memory GTFS snapshot for activation or fixture serving.
type Dataset struct {
	Version   string
	Agencies  map[string]Agency
	Stops     map[string]Stop
	Routes    map[string]Route
	Trips     map[string]Trip
	StopTimes []StopTime
}

// Validate checks basic referential integrity before atomic activation.
func (d *Dataset) Validate() error {
	if d.Version == "" {
		return fmt.Errorf("dataset version is required")
	}
	if len(d.Stops) == 0 || len(d.Routes) == 0 || len(d.Trips) == 0 {
		return fmt.Errorf("dataset must contain at least one stop, route, and trip")
	}
	for id, s := range d.Stops {
		if math.IsNaN(s.Lat) || math.IsNaN(s.Lon) || s.Lat < -90 || s.Lat > 90 || s.Lon < -180 || s.Lon > 180 {
			return fmt.Errorf("stop %s has invalid coordinates", id)
		}
	}
	for _, t := range d.Trips {
		if _, ok := d.Routes[t.RouteID]; !ok {
			return fmt.Errorf("trip %s references unknown route %s", t.ID, t.RouteID)
		}
	}
	for _, st := range d.StopTimes {
		if _, ok := d.Trips[st.TripID]; !ok {
			return fmt.Errorf("stop_time references unknown trip %s", st.TripID)
		}
		if _, ok := d.Stops[st.StopID]; !ok {
			return fmt.Errorf("stop_time references unknown stop %s", st.StopID)
		}
	}
	return nil
}

type RouteDirection struct {
	Shape [][2]float64 `json:"shape,omitempty"`
	ID    int          `json:"id"`
	Stops []Stop       `json:"stops"`
}
