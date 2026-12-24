package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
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

	_, err = conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			version TEXT PRIMARY KEY,
			checksum TEXT NOT NULL,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)
	`)
	if err != nil {
		logger.Error("create_migrations_table_failed", slog.String("error", err.Error()))
		os.Exit(1)
	}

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
			logger.Error("read_migration_failed", slog.String("file", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		sum := sha256.Sum256(raw)
		checksum := hex.EncodeToString(sum[:])

		var existing string
		err = conn.QueryRow(ctx, `SELECT checksum FROM schema_migrations WHERE version = $1`, name).Scan(&existing)
		if err == nil {
			if existing != checksum {
				logger.Error("migration_checksum_mismatch", slog.String("version", name))
				os.Exit(1)
			}
			continue
		}
		if err != pgx.ErrNoRows {
			logger.Error("check_migration_failed", slog.String("version", name), slog.String("error", err.Error()))
			os.Exit(1)
		}

		tx, err := conn.Begin(ctx)
		if err != nil {
			logger.Error("begin_tx_failed", slog.String("version", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		if _, err := tx.Exec(ctx, string(raw)); err != nil {
			_ = tx.Rollback(ctx)
			logger.Error("apply_migration_failed", slog.String("version", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)`, name, checksum); err != nil {
			_ = tx.Rollback(ctx)
			logger.Error("record_migration_failed", slog.String("version", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		if err := tx.Commit(ctx); err != nil {
			logger.Error("commit_migration_failed", slog.String("version", name), slog.String("error", err.Error()))
			os.Exit(1)
		}
		logger.Info("migration_applied", slog.String("version", name))
	}

	fmt.Println("migrations up to date")
}
