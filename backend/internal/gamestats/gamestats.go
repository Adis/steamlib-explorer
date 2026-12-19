// Package gamestats works out the Game stats page: time played in a year, a
// range of months or all time.
//
// Steam reports only each game's total hours (plus the last two weeks), so
// time per period comes from the play time checkpoints every sync records:
// the hours a game gained between two syncs were played somewhere between
// them. Where in that gap is a guess, narrowed by what Steam does say: play
// ends at the game's last played date, and the last two weeks' minutes fall
// in the two weeks before the sync. The rest is spread evenly.
package gamestats

import (
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

// Period is the half-open time range [From, To).
type Period struct {
	From, To time.Time
}

// Year is the calendar year in loc.
func Year(y int, loc *time.Location) Period {
	return Period{time.Date(y, 1, 1, 0, 0, 0, 0, loc), time.Date(y+1, 1, 1, 0, 0, 0, 0, loc)}
}

// Months runs from the start of the first month to the end of the last.
func Months(fromYear int, fromMonth time.Month, toYear int, toMonth time.Month, loc *time.Location) Period {
	return Period{
		time.Date(fromYear, fromMonth, 1, 0, 0, 0, 0, loc),
		time.Date(toYear, toMonth+1, 1, 0, 0, 0, 0, loc),
	}
}

type Platforms struct {
	Windows int64 `json:"windows"`
	Mac     int64 `json:"mac"`
	Linux   int64 `json:"linux"`
	Deck    int64 `json:"deck"`
}

type Game struct {
	AppID           int64    `json:"appid"`
	Name            string   `json:"name"`
	HeaderImage     *string  `json:"header_image"`
	Minutes         int64    `json:"minutes"`
	FirstPlayed     bool     `json:"first_played"` // first ever play falls in the period
	ReviewScoreDesc *string  `json:"review_score_desc"`
	ReviewPct       *float64 `json:"review_pct"`
}

type Month struct {
	Month   string `json:"month"` // YYYY-MM
	Minutes int64  `json:"minutes"`
}

type Genre struct {
	Genre   string `json:"genre"`
	Minutes int64  `json:"minutes"`
}

type LastPlayed struct {
	AppID        int64     `json:"appid"`
	Name         string    `json:"name"`
	HeaderImage  *string   `json:"header_image"`
	LastPlayedAt time.Time `json:"last_played_at"`
}

// Stats is everything the page shows for one period, or all time.
type Stats struct {
	// From and To are the period (To exclusive); both nil for all time.
	From *time.Time `json:"from"`
	To   *time.Time `json:"to"`
	// TrackedSince is the first sync that recorded play time, LastSync the
	// latest; nil before any. Time played outside them isn't counted in a
	// period.
	TrackedSince *time.Time `json:"tracked_since"`
	LastSync     *time.Time `json:"last_sync"`
	// Years that have recorded play time or a game last played in them,
	// newest first, for the year buttons.
	Years        []int `json:"years"`
	LibraryGames int   `json:"library_games"`
	Minutes      int64 `json:"minutes"`
	GamesPlayed  int   `json:"games_played"`
	// FirstPlayed counts games played for the first time in the period
	// (periods only).
	FirstPlayed int       `json:"first_played"`
	Platforms   Platforms `json:"platforms"`
	// Games played, most played first.
	Games []Game `json:"games"`
	// Months in the period up to now, oldest first (periods only).
	Months []Month `json:"months"`
	// Genres by time in games that have them, most first. A game with two
	// genres counts for both.
	Genres []Genre `json:"genres"`
	// Games whose last played date falls in the period, latest first
	// (periods only). Steam keeps only the latest date, so this works for
	// years before tracking started too, but says nothing about hours.
	LastPlayed []LastPlayed `json:"last_played"`
	// Days is the activity tracker: minutes played per day, oldest first,
	// over the year asked for, or the last 12 months for all time and
	// month ranges. See Daily.
	Days []Day `json:"days"`
}

type Day struct {
	Date    string `json:"date"` // YYYY-MM-DD
	Minutes int64  `json:"minutes"`
}

// AllTime sums the library's totals as Steam reports them now.
func AllTime(games []store.ListGamesRow, history []store.PlaytimeCheckpoint, loc *time.Location) Stats {
	s := base(games, history, loc)
	var played []Game
	genres := map[string]float64{}
	for _, g := range games {
		if g.PlaytimeForever <= 0 {
			continue
		}
		played = append(played, toGame(g, int64(g.PlaytimeForever)))
		s.Minutes += int64(g.PlaytimeForever)
		for _, genre := range g.Genres {
			genres[genre] += float64(g.PlaytimeForever)
		}
	}
	// Per platform: each game's latest recorded totals. Every played game
	// has a row from the first sync that recorded play time.
	latest := map[int64]store.PlaytimeSample{}
	for _, c := range history {
		for _, g := range c.Games {
			latest[g.Appid] = g
		}
	}
	for _, g := range latest {
		s.Platforms.Windows += int64(g.PlaytimeWindows)
		s.Platforms.Mac += int64(g.PlaytimeMac)
		s.Platforms.Linux += int64(g.PlaytimeLinux)
		s.Platforms.Deck += int64(g.PlaytimeDeck)
	}
	s.Games = sortGames(played)
	s.GamesPlayed = len(played)
	s.Genres = sortGenres(genres)
	return s
}

// ForPeriod works out the time played in p from the recorded checkpoints.
// now ends the month list.
func ForPeriod(games []store.ListGamesRow, history []store.PlaytimeCheckpoint, p Period, now time.Time, loc *time.Location) Stats {
	s := base(games, history, loc)
	s.From, s.To = &p.From, &p.To

	months := monthStarts(p, now, loc)
	monthMinutes := make([]float64, len(months))
	perGame := map[int64]float64{}
	first := map[int64]bool{}
	var plat [4]float64

	prev := map[int64]store.PlaytimeSample{} // each game's latest row so far
	for i, c := range history {
		for _, g := range c.Games {
			before, seen := prev[g.Appid]
			prev[g.Appid] = g
			if i == 0 {
				continue // the first checkpoint holds play from before tracking began
			}
			delta := g.PlaytimeForever - before.PlaytimeForever
			if delta <= 0 {
				continue
			}
			spans := allocate(float64(delta), float64(min(g.Playtime2weeks, delta)), history[i-1].TakenAt, c.TakenAt, g.LastPlayedAt)
			in := overlap(spans, p.From, p.To)
			if in <= 0 {
				continue
			}
			perGame[g.Appid] += in
			if !seen {
				first[g.Appid] = true
			}
			for m, start := range months {
				monthMinutes[m] += overlap(spans, start, start.AddDate(0, 1, 0))
			}
			share := in / float64(delta)
			plat[0] += share * float64(max(0, g.PlaytimeWindows-before.PlaytimeWindows))
			plat[1] += share * float64(max(0, g.PlaytimeMac-before.PlaytimeMac))
			plat[2] += share * float64(max(0, g.PlaytimeLinux-before.PlaytimeLinux))
			plat[3] += share * float64(max(0, g.PlaytimeDeck-before.PlaytimeDeck))
		}
	}

	genres := map[string]float64{}
	var played []Game
	for _, g := range games {
		if m := perGame[g.Appid]; m >= 0.5 {
			pg := toGame(g, round(m))
			pg.FirstPlayed = first[g.Appid]
			played = append(played, pg)
			s.Minutes += pg.Minutes
			if pg.FirstPlayed {
				s.FirstPlayed++
			}
			for _, genre := range g.Genres {
				genres[genre] += m
			}
		}
		if g.LastPlayedAt != nil && !g.LastPlayedAt.Before(p.From) && g.LastPlayedAt.Before(p.To) {
			s.LastPlayed = append(s.LastPlayed, LastPlayed{
				AppID: g.Appid, Name: g.Name, HeaderImage: g.HeaderImage, LastPlayedAt: *g.LastPlayedAt,
			})
		}
	}
	s.Games = sortGames(played)
	s.GamesPlayed = len(played)
	s.Genres = sortGenres(genres)
	s.Platforms = Platforms{round(plat[0]), round(plat[1]), round(plat[2]), round(plat[3])}
	s.Months = make([]Month, len(months))
	for i, m := range months {
		s.Months[i] = Month{Month: m.Format("2006-01"), Minutes: round(monthMinutes[i])}
	}
	sort.SliceStable(s.LastPlayed, func(i, j int) bool { return s.LastPlayed[i].LastPlayedAt.After(s.LastPlayed[j].LastPlayedAt) })
	return s
}

func base(games []store.ListGamesRow, history []store.PlaytimeCheckpoint, loc *time.Location) Stats {
	s := Stats{LibraryGames: len(games), Games: []Game{}, Months: []Month{}, Genres: []Genre{}, LastPlayed: []LastPlayed{}, Days: []Day{}}
	years := map[int]bool{}
	if len(history) > 0 {
		first, last := history[0].TakenAt, history[len(history)-1].TakenAt
		s.TrackedSince, s.LastSync = &first, &last
		for y := first.In(loc).Year(); y <= last.In(loc).Year(); y++ {
			years[y] = true
		}
	}
	for _, g := range games {
		if g.LastPlayedAt != nil {
			years[g.LastPlayedAt.In(loc).Year()] = true
		}
	}
	s.Years = []int{}
	for y := range years {
		s.Years = append(s.Years, y)
	}
	slices.SortFunc(s.Years, func(a, b int) int { return b - a })
	return s
}

func toGame(g store.ListGamesRow, minutes int64) Game {
	return Game{
		AppID: g.Appid, Name: g.Name, HeaderImage: g.HeaderImage, Minutes: minutes,
		ReviewScoreDesc: g.ReviewScoreDesc, ReviewPct: g.ReviewPct,
	}
}

func sortGames(games []Game) []Game {
	if games == nil {
		return []Game{}
	}
	sort.SliceStable(games, func(i, j int) bool {
		if games[i].Minutes != games[j].Minutes {
			return games[i].Minutes > games[j].Minutes
		}
		return strings.ToLower(games[i].Name) < strings.ToLower(games[j].Name)
	})
	return games
}

func sortGenres(m map[string]float64) []Genre {
	out := []Genre{}
	for g, min := range m {
		if r := round(min); r > 0 {
			out = append(out, Genre{Genre: g, Minutes: r})
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Minutes != out[j].Minutes {
			return out[i].Minutes > out[j].Minutes
		}
		return out[i].Genre < out[j].Genre
	})
	return out
}

// span is play spread evenly over (start, end].
type span struct {
	start, end time.Time
	minutes    float64
}

const twoWeeks = 14 * 24 * time.Hour

// allocate places the minutes a game gained between two syncs (start, end].
// Play can't come after the last played date. The last two weeks' minutes
// (recent) fall in the two weeks before end; the rest before them.
func allocate(minutes, recent float64, start, end time.Time, lastPlayed *time.Time) []span {
	stop := end
	if lastPlayed != nil && lastPlayed.After(start) && lastPlayed.Before(end) {
		stop = *lastPlayed
	}
	recentFrom := end.Add(-twoWeeks)
	if !recentFrom.After(start) || recent <= 0 {
		return []span{{start, stop, minutes}} // the whole gap is within two weeks
	}
	if !stop.After(recentFrom) {
		// Last played before the two weeks: Steam's figure is stale.
		return []span{{start, stop, minutes}}
	}
	if recent >= minutes {
		return []span{{recentFrom, stop, minutes}}
	}
	return []span{{start, recentFrom, minutes - recent}, {recentFrom, stop, recent}}
}

// overlap is how many of the spans' minutes fall in [from, to).
func overlap(spans []span, from, to time.Time) float64 {
	var total float64
	for _, s := range spans {
		length := s.end.Sub(s.start)
		if length <= 0 {
			// A point in time (last played right at the previous sync).
			if !s.end.Before(from) && s.end.Before(to) {
				total += s.minutes
			}
			continue
		}
		lo, hi := maxTime(s.start, from), minTime(s.end, to)
		if hi.After(lo) {
			total += s.minutes * float64(hi.Sub(lo)) / float64(length)
		}
	}
	return total
}

// monthStarts lists the first moment of each month in p, up to now.
func monthStarts(p Period, now time.Time, loc *time.Location) []time.Time {
	var out []time.Time
	f := p.From.In(loc)
	for m := time.Date(f.Year(), f.Month(), 1, 0, 0, 0, 0, loc); m.Before(p.To) && !m.After(now); m = m.AddDate(0, 1, 0) {
		out = append(out, m)
	}
	return out
}

func round(f float64) int64 { return int64(f + 0.5) }

func maxTime(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}

func minTime(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}
	return b
}

// Daily returns the minutes played on each day of p, oldest first, from the
// recorded checkpoints, in the same way as ForPeriod. Readings an hour
// apart (while the app runs) put the hours on the right day; a longer gap
// between readings spreads them over the days in between.
func Daily(history []store.PlaytimeCheckpoint, p Period, loc *time.Location) []Day {
	f := p.From.In(loc)
	start := time.Date(f.Year(), f.Month(), f.Day(), 0, 0, 0, 0, loc)
	var days []time.Time
	for d := start; d.Before(p.To); d = d.AddDate(0, 0, 1) {
		days = append(days, d)
	}
	minutes := make([]float64, len(days))
	prev := map[int64]store.PlaytimeSample{}
	for i, c := range history {
		for _, g := range c.Games {
			before := prev[g.Appid]
			prev[g.Appid] = g
			if i == 0 {
				continue
			}
			delta := g.PlaytimeForever - before.PlaytimeForever
			if delta <= 0 {
				continue
			}
			spans := allocate(float64(delta), float64(min(g.Playtime2weeks, delta)), history[i-1].TakenAt, c.TakenAt, g.LastPlayedAt)
			from, to := history[i-1].TakenAt, c.TakenAt
			// Only the days the gap touches.
			lo := sort.Search(len(days), func(k int) bool { return !days[k].AddDate(0, 0, 1).Before(from) })
			for k := lo; k < len(days) && !days[k].After(to); k++ {
				minutes[k] += overlap(spans, days[k], days[k].AddDate(0, 0, 1))
			}
		}
	}
	out := make([]Day, len(days))
	for i, d := range days {
		out[i] = Day{Date: d.Format(time.DateOnly), Minutes: round(minutes[i])}
	}
	return out
}

// TrackerPeriod is the activity tracker's range: the year, or for all time
// and month ranges (year 0) the 12 months up to and including today.
func TrackerPeriod(year int, now time.Time, loc *time.Location) Period {
	if year != 0 {
		return Year(year, loc)
	}
	n := now.In(loc)
	end := time.Date(n.Year(), n.Month(), n.Day()+1, 0, 0, 0, 0, loc)
	return Period{From: end.AddDate(-1, 0, 0), To: end}
}
