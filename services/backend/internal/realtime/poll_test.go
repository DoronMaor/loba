package realtime

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestConditionalPolling304(t *testing.T) {
	const modified = "Mon, 02 Jan 2006 15:04:05 GMT"
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if calls == 1 {
			if r.Header.Get("If-None-Match") != "" {
				t.Error("validator on initial fetch")
			}
			w.Header().Set("ETag", `"ok"`)
			w.Header().Set("Last-Modified", modified)
			_, _ = w.Write([]byte("good"))
			return
		}
		if r.Header.Get("If-None-Match") != `"ok"` || r.Header.Get("If-Modified-Since") != modified {
			t.Error("accepted validators were not reused")
		}
		if calls == 2 {
			w.Header().Set("ETag", `"invalid"`)
			_, _ = w.Write([]byte("bad"))
			return
		}
		w.WriteHeader(http.StatusNotModified)
	}))
	defer server.Close()
	poller := Poller{Client: server.Client(), URL: server.URL}
	var observationTime time.Time
	decodes := 0
	accept := func(b []byte, at time.Time) error {
		decodes++
		if string(b) != "good" {
			return errors.New("malformed feed")
		}
		observationTime = at
		return nil
	}
	first, err := poller.Poll(context.Background(), accept)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := poller.Poll(context.Background(), accept); err == nil {
		t.Fatal("accepted invalid feed")
	}
	result, err := poller.Poll(context.Background(), accept)
	if err != nil || !result.Unchanged || decodes != 2 || !observationTime.Equal(first.CheckedAt) || result.CheckedAt.Before(first.CheckedAt) {
		t.Fatalf("result=%+v err=%v decodes=%d observation=%s", result, err, decodes, observationTime)
	}
}
