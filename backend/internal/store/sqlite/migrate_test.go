package sqlite

import (
	"context"
	"database/sql"
	"io/fs"
	"path/filepath"
	"testing"

	"github.com/pressly/goose/v3"

	"github.com/Adis/steamlib-explorer/backend/db"
)

// Migration 00005 clears last-played dates from before Steam launched, which
// Steam reports for some old games, and keeps real ones.
func TestMigrationClearsLastPlayedBeforeSteam(t *testing.T) {
	ctx := context.Background()
	sqlDB, err := sql.Open("sqlite", "file:"+filepath.Join(t.TempDir(), "old.db")+"?_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	defer sqlDB.Close()
	migrations, err := fs.Sub(db.SQLite, "sqlite/migrations")
	if err != nil {
		t.Fatal(err)
	}
	provider, err := goose.NewProvider(goose.DialectSQLite3, sqlDB, migrations)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := provider.UpTo(ctx, 4); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`INSERT INTO users (steam_id) VALUES (1)`,
		`INSERT INTO apps (appid, name) VALUES (10, 'Old'), (20, 'New')`,
		`INSERT INTO owned_games (steam_id, appid, last_played_at) VALUES
			(1, 10, '1970-01-02T00:00:00.000Z'), (1, 20, '2024-10-27T03:33:20.000Z')`,
		`INSERT INTO playtime_checkpoints (id, steam_id, taken_at) VALUES (1, 1, '2026-12-01T00:00:00.000Z')`,
		`INSERT INTO playtime_history VALUES
			(1, 10, 60, 0, 0, 0, 0, 0, '1970-01-01T00:00:01.000Z'),
			(1, 20, 60, 0, 0, 0, 0, 0, '2024-10-27T03:33:20.000Z')`,
	} {
		if _, err := sqlDB.ExecContext(ctx, q); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	if err := Migrate(ctx, sqlDB); err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"owned_games", "playtime_history"} {
		var old, kept sql.NullString
		if err := sqlDB.QueryRowContext(ctx, `SELECT
			(SELECT last_played_at FROM `+table+` WHERE appid = 10),
			(SELECT last_played_at FROM `+table+` WHERE appid = 20)`).Scan(&old, &kept); err != nil {
			t.Fatal(err)
		}
		if old.Valid || kept.String != "2024-10-27T03:33:20.000Z" {
			t.Errorf("%s: old = %v, kept = %v", table, old, kept)
		}
	}
}
