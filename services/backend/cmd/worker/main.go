package main

import (
	"context"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
	"github.com/DoronMaor/loba/services/backend/internal/platform/config"
	"github.com/DoronMaor/loba/services/backend/internal/platform/logging"
	"github.com/DoronMaor/loba/services/backend/internal/realtime"
	"github.com/DoronMaor/loba/services/backend/internal/transit"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("invalid_config", slog.String("error", err.Error()))
		os.Exit(1)
	}
	logger := logging.New("loba-worker", cfg.Environment, cfg.LogLevel)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	logger.Info("worker_started")
	if !run(ctx, cfg, logger) {
		os.Exit(1)
	}
	logger.Info("worker_stopped")
}

func run(ctx context.Context, cfg config.Config, logger *slog.Logger) bool {
	raw := os.Getenv("LOBA_GTFS_RT_URL")
	if raw == "" {
		logger.Info("realtime_feed_disabled")
		<-ctx.Done()
		return true
	}
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "https" && !(cfg.Environment != "production" && u.Scheme == "http")) {
		logger.Error("invalid_realtime_feed_url")
		return false
	}
	if cfg.DatabaseURL == "" || cfg.RedisURL == "" {
		logger.Error("realtime_worker_requires_postgres_and_redis")
		return false
	}
	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("realtime_postgres_configuration_failed")
		return false
	}
	defer pool.Close()
	opts, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		logger.Error("realtime_redis_configuration_failed")
		return false
	}
	redisClient := redis.NewClient(opts)
	defer redisClient.Close()

	var index atomic.Pointer[transit.LiveIndex]
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		refreshIndex(ctx, pool, &index, logger)
	}()
	mode := realtime.StateSimulated
	if os.Getenv("LOBA_REALTIME_MODE") == string(realtime.StateLive) {
		mode = realtime.StateLive
	}
	pipeline := realtime.Pipeline{
		Poller: &realtime.Poller{URL: raw, Client: &http.Client{
			Timeout:       10 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		}},
		Adapter: realtime.GTFSRealtime{Source: "gtfs-rt"},
		Source:  "gtfs-rt", Mode: mode,
		Interval: seconds("LOBA_GTFS_RT_POLL_SECONDS", 20),
		MaxAge:   seconds("LOBA_GTFS_RT_MAX_AGE_SECONDS", 180),
		Cache:    cache.NewRedis(redisClient, logger), Index: &index, Logger: logger,
	}
	pipeline.Run(ctx)
	<-stopped
	return true
}

func refreshIndex(ctx context.Context, pool *pgxpool.Pool, index *atomic.Pointer[transit.LiveIndex], logger *slog.Logger) {
	store := transit.NewStore(pool)
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		buildCtx, cancel := context.WithTimeout(ctx, 3*time.Minute)
		active, _ := store.ActiveDataset(buildCtx)
		if current := index.Load(); active != nil && (current == nil || current.Version != active.ID) {
			candidate, err := transit.LoadLiveIndex(buildCtx, pool, active.ID)
			if err != nil {
				logger.Warn("realtime_index_load_failed", "version", active.ID, "reason", err)
			} else if latest, _ := store.ActiveDataset(buildCtx); latest != nil && latest.ID == candidate.Version {
				index.Store(candidate)
				logger.Info("realtime_index_published", "version", candidate.Version, "trips", len(candidate.Trips))
			}
		}
		cancel()
		timer.Reset(10 * time.Second)
	}
}

func seconds(name string, fallback int) time.Duration {
	n, err := strconv.Atoi(os.Getenv(name))
	if err != nil || n < 1 || n > 86400 {
		n = fallback
	}
	return time.Duration(n) * time.Second
}
