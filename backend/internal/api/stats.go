package api

import (
	"context"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/Adis/steamlib-explorer/backend/internal/auth"
	"github.com/Adis/steamlib-explorer/backend/internal/gamestats"
	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

// StatsQueries is what the Game stats page reads.
type StatsQueries interface {
	ListGames(ctx context.Context, arg store.ListGamesParams) ([]store.ListGamesRow, error)
	PlaytimeHistory(ctx context.Context, steamID int64) ([]store.PlaytimeCheckpoint, error)
}

// me handles GET /api/me: the signed-in user, and the unfinished features
// switched on, so the frontend shows only those.
func me(features []string) http.HandlerFunc {
	if features == nil {
		features = []string{}
	}
	return func(w http.ResponseWriter, r *http.Request) {
		u, _ := auth.UserFrom(r.Context())
		writeJSON(w, http.StatusOK, struct {
			auth.User
			Features []string `json:"features"`
		}{u, features})
	}
}

// gameStats handles GET /api/stats: time played all time (no parameters), in
// a year (year=2025) or in a range of months (from=2025-03&to=2025-09, both
// included). Years and months are in the server's time zone, which for the
// desktop app is the user's.
func gameStats(q StatsQueries, now func() time.Time) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, _ := auth.UserFrom(r.Context())
		loc := time.Local
		period, all, err := parsePeriod(r, loc)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		games, err := q.ListGames(r.Context(), store.ListGamesParams{SteamID: int64(u.SteamID), Sort: "name", PageLimit: 1_000_000})
		if err != nil {
			slog.Error("game stats: list games", "error", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
			return
		}
		history, err := q.PlaytimeHistory(r.Context(), int64(u.SteamID))
		if err != nil {
			slog.Error("game stats: play time history", "error", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
			return
		}
		var stats gamestats.Stats
		if all {
			stats = gamestats.AllTime(games, history, loc)
		} else {
			stats = gamestats.ForPeriod(games, history, period, now(), loc)
		}
		// A year's tracker shows that year; the others the last 12 months.
		year := 0
		if y := r.URL.Query().Get("year"); y != "" {
			year = period.From.Year()
		}
		stats.Days = gamestats.Daily(history, gamestats.TrackerPeriod(year, now(), loc), loc)
		writeJSON(w, http.StatusOK, stats)
	}
}

type badRequest string

func (e badRequest) Error() string { return string(e) }

func parsePeriod(r *http.Request, loc *time.Location) (gamestats.Period, bool, error) {
	q := r.URL.Query()
	year, from, to := q.Get("year"), q.Get("from"), q.Get("to")
	switch {
	case year == "" && from == "" && to == "":
		return gamestats.Period{}, true, nil
	case year != "":
		y, err := strconv.Atoi(year)
		if err != nil || y < 2003 || y > 9999 { // Steam started in 2003
			return gamestats.Period{}, false, badRequest("year must be a year such as 2025")
		}
		return gamestats.Year(y, loc), false, nil
	default:
		f, err1 := time.ParseInLocation("2006-01", from, loc)
		t, err2 := time.ParseInLocation("2006-01", to, loc)
		if err1 != nil || err2 != nil {
			return gamestats.Period{}, false, badRequest("from and to must be months such as 2025-03")
		}
		if t.Before(f) {
			return gamestats.Period{}, false, badRequest("to must not be before from")
		}
		return gamestats.Months(f.Year(), f.Month(), t.Year(), t.Month(), loc), false, nil
	}
}
