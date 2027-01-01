package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds validated runtime configuration for backend processes.
type Config struct {
	Environment        string
	HTTPAddr           string
	LogLevel           string
	DatabaseURL        string
	RedisURL           string
	NATSURL            string
	PredictionURL      string
	OTPURL             string
	ReadTimeout        time.Duration
	WriteTimeout       time.Duration
	ShutdownTimeout    time.Duration
	CORSAllowedOrigins []string
	RateLimitRPM       int
	TrustProxyHeaders  bool
}

// Load reads configuration from environment variables with safe local defaults.
func Load() (Config, error) {
	cfg := Config{
		Environment:        envOrDefault("LOBA_ENV", "development"),
		HTTPAddr:           envOrDefault("LOBA_HTTP_ADDR", ":8080"),
		LogLevel:           envOrDefault("LOBA_LOG_LEVEL", "info"),
		DatabaseURL:        os.Getenv("LOBA_DATABASE_URL"),
		RedisURL:           os.Getenv("LOBA_REDIS_URL"),
		NATSURL:            os.Getenv("LOBA_NATS_URL"),
		PredictionURL:      envOrDefault("LOBA_PREDICTION_URL", "http://prediction:8090"),
		OTPURL:             envOrDefault("LOBA_OTP_URL", "http://otp:8080"),
		ReadTimeout:        durationEnv("LOBA_HTTP_READ_TIMEOUT_SEC", 10*time.Second),
		WriteTimeout:       durationEnv("LOBA_HTTP_WRITE_TIMEOUT_SEC", 15*time.Second),
		ShutdownTimeout:    durationEnv("LOBA_SHUTDOWN_TIMEOUT_SEC", 10*time.Second),
		CORSAllowedOrigins: csvEnv("LOBA_CORS_ALLOWED_ORIGINS"),
		RateLimitRPM:       intEnv("LOBA_RATE_LIMIT_RPM", 120),
		TrustProxyHeaders:  os.Getenv("LOBA_TRUST_PROXY_HEADERS") == "true",
	}

	if cfg.HTTPAddr == "" {
		return Config{}, fmt.Errorf("LOBA_HTTP_ADDR must not be empty")
	}

	return cfg, nil
}

func csvEnv(key string) []string {
	raw := os.Getenv(key)
	if raw == "" {
		return nil
	}
	var out []string
	for _, part := range strings.Split(raw, ",") {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func intEnv(key string, fallback int) int {
	raw := os.Getenv(key)
	if raw == "" {
		return fallback
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < 0 {
		return fallback
	}
	return v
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
