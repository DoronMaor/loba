package routing

import (
	"context"
	"math"
	"sort"
	"time"
)

type TransferRisk string

const (
	RiskComfortable TransferRisk = "comfortable"
	RiskTight       TransferRisk = "tight"
	RiskUncertain   TransferRisk = "uncertain"
	RiskMissed      TransferRisk = "missed"
)

type Fare struct {
	Currency    string `json:"currency"`
	AmountMinor int    `json:"amountMinor"`
	Basis       string `json:"basis"` // sample | estimate | quoted
}

type Leg struct {
	Headsign           string    `json:"headsign,omitempty"`
	Mode               string    `json:"mode"`
	RouteID            string    `json:"routeId,omitempty"`
	RouteShortName     string    `json:"routeShortName,omitempty"`
	FromStopID         string    `json:"fromStopId,omitempty"`
	ToStopID           string    `json:"toStopId,omitempty"`
	FromStopName       string    `json:"fromStopName,omitempty"`
	ToStopName         string    `json:"toStopName,omitempty"`
	StopCount          int       `json:"stopCount,omitempty"`
	ScheduledStart     time.Time `json:"scheduledStart"`
	EstimatedStart     time.Time `json:"estimatedStart"`
	ScheduledEnd       time.Time `json:"scheduledEnd"`
	EstimatedEnd       time.Time `json:"estimatedEnd"`
	WalkDistanceMeters float64   `json:"walkDistanceMeters,omitempty"`
	Provenance         string    `json:"provenance"` // live | loba_adjusted | schedule
}

type TransferAssessment struct {
	SlackSeconds   int          `json:"slackSeconds"`
	RequiredWalkS  int          `json:"requiredWalkSeconds"`
	Risk           TransferRisk `json:"risk"`
	ExplanationKey string       `json:"explanationKey"`
}

type Itinerary struct {
	Source        string               `json:"source,omitempty"`
	ID            string               `json:"id"`
	TradeoffLabel string               `json:"tradeoffLabel,omitempty"` // fastest | reliable | fewer_transfers | lower_walking
	Legs          []Leg                `json:"legs"`
	Transfers     []TransferAssessment `json:"transfers,omitempty"`
	TotalSeconds  int                  `json:"totalSeconds"`
	WalkMeters    float64              `json:"walkMeters"`
	Score         float64              `json:"score"`
	Fare          *Fare                `json:"fare,omitempty"`
}

type PlanRequest struct {
	OriginLat                float64   `json:"originLat"`
	OriginLon                float64   `json:"originLon"`
	DestinationLat           float64   `json:"destinationLat"`
	DestinationLon           float64   `json:"destinationLon"`
	DepartAt                 time.Time `json:"departAt"`
	ArriveBy                 time.Time `json:"arriveBy"`
	DestinationAccessSeconds int       `json:"destinationAccessSeconds,omitempty"`
	ServiceDate              string    `json:"serviceDate"`
	WalkingSpeedMPS          float64   `json:"walkingSpeedMps,omitempty"`
	BuildingExitSeconds      int       `json:"buildingExitSeconds,omitempty"`
}

// CandidateProvider abstracts OpenTripPlanner (OTP) or fixture candidate generators.
type CandidateProvider interface {
	FetchCandidates(ctx context.Context, req PlanRequest) ([]Itinerary, error)
}

// EvaluateTransfer computes transfer slack and risk without burdening riders with manual settings.
func EvaluateTransfer(incomingArrival, connectingDeparture time.Time, walkMeters, walkSpeedMPS float64, uncertaintySeconds int) TransferAssessment {
	if walkSpeedMPS <= 0 {
		walkSpeedMPS = 1.25
	}
	walkSec := int(math.Ceil(walkMeters / walkSpeedMPS))
	// Boarding buffer accounts for platform orientation and doors closing.
	const boardingBufferSec = 30
	slack := int(connectingDeparture.Sub(incomingArrival).Seconds()) - walkSec - boardingBufferSec

	risk := RiskComfortable
	explanation := "transfer.comfortable"
	switch {
	case slack < 0:
		risk = RiskMissed
		explanation = "transfer.missed"
	case slack < uncertaintySeconds:
		risk = RiskUncertain
		explanation = "transfer.uncertain"
	case slack < 120:
		risk = RiskTight
		explanation = "transfer.tight"
	}

	return TransferAssessment{
		SlackSeconds:   slack,
		RequiredWalkS:  walkSec,
		Risk:           risk,
		ExplanationKey: explanation,
	}
}

// RankItineraries scores candidates balancing total duration, walking, and transfer reliability.
func RankItineraries(candidates []Itinerary, walkSpeedMPS float64) []Itinerary {
	ranked := make([]Itinerary, len(candidates))
	copy(ranked, candidates)

	for i := range ranked {
		it := &ranked[i]
		var walkMeters float64
		var riskPenalty float64
		it.Transfers = nil

		for idx, leg := range it.Legs {
			walkMeters += leg.WalkDistanceMeters
			if idx > 0 && leg.Mode != "walk" && it.Legs[idx-1].Mode != "walk" {
				t := EvaluateTransfer(it.Legs[idx-1].EstimatedEnd, leg.EstimatedStart, 60, walkSpeedMPS, 60)
				it.Transfers = append(it.Transfers, t)
				switch t.Risk {
				case RiskMissed:
					riskPenalty += 900
				case RiskUncertain:
					riskPenalty += 360
				case RiskTight:
					riskPenalty += 120
				}
			}
		}

		if len(it.Legs) > 0 {
			it.TotalSeconds = int(it.Legs[len(it.Legs)-1].EstimatedEnd.Sub(it.Legs[0].EstimatedStart).Seconds())
		}
		it.WalkMeters = walkMeters
		// Lower score is better: duration + walking discomfort + transfer risk penalty.
		it.Score = float64(it.TotalSeconds) + (walkMeters * 0.4) + riskPenalty
	}

	sort.SliceStable(ranked, func(i, j int) bool {
		return ranked[i].Score < ranked[j].Score
	})

	if len(ranked) > 0 {
		ranked[0].TradeoffLabel = "reliable"
		for i := 1; i < len(ranked); i++ {
			if ranked[i].TradeoffLabel == "reliable" {
				ranked[i].TradeoffLabel = ""
			}
		}
	}
	return ranked
}
