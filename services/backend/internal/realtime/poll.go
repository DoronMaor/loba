package realtime

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

const maxFeedBytes = 16 << 20

// Poller belongs to one resource. Call Poll serially for that resource.
type Poller struct {
	Client         *http.Client
	URL            string
	etag, modified string
}

type PollResult struct {
	CheckedAt  time.Time
	Unchanged  bool
	RetryAfter time.Duration
}

func (p *Poller) Poll(ctx context.Context, accept func([]byte, time.Time) error) (PollResult, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.URL, nil)
	if err != nil {
		return PollResult{}, errors.New("invalid feed request")
	}
	if p.etag != "" {
		req.Header.Set("If-None-Match", p.etag)
	}
	if p.modified != "" {
		req.Header.Set("If-Modified-Since", p.modified)
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		return PollResult{}, errors.New("feed request failed")
	}
	defer resp.Body.Close()
	result := PollResult{CheckedAt: time.Now().UTC()}
	switch resp.StatusCode {
	case http.StatusNotModified:
		if p.etag == "" && p.modified == "" {
			return result, errors.New("304 without an accepted validator")
		}
		result.Unchanged = true
		return result, nil
	case http.StatusOK:
	default:
		raw := resp.Header.Get("Retry-After")
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			result.RetryAfter = time.Duration(min(n, 86400)) * time.Second
		} else if at, err := http.ParseTime(raw); err == nil {
			result.RetryAfter = max(0, at.Sub(result.CheckedAt))
		}
		return result, fmt.Errorf("feed returned HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxFeedBytes+1))
	if err != nil {
		return result, errors.New("feed read failed")
	}
	if len(body) > maxFeedBytes {
		return result, errors.New("feed exceeded response size limit")
	}
	result.CheckedAt = time.Now().UTC()
	if err := accept(body, result.CheckedAt); err != nil {
		return result, err
	}
	p.etag, p.modified = resp.Header.Get("ETag"), resp.Header.Get("Last-Modified")
	return result, nil
}
