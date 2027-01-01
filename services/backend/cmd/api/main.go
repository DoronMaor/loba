package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/cache"
	"github.com/DoronMaor/loba/services/backend/internal/platform/config"
	"github.com/DoronMaor/loba/services/backend/internal/platform/httpserver"
	"github.com/DoronMaor/loba/services/backend/internal/platform/logging"
	"github.com/DoronMaor/loba/services/backend/internal/realtime"
	"github.com/DoronMaor/loba/services/backend/internal/routing"
	"github.com/DoronMaor/loba/services/backend/internal/transit"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nats-io/nats.go"
	"github.com/redis/go-redis/v9"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("invalid_config", slog.String("error", err.Error()))
		os.Exit(1)
	}

	logger := logging.New("loba-api", cfg.Environment, cfg.LogLevel)
	checks := map[string]httpserver.ReadinessCheck{}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var transitStore *transit.Store
	if cfg.DatabaseURL != "" {
		pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
		if err != nil {
			logger.Error("postgres_init_failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
		defer pool.Close()
		checks["postgres"] = pool.Ping
		transitStore = transit.NewStore(pool)
	}

	var appCache cache.Cache = cache.Noop{}
	if cfg.RedisURL != "" {
		opts, err := redis.ParseURL(cfg.RedisURL)
		if err != nil {
			logger.Error("redis_url_invalid", slog.String("error", err.Error()))
			os.Exit(1)
		}
		rdb := redis.NewClient(opts)
		defer rdb.Close()
		checks["redis"] = func(c context.Context) error {
			return rdb.Ping(c).Err()
		}
		appCache = cache.NewRedis(rdb, logger)
		if transitStore != nil {
			transitStore.WithCache(appCache)
		}
	}

	var planner *routing.Service
	if os.Getenv("LOBA_ENABLE_SIMULATED_ROUTING") == "true" {
		provider := routing.NewSimulatedProvider()
		if transitStore != nil {
			provider = routing.NewCatalogSimulator(transitStore)
		}
		planner = routing.NewService(provider, "simulated", appCache)
	}
	tracker := realtime.NewTracker(3 * time.Minute)
	realtimeMode := os.Getenv("LOBA_REALTIME_MODE")
	if realtimeMode == "" {
		realtimeMode = string(realtime.StateUnavailable)
	}

	if cfg.NATSURL != "" {
		nc, err := nats.Connect(cfg.NATSURL)
		if err != nil {
			logger.Warn("nats_initial_connect_failed", slog.String("error", err.Error()))
			checks["nats"] = func(context.Context) error { return errors.New("nats disconnected") }
		} else {
			defer nc.Close()
			checks["nats"] = func(context.Context) error {
				if !nc.IsConnected() {
					return errors.New("nats disconnected")
				}
				return nil
			}
		}
	}

	devToken := os.Getenv("LOBA_DEV_API_TOKEN")
	if cfg.Environment == "production" && devToken != "" {
		logger.Error("invalid_config", slog.String("error", "LOBA_DEV_API_TOKEN must not be set in production"))
		os.Exit(1)
	}

	srv := &http.Server{
		Addr: cfg.HTTPAddr,
		Handler: httpserver.NewRouter(httpserver.Dependencies{
			Logger:             logger,
			Version:            "0.1.0",
			Environment:        cfg.Environment,
			Checks:             checks,
			TransitStore:       transitStore,
			Planner:            planner,
			VehicleTracker:     tracker,
			RealtimeCache:      appCache,
			RealtimeMode:       realtimeMode,
			DevAPIToken:        devToken,
			CORSAllowedOrigins: cfg.CORSAllowedOrigins,
			RateLimitRPM:       cfg.RateLimitRPM,
			TrustProxyHeaders:  cfg.TrustProxyHeaders,
			RequireAuth:        cfg.Environment == "production",
		}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       cfg.ReadTimeout,
		WriteTimeout:      cfg.WriteTimeout,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("api_listening", slog.String("addr", cfg.HTTPAddr))
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
		defer cancel()
		logger.Info("api_shutting_down")
		if err := srv.Shutdown(shutdownCtx); err != nil {
			logger.Error("api_shutdown_error", slog.String("error", err.Error()))
			os.Exit(1)
		}
	case err := <-errCh:
		logger.Error("api_server_error", slog.String("error", err.Error()))
		os.Exit(1)
	}
}
