package transit

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Ministry of Transport, Hatzav RAIL_STRATEGIC (CC BY).
// https://data.gov.il/he/datasets/ministry_of_transport/rail_strategic
const (
	railPackageShowURL     = "https://data.gov.il/api/3/action/package_show?id=rail_strategic"
	railDatastoreURLPrefix = "https://data.gov.il/api/3/action/datastore_search?resource_id="
)

type railSource struct {
	id, format, url string
	lastModified    *time.Time
	limit           int64
	validate        func([]byte) error
}

// RefreshRailStrategic discovers the current RAIL_STRATEGIC resources from the
// Ministry catalog and downloads each only on first fetch, resource replacement,
// or a changed last_modified timestamp. A failed request never replaces its last
// successful snapshot or blocks the GTFS schedule import.
func RefreshRailStrategic(ctx context.Context, pool *pgxpool.Pool, logger *slog.Logger) {
	client := &http.Client{Timeout: 25 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) >= 4 || !isAllowedRailURL(req.URL) {
			return http.ErrUseLastResponse
		}
		return nil
	}}
	sources, err := discoverRailSources(ctx, client, railPackageShowURL)
	if err != nil {
		logger.Warn("rail_strategic_discovery_failed", "reason", err.Error())
		return
	}
	for _, src := range sources {
		if ctx.Err() != nil {
			return
		}
		log := logger.With("format", src.format, "resource_id", src.id)
		var existingID string
		var existingMod *time.Time
		err := pool.QueryRow(ctx, `SELECT resource_id::text, source_last_modified FROM rail_strategic_sources WHERE format = $1`, src.format).
			Scan(&existingID, &existingMod)
		if err != nil && err != pgx.ErrNoRows {
			log.Warn("rail_strategic_lookup_failed")
			continue
		}
		if err == nil && !shouldFetchRailSource(existingID, existingMod, src) {
			if _, updErr := pool.Exec(ctx, `UPDATE rail_strategic_sources SET checked_at = now() WHERE format = $1`, src.format); updErr != nil {
				log.Warn("rail_strategic_touch_failed")
			}
			log.Info("rail_strategic_unchanged", "source_last_modified", src.lastModified)
			continue
		}
		data, err := fetchRailSource(ctx, client, src)
		if err != nil {
			log.Warn("rail_strategic_fetch_failed", "reason", err.Error())
			continue
		}
		sum := fmt.Sprintf("%x", sha256.Sum256(data))
		_, err = pool.Exec(ctx, `INSERT INTO rail_strategic_sources AS current_snapshot
            (resource_id, source_url, format, payload, sha256, source_last_modified) VALUES ($1,$2,$3,$4,$5,$6)
            ON CONFLICT (format) DO UPDATE SET
              resource_id=excluded.resource_id,
              checked_at=now(),
              source_url=excluded.source_url,
              source_last_modified=excluded.source_last_modified,
              sha256=excluded.sha256,
              changed_at=CASE WHEN current_snapshot.sha256=excluded.sha256 THEN current_snapshot.changed_at ELSE now() END,
              payload=CASE WHEN current_snapshot.sha256=excluded.sha256 THEN current_snapshot.payload ELSE excluded.payload END`,
			src.id, src.url, src.format, data, sum, src.lastModified)
		if err != nil {
			log.Warn("rail_strategic_store_failed")
			continue
		}
		log.Info("rail_strategic_checked", "bytes", len(data), "sha256", sum[:12], "source_last_modified", src.lastModified)
	}
}

func isAllowedRailURL(u *url.URL) bool {
	return u != nil && u.Scheme == "https" && (u.Host == "data.gov.il" || u.Host == "e.data.gov.il")
}

func parseCKANTime(raw string) *time.Time {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil
	}
	for _, layout := range []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02T15:04:05.999999999",
		"2006-01-02T15:04:05",
	} {
		if t, err := time.Parse(layout, s); err == nil {
			u := t.UTC()
			return &u
		}
	}
	return nil
}

func shouldFetchRailSource(existingID string, existingMod *time.Time, discovered railSource) bool {
	if existingID == "" || existingID != discovered.id {
		return true
	}
	if existingMod == nil || discovered.lastModified == nil {
		return true
	}
	return !discovered.lastModified.UTC().Equal(existingMod.UTC())
}

func discoverRailSources(ctx context.Context, client *http.Client, packageURL string) ([]railSource, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, packageURL, nil)
	if err != nil {
		return nil, fmt.Errorf("invalid catalog URL")
	}
	req.Header.Set("User-Agent", "loba-transit-ingest/0.1")
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("catalog request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("catalog HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, (2<<20)+1))
	if err != nil || len(body) > 2<<20 {
		return nil, fmt.Errorf("incomplete or oversized catalog response")
	}
	var pkg struct {
		Success bool `json:"success"`
		Result  struct {
			Resources []struct {
				ID              string `json:"id"`
				Name            string `json:"name"`
				Format          string `json:"format"`
				URL             string `json:"url"`
				LastModified    string `json:"last_modified"`
				DatastoreActive bool   `json:"datastore_active"`
			} `json:"resources"`
		} `json:"result"`
	}
	if json.Unmarshal(body, &pkg) != nil || !pkg.Success {
		return nil, fmt.Errorf("invalid catalog response")
	}

	var sources []railSource
	var foundSegments, foundShape bool
	for _, r := range pkg.Result.Resources {
		if r.ID == "" {
			continue
		}
		if !foundSegments && r.DatastoreActive && strings.EqualFold(r.Format, "CSV") {
			foundSegments = true
			sources = append(sources, railSource{
				id:           r.ID,
				format:       "segments",
				url:          railDatastoreURLPrefix + url.QueryEscape(r.ID) + "&limit=5000",
				lastModified: parseCKANTime(r.LastModified),
				limit:        4 << 20,
				validate:     validateRailSegments,
			})
			continue
		}
		if !foundShape && strings.EqualFold(r.Format, "SHP") {
			parsedURL, parseErr := url.Parse(r.URL)
			if parseErr != nil || !isAllowedRailURL(parsedURL) {
				continue
			}
			// CKAN catalog links to e.data.gov.il (SSO editor host); rewrite to data.gov.il for public downloads.
			if parsedURL.Host == "e.data.gov.il" {
				parsedURL.Host = "data.gov.il"
			}
			foundShape = true
			sources = append(sources, railSource{
				id:           r.ID,
				format:       "shp_zip",
				url:          parsedURL.String(),
				lastModified: parseCKANTime(r.LastModified),
				limit:        16 << 20,
				validate:     validateRailShape,
			})
		}
	}
	if len(sources) == 0 {
		return nil, fmt.Errorf("no matching rail_strategic resources found")
	}
	return sources, nil
}

func fetchRailSource(ctx context.Context, client *http.Client, src railSource) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, src.url, nil)
	if err != nil {
		return nil, fmt.Errorf("invalid source URL")
	}
	if src.format == "shp_zip" {
		req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
		req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
		req.Header.Set("Referer", "https://data.gov.il/he/datasets/ministry_of_transport/rail_strategic")
	} else {
		req.Header.Set("User-Agent", "loba-transit-ingest/0.1")
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, src.limit+1))
	if err != nil || int64(len(data)) > src.limit {
		return nil, fmt.Errorf("incomplete or oversized response")
	}
	if err := src.validate(data); err != nil {
		return nil, err
	}
	return data, nil
}

func validateRailSegments(data []byte) error {
	var page struct {
		Success bool
		Result  struct {
			Total   int
			Records []struct {
				ID     string `json:"OBJECTID"`
				Status string `json:"ISACTIVE"`
			}
		}
	}
	if json.Unmarshal(data, &page) != nil || !page.Success || page.Result.Total == 0 || page.Result.Total != len(page.Result.Records) {
		return fmt.Errorf("invalid or incomplete segment catalog")
	}
	seen := map[string]bool{}
	for _, r := range page.Result.Records {
		if r.ID == "" || seen[r.ID] || (r.Status != "פעיל" && r.Status != "לא פעיל") {
			return fmt.Errorf("invalid segment identity or status")
		}
		seen[r.ID] = true
	}
	return nil
}

func validateRailShape(data []byte) error {
	archive, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil || len(archive.File) > 100 {
		return fmt.Errorf("invalid shape archive")
	}
	var shp, dbf bool
	// Read only the geometry and attribute files, in memory, checking CRC.
	for _, f := range archive.File {
		name := strings.ToLower(path.Base(strings.ReplaceAll(f.Name, "\\", "/")))
		if name != "rail_strategic.shp" && name != "rail_strategic.dbf" {
			continue
		}
		if f.UncompressedSize64 > 64<<20 {
			return fmt.Errorf("oversized shape member")
		}
		reader, err := f.Open()
		if err != nil {
			return fmt.Errorf("unreadable shape member")
		}
		body, err := io.ReadAll(io.LimitReader(reader, (64<<20)+1))
		reader.Close()
		if err != nil || len(body) > 64<<20 {
			return fmt.Errorf("corrupt shape member")
		}
		if strings.HasSuffix(name, ".shp") {
			if shp || len(body) <= 100 || binary.BigEndian.Uint32(body) != 9994 ||
				int64(binary.BigEndian.Uint32(body[24:]))*2 != int64(len(body)) {
				return fmt.Errorf("invalid shapefile header")
			}
			switch binary.LittleEndian.Uint32(body[32:]) {
			case 3, 13, 23:
				shp = true
			default:
				return fmt.Errorf("expected polyline geometry")
			}
		} else {
			if dbf || len(body) < 65 || binary.LittleEndian.Uint32(body[4:]) == 0 {
				return fmt.Errorf("invalid shape attributes")
			}
			header := int(binary.LittleEndian.Uint16(body[8:]))
			if header > len(body) || header < 65 || !bytes.Contains(bytes.ToUpper(body[:header]), []byte("ISACTIVE")) {
				return fmt.Errorf("missing track status")
			}
			dbf = true
		}
	}
	if !shp || !dbf {
		return fmt.Errorf("missing shape or attribute file")
	}
	return nil
}
