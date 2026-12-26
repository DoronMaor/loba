package routing

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sync"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
)

const (
	itineraryTTL           = time.Hour
	maxInMemoryItineraries = 500
)

var ErrNoProvider = errors.New("no routing candidate provider configured")

// PlanResponse is returned by POST /api/v1/routes/plan.
type PlanResponse struct {
	Source      string      `json:"source"`
	Itineraries []Itinerary `json:"itineraries"`
	PlannedAt   time.Time   `json:"plannedAt"`
}

// Service ranks route candidates, assigns stable IDs, and stores itineraries
// in a shared cache (Redis when configured) with a bounded in-memory fallback.
type Service struct {
	provider CandidateProvider
	source   string
	cache    cache.Cache

	mu    sync.RWMutex
	items map[string]Itinerary
	order []string
}

func NewService(provider CandidateProvider, source string, c cache.Cache) *Service {
	if c == nil {
		c = cache.Noop{}
	}
	if source == "" {
		if provider != nil {
			source = "otp"
		} else {
			source = "unavailable"
		}
	}
	return &Service{
		provider: provider,
		source:   source,
		cache:    c,
		items:    make(map[string]Itinerary),
	}
}

func (s *Service) Plan(ctx context.Context, req PlanRequest) (PlanResponse, error) {
	if !validCoord(req.OriginLat, -90, 90) || !validCoord(req.OriginLon, -180, 180) ||
		!validCoord(req.DestinationLat, -90, 90) || !validCoord(req.DestinationLon, -180, 180) {
		return PlanResponse{}, fmt.Errorf("invalid origin or destination coordinates")
	}
	if !req.DepartAt.IsZero() && !req.ArriveBy.IsZero() {
		return PlanResponse{}, fmt.Errorf("provide departAt or arriveBy")
	}
	if req.BuildingExitSeconds < 0 || req.BuildingExitSeconds > 2100 ||
		req.DestinationAccessSeconds < 0 || req.DestinationAccessSeconds > 600 {
		return PlanResponse{}, fmt.Errorf("invalid access time")
	}
	if req.DepartAt.IsZero() {
		req.DepartAt = time.Now().UTC()
	}
	if s == nil || s.provider == nil {
		return PlanResponse{Source: "unavailable", Itineraries: []Itinerary{}, PlannedAt: time.Now().UTC()}, ErrNoProvider
	}
	candidates, err := s.provider.FetchCandidates(ctx, req)
	if err != nil {
		return PlanResponse{}, err
	}
	ranked := RankItineraries(candidates, req.WalkingSpeedMPS)
	for i := range ranked {
		ranked[i].Source = s.source
		if ranked[i].ID == "" {
			ranked[i].ID = newItineraryID()
		}
		s.save(ctx, ranked[i])
	}
	return PlanResponse{
		Source:      s.source,
		Itineraries: ranked,
		PlannedAt:   time.Now().UTC(),
	}, nil
}

func (s *Service) GetItinerary(ctx context.Context, id string) (*Itinerary, bool) {
	if s == nil || id == "" {
		return nil, false
	}
	var cached Itinerary
	if s.cache.GetJSON(ctx, itineraryCacheKey(id), &cached) && cached.ID != "" {
		return &cached, true
	}
	s.mu.RLock()
	it, ok := s.items[id]
	s.mu.RUnlock()
	if !ok {
		return nil, false
	}
	return &it, true
}

func (s *Service) save(ctx context.Context, it Itinerary) {
	s.cache.SetJSON(ctx, itineraryCacheKey(it.ID), it, itineraryTTL)
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.items[it.ID]; !exists {
		if len(s.order) >= maxInMemoryItineraries {
			oldest := s.order[0]
			s.order = s.order[1:]
			delete(s.items, oldest)
		}
		s.order = append(s.order, it.ID)
	}
	s.items[it.ID] = it
}

func itineraryCacheKey(id string) string {
	return "itinerary:" + id
}

func validCoord(v, minV, maxV float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0) && v >= minV && v <= maxV
}

func newItineraryID() string {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("it-%d", time.Now().UnixNano())
	}
	return "it-" + hex.EncodeToString(b[:])
}
