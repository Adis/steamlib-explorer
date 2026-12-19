package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/Adis/steamlib-explorer/backend/internal/store"
)

func (s *Store) RecordPlaytime(ctx context.Context, steamID int64, takenAt time.Time, games []store.PlaytimeSample) (int, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, mapErr(err)
	}
	defer func() { _ = tx.Rollback(ctx) }() // no-op after Commit
	q := s.q.WithTx(tx)

	rows, err := q.LatestPlaytimes(ctx, steamID)
	if err != nil {
		return 0, mapErr(err)
	}
	latest := make(map[int64]store.PlaytimeSample, len(rows))
	for _, r := range rows {
		latest[r.Appid] = store.PlaytimeSample{
			Appid:           r.Appid,
			PlaytimeForever: r.PlaytimeForever,
			PlaytimeWindows: r.PlaytimeWindows,
			PlaytimeMac:     r.PlaytimeMac,
			PlaytimeLinux:   r.PlaytimeLinux,
			PlaytimeDeck:    r.PlaytimeDeck,
		}
	}
	changed := store.ChangedPlaytimes(latest, games)

	id, err := q.InsertPlaytimeCheckpoint(ctx, InsertPlaytimeCheckpointParams{SteamID: steamID, TakenAt: takenAt})
	if err != nil {
		return 0, mapErr(err)
	}
	for _, g := range changed {
		if err := q.InsertPlaytimeHistory(ctx, InsertPlaytimeHistoryParams{
			CheckpointID:    id,
			Appid:           g.Appid,
			PlaytimeForever: g.PlaytimeForever,
			Playtime2weeks:  g.Playtime2weeks,
			PlaytimeWindows: g.PlaytimeWindows,
			PlaytimeMac:     g.PlaytimeMac,
			PlaytimeLinux:   g.PlaytimeLinux,
			PlaytimeDeck:    g.PlaytimeDeck,
			LastPlayedAt:    g.LastPlayedAt,
		}); err != nil {
			return 0, fmt.Errorf("app %d: %w", g.Appid, mapErr(err))
		}
	}
	return len(changed), mapErr(tx.Commit(ctx))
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
		out[n] = store.PlaytimeCheckpoint{ID: c.ID, TakenAt: c.TakenAt, Games: []store.PlaytimeSample{}}
		for ; i < len(rows) && rows[i].CheckpointID == c.ID; i++ {
			r := rows[i]
			out[n].Games = append(out[n].Games, store.PlaytimeSample{
				Appid:           r.Appid,
				PlaytimeForever: r.PlaytimeForever,
				Playtime2weeks:  r.Playtime2weeks,
				PlaytimeWindows: r.PlaytimeWindows,
				PlaytimeMac:     r.PlaytimeMac,
				PlaytimeLinux:   r.PlaytimeLinux,
				PlaytimeDeck:    r.PlaytimeDeck,
				LastPlayedAt:    r.LastPlayedAt,
			})
		}
	}
	return out, nil
}

func (s *Store) PlaytimeUsers(ctx context.Context) ([]int64, error) {
	ids, err := s.q.PlaytimeUsers(ctx)
	return ids, mapErr(err)
}
