package cache

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/redis/go-redis/v9"
)

const opTimeout = 200 * time.Millisecond

// Cache defines a best-effort, fail-open JSON cache backed by Redis or a no-op stub.
type Cache interface {
	GetJSON(ctx context.Context, key string, dst any) bool
	SetJSON(ctx context.Context, key string, val any, ttl time.Duration)
}

// Noop disables caching when Redis is not configured.
type Noop struct{}

func (Noop) GetJSON(context.Context, string, any) bool           { return false }
func (Noop) SetJSON(context.Context, string, any, time.Duration) {}

// RedisCache wraps a go-redis client with bounded timeouts and fail-open error handling.
type RedisCache struct {
	client *redis.Client
	logger *slog.Logger
}

// NewRedis returns a fail-open RedisCache, or Noop when client is nil.
func NewRedis(client *redis.Client, logger *slog.Logger) Cache {
	if client == nil {
		return Noop{}
	}
	if logger == nil {
		logger = slog.Default()
	}
	return &RedisCache{client: client, logger: logger}
}

func (c *RedisCache) GetJSON(ctx context.Context, key string, dst any) bool {
	opCtx, cancel := context.WithTimeout(ctx, opTimeout)
	defer cancel()

	raw, err := c.client.Get(opCtx, key).Bytes()
	if err != nil {
		if !errors.Is(err, redis.Nil) {
			c.logger.Warn("cache_get_failed", slog.String("key", key), slog.String("error", err.Error()))
		}
		return false
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		c.logger.Warn("cache_unmarshal_failed", slog.String("key", key), slog.String("error", err.Error()))
		return false
	}
	return true
}

func (c *RedisCache) SetJSON(ctx context.Context, key string, val any, ttl time.Duration) {
	if ttl <= 0 {
		return
	}
	raw, err := json.Marshal(val)
	if err != nil {
		c.logger.Warn("cache_marshal_failed", slog.String("key", key), slog.String("error", err.Error()))
		return
	}
	opCtx, cancel := context.WithTimeout(ctx, opTimeout)
	defer cancel()

	if err := c.client.Set(opCtx, key, raw, ttl).Err(); err != nil {
		c.logger.Warn("cache_set_failed", slog.String("key", key), slog.String("error", err.Error()))
	}
}
