package gamestats

import (
	"math"
	"testing"
	"time"

	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

var utc = time.UTC

func day(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 12, 0, 0, 0, utc) }

func ptr[T any](v T) *T { return &v }

func library() []store.ListGamesRow {
	return []store.ListGamesRow{
		{Appid: 1, Name: "Alpha", Genres: []string{"Action", "Indie"}, PlaytimeForever: 700, LastPlayedAt: ptr(day(2026, 2, 10))},
		{Appid: 2, Name: "Beta", Genres: []string{"Strategy"}, PlaytimeForever: 300, LastPlayedAt: ptr(day(2026, 3, 5))},
		{Appid: 3, Name: "Gamma", Genres: []string{"Indie"}, LastPlayedAt: nil},
		{Appid: 4, Name: "Old favourite", Genres: []string{"Action"}, PlaytimeForever: 50, LastPlayedAt: ptr(day(2019, 6, 1))},
	}
}

// Tracking starts on 1 Jan 2026 with Alpha at 100 and Old favourite at 50.
// Alpha gains 600 by 1 Mar (last played 10 Feb); Beta is new, 300 by 6 Mar,
// all within the last two weeks.
func history() []store.PlaytimeCheckpoint {
	return []store.PlaytimeCheckpoint{
		{TakenAt: day(2026, 1, 1), Games: []store.PlaytimeSample{
			{Appid: 1, PlaytimeForever: 100, PlaytimeWindows: 100},
			{Appid: 4, PlaytimeForever: 50, PlaytimeWindows: 50},
		}},
		{TakenAt: day(2026, 3, 1), Games: []store.PlaytimeSample{
			{Appid: 1, PlaytimeForever: 700, PlaytimeWindows: 100, PlaytimeDeck: 600, LastPlayedAt: ptr(day(2026, 2, 10))},
		}},
		{TakenAt: day(2026, 3, 6), Games: []store.PlaytimeSample{
			{Appid: 2, PlaytimeForever: 300, Playtime2weeks: 300, PlaytimeLinux: 300, LastPlayedAt: ptr(day(2026, 3, 5))},
		}},
	}
}

func TestAllTime(t *testing.T) {
	s := AllTime(library(), history(), utc)
	if s.Minutes != 1050 || s.GamesPlayed != 3 || s.LibraryGames != 4 {
		t.Errorf("totals = %d minutes, %d played of %d", s.Minutes, s.GamesPlayed, s.LibraryGames)
	}
	if s.Games[0].AppID != 1 || s.Games[1].AppID != 2 || s.Games[2].AppID != 4 {
		t.Errorf("games order = %+v", s.Games)
	}
	if s.Platforms != (Platforms{Windows: 150, Linux: 300, Deck: 600}) {
		t.Errorf("platforms = %+v", s.Platforms)
	}
	if s.Genres[0] != (Genre{"Action", 750}) || s.Genres[1] != (Genre{"Indie", 700}) || s.Genres[2] != (Genre{"Strategy", 300}) {
		t.Errorf("genres = %+v", s.Genres)
	}
	if want := []int{2026, 2019}; len(s.Years) != 2 || s.Years[0] != want[0] || s.Years[1] != want[1] {
		t.Errorf("years = %v, want %v", s.Years, want)
	}
	if s.TrackedSince == nil || !s.TrackedSince.Equal(day(2026, 1, 1)) || !s.LastSync.Equal(day(2026, 3, 6)) {
		t.Errorf("tracked %v to %v", s.TrackedSince, s.LastSync)
	}
}

func TestYear(t *testing.T) {
	s := ForPeriod(library(), history(), Year(2026, utc), day(2026, 3, 20), utc)
	// The 100 and 50 minutes from before tracking began don't count.
	if s.Minutes != 900 || s.GamesPlayed != 2 || s.FirstPlayed != 1 {
		t.Errorf("totals = %d minutes, %d played, %d first played", s.Minutes, s.GamesPlayed, s.FirstPlayed)
	}
	if s.Games[0].AppID != 1 || s.Games[0].Minutes != 600 || s.Games[0].FirstPlayed || !s.Games[1].FirstPlayed {
		t.Errorf("games = %+v", s.Games)
	}
	if s.Platforms != (Platforms{Linux: 300, Deck: 600}) {
		t.Errorf("platforms = %+v", s.Platforms)
	}
	// Alpha's 600 spread from 1 Jan to its last play on 10 Feb (40 days):
	// 30 days in January. Beta's 300 inside its 5 days before 6 March, up to
	// 5 March. Months stop at now (March).
	jan, feb := int64(math.Round(600*30.5/40)), int64(math.Round(600*9.5/40))
	want := []Month{{"2026-01", jan}, {"2026-02", feb}, {"2026-03", 300}}
	if len(s.Months) != 3 {
		t.Fatalf("months = %+v", s.Months)
	}
	for i := range want {
		if s.Months[i].Month != want[i].Month || absDiff(s.Months[i].Minutes, want[i].Minutes) > 1 {
			t.Errorf("month %d = %+v, want about %+v", i, s.Months[i], want[i])
		}
	}
	if len(s.LastPlayed) != 2 || s.LastPlayed[0].AppID != 2 || s.LastPlayed[1].AppID != 1 {
		t.Errorf("last played = %+v", s.LastPlayed)
	}
}

func TestMonthRange(t *testing.T) {
	s := ForPeriod(library(), history(), Months(2026, 2, 2026, 2, utc), day(2026, 3, 20), utc)
	if len(s.Games) != 1 || s.Games[0].AppID != 1 || absDiff(s.Games[0].Minutes, int64(math.Round(600*9.5/40))) > 1 {
		t.Errorf("February games = %+v", s.Games)
	}
	if len(s.Months) != 1 || s.Months[0].Month != "2026-02" {
		t.Errorf("months = %+v", s.Months)
	}
}

// A year before tracking began has no hours, but still lists what was last
// played then.
func TestYearBeforeTracking(t *testing.T) {
	s := ForPeriod(library(), history(), Year(2019, utc), day(2026, 3, 20), utc)
	if s.Minutes != 0 || len(s.Games) != 0 {
		t.Errorf("2019 = %d minutes, %+v", s.Minutes, s.Games)
	}
	if len(s.LastPlayed) != 1 || s.LastPlayed[0].AppID != 4 {
		t.Errorf("last played in 2019 = %+v", s.LastPlayed)
	}
	if len(s.Months) != 12 {
		t.Errorf("months = %d, want 12", len(s.Months))
	}
}

func TestNoHistory(t *testing.T) {
	s := ForPeriod(library(), nil, Year(2026, utc), day(2026, 3, 20), utc)
	if s.TrackedSince != nil || s.Minutes != 0 || s.Games == nil || s.Genres == nil {
		t.Errorf("stats without history = %+v", s)
	}
}

// Over a long gap, the last two weeks' minutes fall in the two weeks before
// the sync and the rest before them.
func TestAllocateLongGap(t *testing.T) {
	start, end := day(2026, 1, 1), day(2026, 3, 1)
	spans := allocate(1000, 400, start, end, ptr(end))
	recentFrom := end.Add(-twoWeeks)
	if got := overlap(spans, recentFrom, end.Add(time.Second)); math.Abs(got-400) > 0.01 {
		t.Errorf("last two weeks = %v, want 400", got)
	}
	if got := overlap(spans, start, recentFrom); math.Abs(got-600) > 0.01 {
		t.Errorf("before = %v, want 600", got)
	}
}

func absDiff(a, b int64) int64 {
	if a > b {
		return a - b
	}
	return b - a
}

// Readings an hour apart put the hours on the day they were played; the
// first reading's totals are from before tracking and count nowhere.
func TestDailyHourlyReadings(t *testing.T) {
	at := func(d, h int) time.Time { return time.Date(2026, 3, d, h, 0, 0, 0, utc) }
	h := []store.PlaytimeCheckpoint{
		{TakenAt: at(1, 8), Games: []store.PlaytimeSample{{Appid: 1, PlaytimeForever: 500}}},
		{TakenAt: at(2, 20)},
		{TakenAt: at(2, 21), Games: []store.PlaytimeSample{{Appid: 1, PlaytimeForever: 560, Playtime2weeks: 60, LastPlayedAt: ptr(at(2, 21))}}},
		{TakenAt: at(4, 22)},
		{TakenAt: at(4, 23), Games: []store.PlaytimeSample{
			{Appid: 1, PlaytimeForever: 590, Playtime2weeks: 90, LastPlayedAt: ptr(at(4, 23))},
			{Appid: 2, PlaytimeForever: 45, Playtime2weeks: 45, LastPlayedAt: ptr(at(4, 23))},
		}},
	}
	days := Daily(h, Months(2026, 3, 2026, 3, utc), utc)
	if len(days) != 31 || days[0].Date != "2026-03-01" {
		t.Fatalf("days = %d, first %+v", len(days), days[0])
	}
	want := map[string]int64{"2026-03-02": 60, "2026-03-04": 75}
	for _, d := range days {
		if d.Minutes != want[d.Date] {
			t.Errorf("%s = %d minutes, want %d", d.Date, d.Minutes, want[d.Date])
		}
	}
}

// A long gap between readings spreads the hours over the days in between.
func TestDailyLongGap(t *testing.T) {
	h := []store.PlaytimeCheckpoint{
		{TakenAt: time.Date(2026, 3, 1, 0, 0, 0, 0, utc)},
		{TakenAt: time.Date(2026, 3, 5, 0, 0, 0, 0, utc), Games: []store.PlaytimeSample{{Appid: 1, PlaytimeForever: 240, Playtime2weeks: 240}}},
	}
	days := Daily(h, Months(2026, 3, 2026, 3, utc), utc)
	for i, want := range []int64{60, 60, 60, 60, 0} {
		if days[i].Minutes != want {
			t.Errorf("%s = %d, want %d", days[i].Date, days[i].Minutes, want)
		}
	}
}

func TestTrackerPeriod(t *testing.T) {
	now := time.Date(2026, 12, 19, 15, 0, 0, 0, utc)
	p := TrackerPeriod(0, now, utc)
	if !p.From.Equal(time.Date(2025, 12, 20, 0, 0, 0, 0, utc)) || !p.To.Equal(time.Date(2026, 12, 20, 0, 0, 0, 0, utc)) {
		t.Errorf("last 12 months = %v to %v", p.From, p.To)
	}
	if y := TrackerPeriod(2025, now, utc); y != Year(2025, utc) {
		t.Errorf("year = %+v", y)
	}
}
