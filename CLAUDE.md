# CLAUDE.md

Steamlib Explorer: a self-hosted app to search and filter your own Steam library. A Go backend syncs a user's owned games plus Steam store data into a database; a React frontend explores it. It ships as a desktop app (tray icon + the user's browser) for Windows and Linux, and can also run as a dev server. License: AGPL-3.0-or-later.

## Commands

Run from the repo root (the Makefile reads `.env`).

| Task | Command |
| --- | --- |
| Run everything for development (backend :8080 + Vite :5173) | `make dev` (`LOG=1` also writes `backend/logs/`) |
| Backend tests | `make test` (`cd backend && go test ./...`) |
| Backend tests incl. Postgres ones | `make test-db` (needs `DATABASE_URL` to Postgres) |
| Lint the backend (golangci-lint v2.5.0) | `make lint` |
| Type-check + build the frontend | `cd frontend && npm run build` (there is no separate lint or test step) |
| Regenerate sqlc code after editing `backend/db/*/queries` | `make generate` |
| One binary with the embedded UI | `make build` / `make serve` |
| Desktop app | `make desktop`, `make desktop-windows` |
| Copy a Postgres DB into SQLite | `make pg-to-sqlite` |

CI (`.github/workflows/ci.yml`) runs golangci-lint, `go test ./...` and `npm run build` on every PR. Run the same before pushing. Releases are built by GoReleaser + Inno Setup from a `v*` tag (`release.yml`, `.goreleaser.yaml`, `packaging/`); GitHub releases are immutable, so a fix needs a new tag.

## Layout

- `backend/cmd/server` — the web server. `cmd/steamlib-explorer` — desktop app (tray via fyne.io/systray, opens the browser). `cmd/pg2sqlite` — Postgres to SQLite copy.
- `backend/internal/api` — chi routes (`api.go`), JSON handlers, read-only MCP server at `/mcp` (`mcp.go`, official go-sdk), `CheckHost` against DNS rebinding.
- `backend/internal/store` — the `store.Store` interface and its types. `store/postgres` (pgx + sqlc) and `store/sqlite` (modernc.org/sqlite, pure Go) implement it. `store/storetest` is a shared test suite every engine runs.
- `backend/internal/syncer` — the manual "Sync library" job. `internal/steam` — Steam Web API + store client. `internal/auth` — Steam OpenID sign-in and sessions.
- `backend/internal/config`, `paths`, `settings`, `apikey` — env config, data dir (`~/.local/share/steamlib-explorer`, `STEAMLIB_DATA_DIR` overrides), first-run settings, API key in the OS keychain (env `STEAM_API_KEY` > keychain > settings.json).
- `backend/internal/transfer` — table-by-table Postgres to SQLite copy.
- `backend/internal/webui` — embeds `webui/dist`, which `npm run build` writes into (keep `dist/.gitkeep`).
- `backend/db` — migrations and sqlc queries per engine (`postgres/`, `sqlite/`), embedded via `db/embed.go`; goose applies them on startup.
- `frontend/src` — React 19 + Vite + TypeScript, TanStack Query/Table, Tailwind v4. Hash routes (`#game/<appid>`, `#help/<section>`, `#settings`, `#stats`) in `App.tsx`; explorer filters live in the URL (`filters.ts`). API client in `api.ts`.

## Database rules

- The default database is SQLite (no `DATABASE_URL`); Postgres when `DATABASE_URL=postgres://…`. Every change must work on both.
- **Never break an existing database.** Users keep their synced data across upgrades (a full sync is slow, ~3 s per game). Schema changes are new, forward-only, additive goose migrations in *both* `db/postgres/migrations` and `db/sqlite/migrations` (numbering differs per engine). Backfill from stored data such as `details_raw` instead of asking for a re-sync. Never suggest wiping the DB or `docker compose down -v`.
- A store change touches: the `Store` interface, both engines, `storetest` (add a test there, not per engine), and `transfer.go`'s table list when a table or column is added.
- The explorer queries (`ListGames`, facets) for SQLite are built in Go in `store/sqlite/games.go`, because sqlc's SQLite parser can't handle them. Keep them in step with `db/postgres/queries/games.sql`.
- Don't hand-edit `*.sql.go`, `db.go` or `models.go`; change the queries and run `make generate`.

## Backend conventions

- Errors wrap with `%w` and compare with `errors.Is/As`; `store.ErrNotFound` / `ErrConflict` cross the store boundary.
- `//nolint` comments name the linter and give a reason.
- Steam has no API for some data (e.g. "More from developer" scrapes store search HTML); keep such fetches cached and tolerant of failure.
- The app is local-only by default: listen on `LISTEN_HOST` (default localhost), Postgres bound to 127.0.0.1 in compose. Don't widen this.
- Code comments explain *why* in plain sentences; follow the existing style.

## Frontend conventions

- Colours are design tokens in `src/index.css` `@theme` (`bg-surface`, `text-muted`, `border-line`, `bg-accent`, …). Never use raw Tailwind palette classes. Themes (midnight default, amber, violet, light, dos, hc-dark, hc-light) override tokens via `:root[data-theme]`; Retro DOS and high-contrast themes have their own rules and skip the hard-shadow/retro styling.
- Type: IBM Plex Sans for text, Plex Mono capitals for short labels (`.label-caps`), Pixelify Sans only for the app title and page titles (`.page-title`), never for game names.
- Icons come from HackerNoon Pixel via `src/icons.tsx`. Don't add another icon library.
- Accessibility is a feature: keep semantic HTML, labels, focus handling, visible focus, 4.5:1 text contrast (7:1 in HC themes), honour reduce motion, colour-vision settings and text size. Check new UI with a screen reader mindset (axe was clean as of the last audit).
- User choices persist in `localStorage` (`theme`, `explorer.lastView`, `table.hidden`, `sidebar.hidden`, …); filters and sort belong in the URL.
- UI copy is plain, short, sentence case, and uses Steam's own terms (Steam reviews, Hours played, Last 2 weeks).
- Phone layout is out of scope for now.

## Working here

- **Propose first, then code.** Before writing code for a feature or fix, describe the approach (what changes, where, and any trade-offs or options) and wait for the go-ahead. Start coding only once it is agreed.
- One small, focused PR per change. Describe what the user will see.
- Steam (`steampowered.com`, `steamcommunity.com`) is often unreachable from sandboxes. Use mocks/testdata (`internal/steam/testdata`) and say when something was not tested against real Steam.
- Keep the README and the in-app Help page (`Help.tsx`) accurate when behaviour changes; they are written for non-technical users.
