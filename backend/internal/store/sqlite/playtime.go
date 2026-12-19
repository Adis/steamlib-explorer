package sqlite

import (
	"context"
	"fmt"
	"time"

	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

func (s *Store) RecordPlaytime(ctx context.Context, steamID int64, takenAt time.Time, games []store.PlaytimeSample) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, mapErr(err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	q := s.q.WithTx(tx)

	rows, err := q.LatestPlaytimes(ctx, steamID)
	if err != nil {
		return 0, mapErr(err)
	}
	latest := make(map[int64]store.PlaytimeSample, len(rows))
	for _, r := range rows {
		latest[r.Appid] = store.PlaytimeSample{
			Appid:           r.Appid,
			PlaytimeForever: int32(r.PlaytimeForever),
			PlaytimeWindows: int32(r.PlaytimeWindows),
			PlaytimeMac:     int32(r.PlaytimeMac),
			PlaytimeLinux:   int32(r.PlaytimeLinux),
			PlaytimeDeck:    int32(r.PlaytimeDeck),
		}
	}
	changed := store.ChangedPlaytimes(latest, games)

	id, err := q.InsertPlaytimeCheckpoint(ctx, InsertPlaytimeCheckpointParams{SteamID: steamID, TakenAt: fmtTime(takenAt)})
	if err != nil {
		return 0, mapErr(err)
	}
	for _, g := range changed {
		if err := q.InsertPlaytimeHistory(ctx, InsertPlaytimeHistoryParams{
			CheckpointID:    id,
			Appid:           g.Appid,
			PlaytimeForever: int64(g.PlaytimeForever),
			Playtime2weeks:  int64(g.Playtime2weeks),
			PlaytimeWindows: int64(g.PlaytimeWindows),
			PlaytimeMac:     int64(g.PlaytimeMac),
			PlaytimeLinux:   int64(g.PlaytimeLinux),
			PlaytimeDeck:    int64(g.PlaytimeDeck),
			LastPlayedAt:    nullTime(g.LastPlayedAt),
		}); err != nil {
			return 0, fmt.Errorf("app %d: %w", g.Appid, mapErr(err))
		}
	}
	return len(changed), mapErr(tx.Commit())
}

func (s *Store) PlaytimeHistory(ctx context.Context, steamID int64) ([]store.PlaytimeCheckpoint, error) {
	cps, err := s.q.PlaytimeCheckpoints(ctx, steamID)
	if err != nil {
		return nil, mapErr(err)
	}
	rows, err := s.q.PlaytimeHistory(ctx, steamID)
	if err != nil {
		return nil, mapErr(err)
	}
	// Both lists are in checkpoint order, so the rows are handed out in one pass.
	out := make([]store.PlaytimeCheckpoint, len(cps))
	i := 0
	for n, c := range cps {
		out[n] = store.PlaytimeCheckpoint{ID: c.ID, TakenAt: parseTime(c.TakenAt), Games: []store.PlaytimeSample{}}
		for ; i < len(rows) && rows[i].CheckpointID == c.ID; i++ {
			r := rows[i]
			out[n].Games = append(out[n].Games, store.PlaytimeSample{
				Appid:           r.Appid,
				PlaytimeForever: int32(r.PlaytimeForever),
				Playtime2weeks:  int32(r.Playtime2weeks),
				PlaytimeWindows: int32(r.PlaytimeWindows),
				PlaytimeMac:     int32(r.PlaytimeMac),
				PlaytimeLinux:   int32(r.PlaytimeLinux),
				PlaytimeDeck:    int32(r.PlaytimeDeck),
				LastPlayedAt:    timePtr(r.LastPlayedAt),
			})
		}
	}
	return out, nil
}

func (s *Store) PlaytimeUsers(ctx context.Context) ([]int64, error) {
	ids, err := s.q.PlaytimeUsers(ctx)
	return ids, mapErr(err)
}
