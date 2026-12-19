package api

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/Adis/steamlib-explorer/backend/internal/auth"
	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

type fakeStats struct{ gotLimit int32 }

func (f *fakeStats) ListGames(_ context.Context, p store.ListGamesParams) ([]store.ListGamesRow, error) {
	f.gotLimit = p.PageLimit
	last := time.Date(2025, 6, 1, 12, 0, 0, 0, time.Local)
	return []store.ListGamesRow{{Appid: 1, Name: "Alpha", PlaytimeForever: 120, LastPlayedAt: &last}}, nil
}

func (f *fakeStats) PlaytimeHistory(context.Context, int64) ([]store.PlaytimeCheckpoint, error) {
	return []store.PlaytimeCheckpoint{}, nil
}

func signedIn(r *http.Request) *http.Request {
	return r.WithContext(auth.WithUser(r.Context(), auth.User{SteamID: 42, PersonaName: "Gamer"}))
}

func TestMeListsFeatures(t *testing.T) {
	rec := httptest.NewRecorder()
	me([]string{"game-stats"})(rec, signedIn(httptest.NewRequest(http.MethodGet, "/api/me", nil)))
	if body := rec.Body.String(); !strings.Contains(body, `"steam_id":"42"`) || !strings.Contains(body, `"features":["game-stats"]`) {
		t.Errorf("body = %s", body)
	}
	rec = httptest.NewRecorder()
	me(nil)(rec, signedIn(httptest.NewRequest(http.MethodGet, "/api/me", nil)))
	if !strings.Contains(rec.Body.String(), `"features":[]`) {
		t.Errorf("no features: body = %s", rec.Body.String())
	}
}

func TestGameStats(t *testing.T) {
	now := func() time.Time { return time.Date(2026, 3, 1, 0, 0, 0, 0, time.Local) }
	for query, want := range map[string]int{
		"":                         http.StatusOK,
		"?year=2025":               http.StatusOK,
		"?from=2025-03&to=2025-09": http.StatusOK,
		"?year=abc":                http.StatusBadRequest,
		"?year=1999":               http.StatusBadRequest,
		"?from=2025-09&to=2025-03": http.StatusBadRequest,
		"?from=2025-3":             http.StatusBadRequest,
	} {
		f := &fakeStats{}
		rec := httptest.NewRecorder()
		gameStats(f, now)(rec, signedIn(httptest.NewRequest(http.MethodGet, "/api/stats"+query, nil)))
		if rec.Code != want {
			t.Errorf("GET /api/stats%s = %d, want %d (%s)", query, rec.Code, want, rec.Body.String())
			continue
		}
		if want != http.StatusOK {
			continue
		}
		if f.gotLimit < 100_000 {
			t.Errorf("games read with limit %d, want the whole library", f.gotLimit)
		}
		var body struct {
			Minutes    int64             `json:"minutes"`
			From       *string           `json:"from"`
			LastPlayed []json.RawMessage `json:"last_played"`
			Days       []struct {
				Date string `json:"date"`
			} `json:"days"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if query == "" && (body.Minutes != 120 || body.From != nil) {
			t.Errorf("all time = %+v", body)
		}
		if query == "?year=2025" && (body.From == nil || len(body.LastPlayed) != 1) {
			t.Errorf("2025 = %+v", body)
		}
		// A year's tracker is that year; otherwise the last 12 months.
		wantDays, first := 365, "2025-03-02" // up to and including today, 1 Mar 2026
		if query == "?year=2025" {
			wantDays, first = 365, "2025-01-01"
		}
		if len(body.Days) != wantDays || body.Days[0].Date != first {
			t.Errorf("%q: %d days from %v, want %d from %s", query, len(body.Days), body.Days[:1], wantDays, first)
		}
	}
}

// The stats route exists only when the feature is on.
func TestStatsRouteNeedsFeature(t *testing.T) {
	has := func(d Deps) bool {
		found := false
		_ = chi.Walk(NewRouter(d).(chi.Routes), func(method, route string, _ http.Handler, _ ...func(http.Handler) http.Handler) error {
			if method == http.MethodGet && route == "/api/stats" {
				found = true
			}
			return nil
		})
		return found
	}
	if has(Deps{DB: fakeDB{}, Auth: &auth.Service{}}) {
		t.Error("/api/stats is served with the feature off")
	}
	if !has(Deps{DB: fakeDB{}, Auth: &auth.Service{}, Stats: &fakeStats{}}) {
		t.Error("/api/stats is missing with the feature on")
	}
}
