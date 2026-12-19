-- name: InsertPlaytimeCheckpoint :one
INSERT INTO playtime_checkpoints (steam_id, taken_at)
VALUES (?, ?)
RETURNING id;

-- name: LatestPlaytimes :many
-- Each of the user's games' most recent history row. Checkpoint ids grow
-- with time, so the highest one is the latest.
SELECT h.appid, h.playtime_forever,
       h.playtime_windows, h.playtime_mac, h.playtime_linux, h.playtime_deck
FROM playtime_history h
JOIN playtime_checkpoints c ON c.id = h.checkpoint_id
WHERE c.steam_id = ?
  AND h.checkpoint_id = (
    SELECT max(h2.checkpoint_id) FROM playtime_history h2
    JOIN playtime_checkpoints c2 ON c2.id = h2.checkpoint_id
    WHERE h2.appid = h.appid AND c2.steam_id = c.steam_id
  )
ORDER BY h.appid;

-- name: InsertPlaytimeHistory :exec
INSERT INTO playtime_history (checkpoint_id, appid, playtime_forever, playtime_2weeks,
    playtime_windows, playtime_mac, playtime_linux, playtime_deck, last_played_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: PlaytimeCheckpoints :many
SELECT id, taken_at
FROM playtime_checkpoints
WHERE steam_id = ?
ORDER BY id;

-- name: PlaytimeHistory :many
SELECT h.checkpoint_id, h.appid, h.playtime_forever, h.playtime_2weeks,
       h.playtime_windows, h.playtime_mac, h.playtime_linux, h.playtime_deck, h.last_played_at
FROM playtime_history h
JOIN playtime_checkpoints c ON c.id = h.checkpoint_id
WHERE c.steam_id = ?
ORDER BY h.checkpoint_id, h.appid;

-- name: PlaytimeUsers :many
-- Users with recorded play time: those the hourly check reads.
SELECT DISTINCT steam_id
FROM playtime_checkpoints
ORDER BY steam_id;
