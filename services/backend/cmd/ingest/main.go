package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/DoronMaor/loba/services/backend/internal/platform/config"
	"github.com/DoronMaor/loba/services/backend/internal/platform/logging"
	"github.com/DoronMaor/loba/services/backend/internal/transit"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("invalid_config", slog.String("error", err.Error()))
		os.Exit(1)
	}
	logger := logging.New("loba-ingest", cfg.Environment, cfg.LogLevel)

	if cfg.DatabaseURL == "" {
		logger.Error("missing_database_url")
		os.Exit(1)
	}

	gtfsURL := os.Getenv("LOBA_GTFS_URL")
	if gtfsURL == "" {
		gtfsURL = transit.DefaultIsraelGTFSURL
	}

	intervalHours := 24
	if raw := os.Getenv("LOBA_GTFS_REFRESH_INTERVAL_HOURS"); raw != "" {
		if h, err := strconv.Atoi(raw); err == nil && h > 0 {
			intervalHours = h
		} else {
			logger.Warn("invalid_gtfs_refresh_interval", slog.String("value", raw), slog.Int("default_hours", intervalHours))
		}
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("postgres_connect_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer pool.Close()

	if len(os.Args) == 2 && os.Args[1] == "--backfill-shapes" {
		runCtx, cancel := context.WithTimeout(ctx, 30*time.Minute)
		defer cancel()
		if err := transit.BackfillActiveShapes(runCtx, pool); err != nil {
			logger.Error("gtfs_shape_backfill_failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
		logger.Info("gtfs_shape_backfill_complete")
		return
	}

	runOnce := func() {
		runCtx, cancel := context.WithTimeout(ctx, 30*time.Minute)
		defer cancel()
		res, err := transit.IngestGTFSFromURL(runCtx, pool, gtfsURL, logger)
		if err != nil {
			logger.Error("gtfs_ingest_failed", slog.String("error", err.Error()))
			return
		}
		logger.Info("gtfs_ingest_finished",
			slog.Int64("version_id", res.VersionID),
			slog.Bool("skipped", res.Skipped),
			slog.Int("stops", res.Stops),
			slog.Int("routes", res.Routes),
		)
	}

	logger.Info("gtfs_scheduler_started", slog.Int("interval_hours", intervalHours), slog.String("url", gtfsURL))
	runOnce()

	ticker := time.NewTicker(time.Duration(intervalHours) * time.Hour)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			logger.Info("gtfs_scheduler_stopped")
			return
		case <-ticker.C:
			runOnce()
		}
	}
}
