package routing

import (
	"context"
	"math"
	"time"
)

const (
	roadDistanceFactor = 1.30
	shortTripMeters    = 1500.0
	mediumTripMeters   = 6000.0
	lightRailMinMeters = 3500.0
)

// SimulatedProvider generates deterministic, distance- and mode-realistic transit
// itineraries until an external OpenTripPlanner (OTP) instance is configured.
// Returned itineraries are explicitly tagged with source="simulated" by the Service.
type SimulatedProvider struct{}

func NewSimulatedProvider() CandidateProvider {
	return SimulatedProvider{}
}

func (SimulatedProvider) FetchCandidates(_ context.Context, req PlanRequest) ([]Itinerary, error) {
	depart := req.DepartAt
	if depart.IsZero() {
		depart = time.Now().UTC()
	}
	walkSpeed := req.WalkingSpeedMPS
	if walkSpeed <= 0 {
		walkSpeed = 1.25
	}
	exitOffset := time.Duration(max(0, req.BuildingExitSeconds)) * time.Second
	start := depart.Add(exitOffset)

	crowMeters := haversineMeters(req.OriginLat, req.OriginLon, req.DestinationLat, req.DestinationLon)
	if crowMeters < 150 {
		crowMeters = 150
	}
	roadMeters := crowMeters * roadDistanceFactor

	walkDur := func(m float64) time.Duration {
		return time.Duration(math.Ceil(m/walkSpeed)) * time.Second
	}
	busDur := func(m, speedMPS, dwellSec float64) time.Duration {
		return time.Duration(math.Ceil(m/speedMPS+dwellSec)) * time.Second
	}
	railDur := func(m, speedMPS, dwellSec float64) time.Duration {
		return time.Duration(math.Ceil(m/speedMPS+dwellSec)) * time.Second
	}
	walkLeg := func(from time.Time, meters float64) Leg {
		m := math.Round(meters)
		end := from.Add(walkDur(m))
		return Leg{
			Mode:               "walk",
			ScheduledStart:     from,
			EstimatedStart:     from,
			ScheduledEnd:       end,
			EstimatedEnd:       end,
			WalkDistanceMeters: m,
			Provenance:         "schedule",
		}
	}

	// Short trips (< 1.5 km): return multiple options with realistic stop names and no rail transfers.
	if roadMeters < shortTripMeters {
		w1 := walkLeg(start, 160)
		bStart := w1.EstimatedEnd.Add(4 * time.Minute)
		bEnd := bStart.Add(busDur(math.Max(400, roadMeters-300), 4.5, 90))
		directBus := Itinerary{
			TradeoffLabel: "lower_walking",
			Legs: []Leg{
				w1,
				{Mode: "bus", RouteShortName: "51", FromStopID: "origin-stop", ToStopID: "dest-stop", FromStopName: "Herzl / Menucha VeNachala", ToStopName: "City Hall", StopCount: 4, ScheduledStart: bStart, EstimatedStart: bStart, ScheduledEnd: bEnd, EstimatedEnd: bEnd, Provenance: "schedule"},
				walkLeg(bEnd, 140),
			},
			Fare: &Fare{Currency: "ILS", AmountMinor: 600, Basis: "sample"},
		}
		altStart := w1.EstimatedEnd.Add(6 * time.Minute)
		altEnd := altStart.Add(busDur(math.Max(400, roadMeters-260), 4.2, 110))
		altBus := Itinerary{
			TradeoffLabel: "fewer_transfers",
			Legs: []Leg{
				w1,
				{Mode: "bus", RouteShortName: "16", FromStopID: "origin-stop-alt", ToStopID: "dest-stop-alt", FromStopName: "Municipal Library", ToStopName: "Herzl / Weizmann", StopCount: 5, ScheduledStart: altStart, EstimatedStart: altStart, ScheduledEnd: altEnd, EstimatedEnd: altEnd, Provenance: "schedule"},
				walkLeg(altEnd, 110),
			},
			Fare: &Fare{Currency: "ILS", AmountMinor: 600, Basis: "sample"},
		}
		walkOnly := Itinerary{
			TradeoffLabel: "fastest",
			Legs:          []Leg{walkLeg(start, roadMeters)},
			Fare:          &Fare{Currency: "ILS", AmountMinor: 0, Basis: "sample"},
		}
		return []Itinerary{directBus, altBus, walkOnly}, nil
	}

	firstWalkM := math.Min(380, math.Max(160, roadMeters*0.09))
	lastWalkM := math.Min(340, math.Max(140, roadMeters*0.08))
	transitM := math.Max(600, roadMeters-firstWalkM-lastWalkM)

	w1 := walkLeg(start, firstWalkM)
	dirBusStart := w1.EstimatedEnd.Add(5 * time.Minute)
	dirBusEnd := dirBusStart.Add(busDur(transitM, 4.9, 150))
	dirW2 := walkLeg(dirBusEnd, lastWalkM)
	dirStops := max(4, int(math.Round(transitM/450)))
	direct := Itinerary{
		TradeoffLabel: "fewer_transfers",
		Legs: []Leg{
			w1,
			{Mode: "bus", RouteShortName: "51", FromStopID: "origin-stop", ToStopID: "dest-stop", FromStopName: "Herzl / Menucha VeNachala", ToStopName: "Destination Plaza", StopCount: dirStops, ScheduledStart: dirBusStart, EstimatedStart: dirBusStart, ScheduledEnd: dirBusEnd, EstimatedEnd: dirBusEnd, Provenance: "schedule"},
			dirW2,
		},
		Fare: &Fare{Currency: "ILS", AmountMinor: busFareAgorot(roadMeters), Basis: "sample"},
	}

	// Medium urban trips (1.5–6 km): always return 3 options with realistic stop names.
	if roadMeters < mediumTripMeters {
		expStart := w1.EstimatedEnd.Add(3 * time.Minute)
		expEnd := expStart.Add(busDur(transitM, 5.5, 110))
		expressBus := Itinerary{
			TradeoffLabel: "fastest",
			Legs: []Leg{
				w1,
				{Mode: "bus", RouteShortName: "16", FromStopID: "origin-stop-alt", ToStopID: "dest-stop", FromStopName: "Central Market", ToStopName: "Weizmann Institute", StopCount: max(3, dirStops-2), ScheduledStart: expStart, EstimatedStart: expStart, ScheduledEnd: expEnd, EstimatedEnd: expEnd, Provenance: "schedule"},
				walkLeg(expEnd, lastWalkM),
			},
			Fare: &Fare{Currency: "ILS", AmountMinor: busFareAgorot(roadMeters), Basis: "sample"},
		}
		out := []Itinerary{direct, expressBus}
		if roadMeters >= lightRailMinMeters {
			lrBusStart := w1.EstimatedEnd.Add(3 * time.Minute)
			lrBusEnd := lrBusStart.Add(busDur(transitM*0.42, 5.4, 90))
			lrStart := lrBusEnd.Add(4 * time.Minute)
			lrEnd := lrStart.Add(railDur(transitM*0.58, 9.5, 90))
			out = append(out, Itinerary{
				TradeoffLabel: "reliable",
				Legs: []Leg{
					w1,
					{Mode: "bus", RouteShortName: "16", FromStopID: "origin-stop", ToStopID: "light-rail-hub", FromStopName: "Herzl / Menucha VeNachala", ToStopName: "Light Rail Hub", StopCount: max(3, int(math.Round(transitM*0.42/450))), ScheduledStart: lrBusStart, EstimatedStart: lrBusStart, ScheduledEnd: lrBusEnd, EstimatedEnd: lrBusEnd, Provenance: "schedule"},
					{Mode: "light_rail", RouteShortName: "R1", FromStopID: "light-rail-hub", ToStopID: "dest-station", FromStopName: "Light Rail Hub", ToStopName: "Science Park", StopCount: max(2, int(math.Round(transitM*0.58/850))), ScheduledStart: lrStart, EstimatedStart: lrStart, ScheduledEnd: lrEnd, EstimatedEnd: lrEnd, Provenance: "schedule"},
					walkLeg(lrEnd, lastWalkM),
				},
				Fare: &Fare{Currency: "ILS", AmountMinor: railFareAgorot(roadMeters, false), Basis: "sample"},
			})
		} else {
			altW1 := walkLeg(start, firstWalkM+60)
			altBStart := altW1.EstimatedEnd.Add(4 * time.Minute)
			altBEnd := altBStart.Add(busDur(transitM*0.55, 5.0, 90))
			altB2Start := altBEnd.Add(4 * time.Minute)
			altB2End := altB2Start.Add(busDur(transitM*0.45, 5.2, 70))
			out = append(out, Itinerary{
				TradeoffLabel: "lower_walking",
				Legs: []Leg{
					altW1,
					{Mode: "bus", RouteShortName: "12", FromStopID: "origin-stop-12", ToStopID: "transfer-hub", FromStopName: "Municipal Library", ToStopName: "Herzl / Weizmann", StopCount: 4, ScheduledStart: altBStart, EstimatedStart: altBStart, ScheduledEnd: altBEnd, EstimatedEnd: altBEnd, Provenance: "schedule"},
					{Mode: "bus", RouteShortName: "20", FromStopID: "transfer-hub", ToStopID: "dest-stop-20", FromStopName: "Herzl / Weizmann", ToStopName: "Rehovot Mall", StopCount: 3, ScheduledStart: altB2Start, EstimatedStart: altB2Start, ScheduledEnd: altB2End, EstimatedEnd: altB2End, Provenance: "schedule"},
					walkLeg(altB2End, math.Max(100, lastWalkM-60)),
				},
				Fare: &Fare{Currency: "ILS", AmountMinor: busFareAgorot(roadMeters), Basis: "sample"},
			})
		}
		return out, nil
	}

	// Longer / intercity trips (>= 6 km): balanced bus+rail, express rail, and direct bus.
	balBusStart := w1.EstimatedEnd.Add(4 * time.Minute)
	balBusEnd := balBusStart.Add(busDur(transitM*0.30, 5.6, 120))
	balRailStart := balBusEnd.Add(5 * time.Minute)
	balRailEnd := balRailStart.Add(railDur(transitM*0.70, 17.0, 180))
	balW2 := walkLeg(balRailEnd, lastWalkM)
	balanced := Itinerary{
		TradeoffLabel: "reliable",
		Legs: []Leg{
			w1,
			{Mode: "bus", RouteShortName: "51", FromStopID: "origin-stop", ToStopID: "rail-station", FromStopName: "Herzl / Menucha VeNachala", ToStopName: "Rehovot Train Station", StopCount: max(3, int(math.Round(transitM*0.30/600))), ScheduledStart: balBusStart, EstimatedStart: balBusStart, ScheduledEnd: balBusEnd, EstimatedEnd: balBusEnd, Provenance: "schedule"},
			{Mode: "rail", RouteShortName: "RE1", FromStopID: "rail-station", ToStopID: "dest-station", FromStopName: "Rehovot Train Station", ToStopName: "Tel Aviv HaShalom", StopCount: max(2, int(math.Round(transitM*0.70/4500))), ScheduledStart: balRailStart, EstimatedStart: balRailStart, ScheduledEnd: balRailEnd, EstimatedEnd: balRailEnd, Provenance: "schedule"},
			balW2,
		},
		Fare: &Fare{Currency: "ILS", AmountMinor: railFareAgorot(roadMeters, false), Basis: "sample"},
	}

	fastBusStart := w1.EstimatedEnd.Add(2 * time.Minute)
	fastBusEnd := fastBusStart.Add(busDur(transitM*0.25, 6.2, 90))
	fastRailStart := fastBusEnd.Add(3 * time.Minute)
	fastRailEnd := fastRailStart.Add(railDur(transitM*0.75, 22.0, 120))
	fastW2 := walkLeg(fastRailEnd, lastWalkM)
	fastest := Itinerary{
		TradeoffLabel: "fastest",
		Legs: []Leg{
			w1,
			{Mode: "bus", RouteShortName: "66", FromStopID: "origin-stop", ToStopID: "express-rail-station", FromStopName: "Central Market", ToStopName: "Rehovot Train Station", StopCount: max(2, int(math.Round(transitM*0.25/700))), ScheduledStart: fastBusStart, EstimatedStart: fastBusStart, ScheduledEnd: fastBusEnd, EstimatedEnd: fastBusEnd, Provenance: "schedule"},
			{Mode: "rail", RouteShortName: "IC", FromStopID: "express-rail-station", ToStopID: "dest-station", FromStopName: "Rehovot Train Station", ToStopName: "Tel Aviv Savidor", StopCount: max(1, int(math.Round(transitM*0.75/8000))), ScheduledStart: fastRailStart, EstimatedStart: fastRailStart, ScheduledEnd: fastRailEnd, EstimatedEnd: fastRailEnd, Provenance: "schedule"},
			fastW2,
		},
		Fare: &Fare{Currency: "ILS", AmountMinor: railFareAgorot(roadMeters, true), Basis: "sample"},
	}

	return []Itinerary{balanced, fastest, direct}, nil
}

func busFareAgorot(roadMeters float64) int {
	switch {
	case roadMeters < 15000:
		return 600
	case roadMeters < 40000:
		return 950
	default:
		return 1400
	}
}

func railFareAgorot(roadMeters float64, express bool) int {
	base := 950
	switch {
	case roadMeters >= 60000:
		base = 2400
	case roadMeters >= 25000:
		base = 1750
	case roadMeters >= 12000:
		base = 1250
	}
	if express {
		base += 200
	}
	return base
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
