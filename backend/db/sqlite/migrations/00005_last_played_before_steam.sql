-- +goose Up
-- Matches Postgres migration 00007. Times are ISO text, so they compare as strings.
-- Steam reports a last-played time close to 0 (early January 1970) for some
-- games played before it kept the date. Syncs now treat any date before
-- Steam launched as unknown; this clears the ones already stored, so Game
-- stats stops listing 1970 without a new sync.
UPDATE owned_games SET last_played_at = NULL WHERE last_played_at < '2003-09-12';
UPDATE playtime_history SET last_played_at = NULL WHERE last_played_at < '2003-09-12';

-- +goose Down
-- Nothing to undo: the cleared dates were placeholders.
SELECT 1;
