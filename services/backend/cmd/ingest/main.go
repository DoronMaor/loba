package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"
	_ "time/tzdata" // Keep the schedule available in containers without system zoneinfo.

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

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("postgres_connect_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer pool.Close()

	if len(os.Args) == 2 && os.Args[1] == "--backfill-labels" {
		runCtx, cancel := context.WithTimeout(ctx, 30*time.Minute)
		defer cancel()
		if err := transit.BackfillActiveLabels(runCtx, pool); err != nil {
			logger.Error("gtfs_label_backfill_failed", slog.String("error", err.Error()))
			os.Exit(1)
		}
		logger.Info("gtfs_label_backfill_complete")
		return
	}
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

	importTimeout := 60 * time.Minute
	if raw := os.Getenv("LOBA_GTFS_IMPORT_TIMEOUT_MINUTES"); raw != "" {
		if minutes, parseErr := strconv.Atoi(raw); parseErr == nil && minutes > 0 && minutes <= 1440 {
			importTimeout = time.Duration(minutes) * time.Minute
		} else {
			logger.Warn("invalid_gtfs_import_timeout", slog.Int("default_minutes", 60))
		}
	}
	runOnce := func() {
		transit.RefreshRailStrategic(ctx, pool, logger)
		runCtx, cancel := context.WithTimeout(ctx, importTimeout)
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

	location, err := time.LoadLocation("Asia/Jerusalem")
	if err != nil {
		logger.Error("gtfs_scheduler_timezone_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	refreshTime := os.Getenv("LOBA_GTFS_REFRESH_TIME")
	if refreshTime == "" {
		refreshTime = defaultRefreshTime
	}
	daily, ok := parseRefreshTime(refreshTime)
	if !ok {
		logger.Warn("invalid_gtfs_refresh_time", slog.String("value", refreshTime), slog.String("default", defaultRefreshTime))
		refreshTime = defaultRefreshTime
		daily, _ = parseRefreshTime(refreshTime)
	}

	logger.Info("gtfs_scheduler_started", slog.String("refresh_time", refreshTime), slog.String("timezone", location.String()))
	runOnce()

	for ctx.Err() == nil {
		next := nextRefresh(time.Now().In(location), daily)
		logger.Info("gtfs_refresh_scheduled", slog.Time("next_run", next))
		timer := time.NewTimer(time.Until(next))
		select {
		case <-ctx.Done():
			timer.Stop()
		case <-timer.C:
			runOnce()
		}
	}
	logger.Info("gtfs_scheduler_stopped")
}

const defaultRefreshTime = "04:00"

func parseRefreshTime(value string) (time.Time, bool) {
	clock, err := time.Parse("15:04", value)
	return clock, err == nil && clock.Format("15:04") == value
}

// nextRefresh calculates the next local calendar occurrence, including across DST.
func nextRefresh(now, clock time.Time) time.Time {
	y, m, d := now.Date()
	loc := now.Location()
	today := time.Date(y, m, d, clock.Hour(), clock.Minute(), 0, 0, loc)
	if today.After(now) {
		return today
	}
	return time.Date(y, m, d+1, clock.Hour(), clock.Minute(), 0, 0, loc)
}
