package config

import (
	"fmt"
	"os"
	"strconv"
	"time"
)

// Config holds validated runtime configuration for backend processes.
type Config struct {
	Environment     string
	HTTPAddr        string
	LogLevel        string
	DatabaseURL     string
	RedisURL        string
	NATSURL         string
	PredictionURL   string
	OTPURL          string
	ReadTimeout     time.Duration
	WriteTimeout    time.Duration
	ShutdownTimeout time.Duration
}

// Load reads configuration from environment variables with safe local defaults.
func Load() (Config, error) {
	cfg := Config{
		Environment:     envOrDefault("LOBA_ENV", "development"),
		HTTPAddr:        envOrDefault("LOBA_HTTP_ADDR", ":8080"),
		LogLevel:        envOrDefault("LOBA_LOG_LEVEL", "info"),
		DatabaseURL:     os.Getenv("LOBA_DATABASE_URL"),
		RedisURL:        os.Getenv("LOBA_REDIS_URL"),
		NATSURL:         os.Getenv("LOBA_NATS_URL"),
		PredictionURL:   envOrDefault("LOBA_PREDICTION_URL", "http://prediction:8090"),
		OTPURL:          envOrDefault("LOBA_OTP_URL", "http://otp:8080"),
		ReadTimeout:     durationEnv("LOBA_HTTP_READ_TIMEOUT_SEC", 10*time.Second),
		WriteTimeout:    durationEnv("LOBA_HTTP_WRITE_TIMEOUT_SEC", 15*time.Second),
		ShutdownTimeout: durationEnv("LOBA_SHUTDOWN_TIMEOUT_SEC", 10*time.Second),
	}

	if cfg.HTTPAddr == "" {
		return Config{}, fmt.Errorf("LOBA_HTTP_ADDR must not be empty")
	}

	return cfg, nil
}

func envOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func durationEnv(key string, fallback time.Duration) time.Duration {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	sec, err := strconv.Atoi(raw)
	if err != nil || sec <= 0 {
		return fallback
	}
	return time.Duration(sec) * time.Second
}
