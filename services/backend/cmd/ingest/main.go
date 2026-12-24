package main

import (
	"log/slog"
	"os"

	"github.com/DoronMaor/loba/services/backend/internal/platform/config"
	"github.com/DoronMaor/loba/services/backend/internal/platform/logging"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("invalid_config", slog.String("error", err.Error()))
		os.Exit(1)
	}
	logger := logging.New("loba-ingest", cfg.Environment, cfg.LogLevel)
	logger.Info("ingest_ready", slog.String("status", "milestone_2_gtfs_pipeline_pending"))
}
