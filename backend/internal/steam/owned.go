package steam

import (
	"context"
	"net/url"
	"strconv"
	"time"
)

// SteamLaunch is when Steam came out (12 September 2003). A last-played date
// before it is a placeholder, not a real date.
var SteamLaunch = time.Date(2003, time.September, 12, 0, 0, 0, 0, time.UTC)

// OwnedGame is one entry of a user's library.
type OwnedGame struct {
	AppID           int64
	Name            string
	PlaytimeForever int // minutes
	Playtime2Weeks  int // minutes
	// Minutes per platform, all time. Steam counts the Steam Deck apart from
	// Linux. Games played before Steam tracked platforms can add up to less
	// than PlaytimeForever.
	PlaytimeWindows int
	PlaytimeMac     int
	PlaytimeLinux   int
	PlaytimeDeck    int
	LastPlayed      *time.Time // nil when never played
}

type ownedGamesResponse struct {
	Response struct {
		GameCount *int `json:"game_count"`
		Games     []struct {
			AppID           int64  `json:"appid"`
			Name            string `json:"name"`
			PlaytimeForever int    `json:"playtime_forever"`
			Playtime2Weeks  int    `json:"playtime_2weeks"`
			PlaytimeWindows int    `json:"playtime_windows_forever"`
			PlaytimeMac     int    `json:"playtime_mac_forever"`
			PlaytimeLinux   int    `json:"playtime_linux_forever"`
			PlaytimeDeck    int    `json:"playtime_deck_forever"`
			RTimeLastPlayed int64  `json:"rtime_last_played"`
		} `json:"games"`
	} `json:"response"`
}

// OwnedGames returns every game the user owns, including played free games.
// It returns ErrPrivateProfile when Steam hides the library.
func (c *Client) OwnedGames(ctx context.Context, steamID uint64) ([]OwnedGame, error) {
	q := url.Values{}
	q.Set("key", c.APIKey())
	q.Set("steamid", strconv.FormatUint(steamID, 10))
	q.Set("include_appinfo", "1")
	q.Set("include_played_free_games", "1")
	q.Set("format", "json")
	u := c.apiBase + "/IPlayerService/GetOwnedGames/v1/?" + q.Encode()

	var r ownedGamesResponse
	if _, err := c.getJSON(ctx, u, &r); err != nil {
		return nil, err
	}
	// A private library comes back as {"response":{}}: no game_count at all.
	if r.Response.GameCount == nil || *r.Response.GameCount == 0 {
		return nil, ErrPrivateProfile
	}

	games := make([]OwnedGame, 0, len(r.Response.Games))
	for _, g := range r.Response.Games {
		og := OwnedGame{
			AppID:           g.AppID,
			Name:            g.Name,
			PlaytimeForever: g.PlaytimeForever,
			Playtime2Weeks:  g.Playtime2Weeks,
			PlaytimeWindows: g.PlaytimeWindows,
			PlaytimeMac:     g.PlaytimeMac,
			PlaytimeLinux:   g.PlaytimeLinux,
			PlaytimeDeck:    g.PlaytimeDeck,
		}
		// Steam sends 0 for never played, and a time close to 0 (early
		// January 1970) for some games last played before it kept the date.
		// Anything before Steam launched counts as unknown.
		if t := time.Unix(g.RTimeLastPlayed, 0).UTC(); !t.Before(SteamLaunch) {
			og.LastPlayed = &t
		}
		games = append(games, og)
	}
	return games, nil
}
