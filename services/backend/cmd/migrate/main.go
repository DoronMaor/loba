package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/DoronMaor/loba/services/backend/internal/platform/config"
	"github.com/DoronMaor/loba/services/backend/internal/platform/logging"
	"github.com/jackc/pgx/v5"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		slog.Error("invalid_config", slog.String("error", err.Error()))
		os.Exit(1)
	}
	logger := logging.New("loba-migrate", cfg.Environment, cfg.LogLevel)

	if cfg.DatabaseURL == "" {
		logger.Error("missing_database_url")
		os.Exit(1)
	}

	migrationsDir := os.Getenv("LOBA_MIGRATIONS_DIR")
	if migrationsDir == "" {
		migrationsDir = "migrations"
	}

	ctx := context.Background()
	conn, err := pgx.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		logger.Error("postgres_connect_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}
	defer conn.Close(ctx)

	entries, err := os.ReadDir(migrationsDir)
	if err != nil {
		logger.Error("read_migrations_dir_failed", slog.String("dir", migrationsDir), slog.String("error", err.Error()))
		os.Exit(1)
	}

	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	for _, name := range files {
		raw, err := os.ReadFile(filepath.Join(migrationsDir, name))
		if err != nil {
			logger.Error("read_schema_failed", slog.String("file", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		if _, err := conn.Exec(ctx, string(raw)); err != nil {
			logger.Error("apply_schema_failed", slog.String("file", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		logger.Info("schema_applied", slog.String("file", name))
	}

	fmt.Println("schema up to date")
}
