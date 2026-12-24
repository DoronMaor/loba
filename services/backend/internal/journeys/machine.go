package journeys

import (
	"fmt"
	"time"
)

type State string

const (
	StatePlanned              State = "planned"
	StatePreparing            State = "preparing"
	StateWalkingToStop        State = "walking_to_stop"
	StateWaiting              State = "waiting"
	StateBoarding             State = "boarding"
	StateOnVehicle            State = "on_vehicle"
	StateApproachingTransfer  State = "approaching_transfer"
	StateTransferring         State = "transferring"
	StateWalkingToDestination State = "walking_to_destination"
	StateRerouting            State = "rerouting"
	StateInterrupted          State = "interrupted"
	StateCompleted            State = "completed"
	StateCanceled             State = "canceled"
)

var allowedTransitions = map[State]map[State]bool{
	StatePlanned:              {StatePreparing: true, StateWalkingToStop: true, StateCanceled: true},
	StatePreparing:            {StateWalkingToStop: true, StateRerouting: true, StateCanceled: true},
	StateWalkingToStop:        {StateWaiting: true, StateRerouting: true, StateInterrupted: true, StateCanceled: true},
	StateWaiting:              {StateBoarding: true, StateRerouting: true, StateInterrupted: true, StateCanceled: true},
	StateBoarding:             {StateOnVehicle: true, StateWaiting: true, StateRerouting: true, StateCanceled: true},
	StateOnVehicle:            {StateApproachingTransfer: true, StateWalkingToDestination: true, StateRerouting: true, StateInterrupted: true, StateCompleted: true, StateCanceled: true},
	StateApproachingTransfer:  {StateTransferring: true, StateRerouting: true, StateInterrupted: true, StateCanceled: true},
	StateTransferring:         {StateWaiting: true, StateBoarding: true, StateRerouting: true, StateInterrupted: true, StateCanceled: true},
	StateWalkingToDestination: {StateCompleted: true, StateInterrupted: true, StateCanceled: true},
	StateRerouting:            {StateWalkingToStop: true, StateWaiting: true, StateOnVehicle: true, StateTransferring: true, StateInterrupted: true, StateCanceled: true},
	StateInterrupted:          {StateRerouting: true, StateCanceled: true, StateCompleted: true},
}

type Session struct {
	ID            string    `json:"id"`
	UserID        string    `json:"userId,omitempty"`
	PrivateRide   bool      `json:"privateRide"`
	State         State     `json:"state"`
	LastRerouteAt time.Time `json:"lastRerouteAt,omitempty"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

// Transition validates and applies a state change. Terminal states are idempotent for retries.
func (s *Session) Transition(next State, now time.Time) error {
	if s.State == next && (next == StateCompleted || next == StateCanceled) {
		return nil
	}
	allowed, ok := allowedTransitions[s.State]
	if !ok || !allowed[next] {
		return fmt.Errorf("invalid journey transition from %s to %s", s.State, next)
	}
	if next == StateRerouting && !s.LastRerouteAt.IsZero() && now.Sub(s.LastRerouteAt) < 90*time.Second {
		return fmt.Errorf("reroute suppressed by cooldown")
	}
	if next == StateRerouting {
		s.LastRerouteAt = now
	}
	s.State = next
	s.UpdatedAt = now
	return nil
}
