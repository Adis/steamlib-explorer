-- +goose Up
-- Steam only reports each game's total hours (and the last two weeks), never
-- hours per year. So every Refresh records the totals it read, and Game stats
-- works out the time played between two Refreshes from the difference.

-- Hours per platform, as Steam's library reports them. Rows synced before
-- this migration read 0 until the next Refresh.
ALTER TABLE owned_games
    ADD COLUMN playtime_windows INT NOT NULL DEFAULT 0,  -- minutes
    ADD COLUMN playtime_mac     INT NOT NULL DEFAULT 0,
    ADD COLUMN playtime_linux   INT NOT NULL DEFAULT 0,
    ADD COLUMN playtime_deck    INT NOT NULL DEFAULT 0;  -- Steam Deck

-- One row per Refresh that read the library: the moments the totals are known.
-- A checkpoint with no history rows means nothing was played since the last.
CREATE TABLE playtime_checkpoints (
    id        BIGSERIAL   PRIMARY KEY,
    steam_id  BIGINT      NOT NULL REFERENCES users (steam_id) ON DELETE CASCADE,
    taken_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX playtime_checkpoints_steam_id ON playtime_checkpoints (steam_id, taken_at);

-- A game's totals at a checkpoint, kept only when they changed since the
-- game's previous row (a game with no row yet counts as never played).
CREATE TABLE playtime_history (
    checkpoint_id     BIGINT      NOT NULL REFERENCES playtime_checkpoints (id) ON DELETE CASCADE,
    appid             BIGINT      NOT NULL REFERENCES apps (appid) ON DELETE CASCADE,
    playtime_forever  INT         NOT NULL,  -- minutes
    playtime_2weeks   INT         NOT NULL,
    playtime_windows  INT         NOT NULL,
    playtime_mac      INT         NOT NULL,
    playtime_linux    INT         NOT NULL,
    playtime_deck     INT         NOT NULL,
    last_played_at    TIMESTAMPTZ,
    PRIMARY KEY (checkpoint_id, appid)
);

CREATE INDEX playtime_history_appid ON playtime_history (appid);

-- +goose Down
DROP TABLE playtime_history;
DROP TABLE playtime_checkpoints;
ALTER TABLE owned_games
    DROP COLUMN playtime_windows,
    DROP COLUMN playtime_mac,
    DROP COLUMN playtime_linux,
    DROP COLUMN playtime_deck;
