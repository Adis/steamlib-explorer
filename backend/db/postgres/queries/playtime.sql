-- name: InsertPlaytimeCheckpoint :one
INSERT INTO playtime_checkpoints (steam_id, taken_at)
VALUES ($1, $2)
RETURNING id;

-- name: LatestPlaytimes :many
-- Each of the user's games' most recent history row.
SELECT DISTINCT ON (h.appid) h.appid, h.playtime_forever,
       h.playtime_windows, h.playtime_mac, h.playtime_linux, h.playtime_deck
FROM playtime_history h
JOIN playtime_checkpoints c ON c.id = h.checkpoint_id
WHERE c.steam_id = $1
ORDER BY h.appid, h.checkpoint_id DESC;

-- name: InsertPlaytimeHistory :exec
INSERT INTO playtime_history (checkpoint_id, appid, playtime_forever, playtime_2weeks,
    playtime_windows, playtime_mac, playtime_linux, playtime_deck, last_played_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);

-- name: PlaytimeCheckpoints :many
SELECT id, taken_at
FROM playtime_checkpoints
WHERE steam_id = $1
ORDER BY id;

-- name: PlaytimeHistory :many
SELECT h.checkpoint_id, h.appid, h.playtime_forever, h.playtime_2weeks,
       h.playtime_windows, h.playtime_mac, h.playtime_linux, h.playtime_deck, h.last_played_at
FROM playtime_history h
JOIN playtime_checkpoints c ON c.id = h.checkpoint_id
WHERE c.steam_id = $1
ORDER BY h.checkpoint_id, h.appid;

-- name: PlaytimeUsers :many
-- Users with recorded play time: those the hourly check reads.
SELECT DISTINCT steam_id
FROM playtime_checkpoints
ORDER BY steam_id;
