import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, fetchSyncStatus, startSync, type SyncRun, type SyncStatus } from "./api.ts";
import { libraryCountHref, openExplorerLink } from "./filters.ts";
import { ErrorBox, formatDateTime, formatTimeAgo } from "./ui.tsx";
import { SyncIcon } from "./icons.tsx";

/** Library status, the Sync button, and progress while a sync runs. */
export default function SyncPanel() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: ["sync"],
    queryFn: fetchSyncStatus,
    // Poll while a sync runs so progress moves.
    refetchInterval: (q) => (q.state.data?.run?.status === "running" ? 2000 : false),
  });
  const sync = useMutation({
    mutationFn: startSync,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["sync"] }),
  });

  const run = status.data?.run ?? null;
  const stats = status.data?.stats;
  const running = run?.status === "running" || sync.isPending;

  // Reload the explorer once the library is saved and again when the sync ends.
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["games"] });
    queryClient.invalidateQueries({ queryKey: ["facets"] });
  }, [queryClient, run?.status, run?.games_seen]);

  return (
    <section className="panel rounded-xl border border-line bg-surface px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-6 gap-y-1">
          <h2 className="heading">Your library</h2>
          {stats && <Totals stats={stats} />}
        </div>
        <button
          onClick={() => sync.mutate()}
          disabled={running}
          title="Fetches your owned games, then store details and reviews for new games and for games whose store data is older than 30 days, about 3 seconds per game."
          className="inline-flex items-center gap-2 rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium text-muted hover:border-accent hover:bg-raised hover:text-fg disabled:cursor-not-allowed disabled:opacity-60"
        >
          <SyncIcon className={`h-6 w-6 ${running ? "animate-spin" : ""}`} />
          {running ? "Syncing…" : "Sync library"}
        </button>
      </div>

      {stats && stats.games > 0 && <Backlog stats={stats} />}

      {sync.isError && (
        <ErrorBox className="mt-3">
          {sync.error instanceof ApiError && sync.error.status === 409
            ? "A sync is already running."
            : `Could not start the sync: ${sync.error.message}`}
        </ErrorBox>
      )}
      {status.isError && (
        <ErrorBox className="mt-3">Could not load sync status: {status.error.message}</ErrorBox>
      )}

      {/* While a sync runs its progress takes the stats line's place, so the
          panel keeps its height and the results below don't jump. */}
      {running ? <Progress run={run?.status === "running" ? run : null} /> : stats && <Stats stats={stats} run={run} />}

      {!running && run?.status === "error" && run.error && <SyncError run={run} />}

      {/* Tells screen readers when a sync starts and ends, without reading every progress tick. */}
      <p className="sr-only" aria-live="polite">
        {running ? "Sync started." : run && run.status === "ok" ? `Sync finished. ${run.games_seen.toLocaleString()} games.` : ""}
      </p>
    </section>
  );
}

/**
 * "last sync 3 hours ago", with the exact date and time on hover. Re-renders
 * every minute so the text stays current while the page is open.
 */
function LastSync({ run }: { run: SyncRun }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const when = run.finished_at ?? run.started_at;
  const label = run.status === "error" ? "last sync stopped" : "last sync";
  // New games and prices drift: after a month, say so in words and colour.
  const stale = now.getTime() - new Date(when).getTime() > STALE_AFTER_MS;
  return (
    <span className={stale ? "font-medium text-warn" : undefined}>
      {label}{" "}
      <time dateTime={when} title={formatDateTime(when)} className="cursor-help">
        {formatTimeAgo(when, now)}
      </time>
      {stale && ", sync to update"}
    </span>
  );
}

const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * One line while a sync runs: a thin continuous bar (unlike the backlog's
 * blocks), what is happening, and the time left. `run` is null in the moment
 * between pressing Sync and the server reporting the new run.
 */
function Progress({ run }: { run: SyncRun | null }) {
  const pct = run && run.details_total > 0 ? Math.round((run.details_fetched / run.details_total) * 100) : 0;
  const label = run ? progressLabel(run) : "Starting…";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-muted">
      <div
        role="progressbar"
        aria-label="Store details fetched"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        // Read out as words ("Store details 120 of 800"), not just a percentage.
        aria-valuetext={label}
        className="h-1.5 w-48 overflow-hidden rounded-full bg-(--block-off)"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span>{label}</span>
      {run?.seconds_left != null && <span className="text-faint">{formatTimeLeft(run.seconds_left)}</span>}
    </div>
  );
}

/** Why the last sync stopped, under the stats line. */
function SyncError({ run }: { run: SyncRun }) {
  return (
    <ErrorBox className="mt-3">
      {run.error}
      {/* A run that stops before reading any games is usually a private library. */}
      {run.games_seen === 0 && (
        <>
          {" "}
          <a href="#help" className="font-medium text-warn-fg underline underline-offset-2 hover:text-fg">
            How to fix this
          </a>
        </>
      )}
    </ErrorBox>
  );
}

function progressLabel(run: SyncRun) {
  if (run.status === "running") {
    if (run.details_started_at === null) return "Reading your library…";
    if (run.details_fetched >= run.details_total) return "Fetching reviews…";
  }
  return `Store details ${run.details_fetched} of ${run.details_total}`;
}

function formatTimeLeft(seconds: number) {
  if (seconds < 60) return "less than a minute left";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min left`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `about ${h} h${m ? ` ${m} min` : ""} left`;
}

/**
 * When the last sync ran and what it saved, on one quiet line. Each count
 * links to the explorer showing exactly those games. "No store page" and "Failed" only stand out
 * when they are above zero.
 */
function Stats({ stats, run }: { stats: SyncStatus["stats"]; run: SyncRun | null }) {
  const items: { label: string; value: number; problem: boolean; filters: Record<string, string> }[] = [
    { label: "with store details", value: stats.with_details, problem: false, filters: { details: "ok" } },
    { label: "with reviews", value: stats.with_reviews, problem: false, filters: { has_reviews: "true" } },
    { label: "no store page", value: stats.unavailable, problem: true, filters: { details: "unavailable" } },
    { label: "failed", value: stats.failed, problem: true, filters: { details: "error" } },
  ];
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-faint">
      {!run && <li>never synced</li>}
      {run && run.status !== "running" && (
        <li>
          <LastSync run={run} />
        </li>
      )}
      {items.map(({ label, value, problem, filters }) => (
        <li key={label}>
          <CountLink filters={filters} title={`Show the games ${label}`} className="hover:text-fg">
            <span className={`tabular-nums ${problem && value > 0 ? "font-semibold text-warn" : "text-muted"}`}>
              {value.toLocaleString()}
            </span>{" "}
            {label}
          </CountLink>
        </li>
      ))}
      <li>
        <a href="#help/sync" className="text-link hover:text-link-hover">
          How syncing works
        </a>
      </li>
    </ul>
  );
}

/**
 * A library count as a link to the explorer filtered to those games. It
 * opens in place without a reload; a middle click opens a new tab.
 */
function CountLink({
  filters,
  title,
  className,
  children,
}: {
  filters: Record<string, string>;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={libraryCountHref(filters)}
      title={title}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // Read the sort at click time: this panel doesn't re-render when it changes.
        openExplorerLink(libraryCountHref(filters));
      }}
      className={`decoration-muted hover:decoration-current ${className ?? ""}`}
    >
      {children}
    </a>
  );
}

const BLOCKS = 50;

/**
 * A row of square pixel blocks with the first `filled` share (0 to 1) lit.
 * Decorative: the numbers beside it say the same in words.
 */
function Blocks({ filled, className }: { filled: number; className: string }) {
  const lit = Math.round(Math.min(1, Math.max(0, filled)) * BLOCKS);
  return (
    <div aria-hidden className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${BLOCKS}, minmax(0, 1fr))` }}>
      {Array.from({ length: BLOCKS }, (_, i) => (
        <span key={i} className={`h-3 ${i < lit ? className : "bg-(--block-off)"}`} />
      ))}
    </div>
  );
}

/** Games and hours played, beside the panel title. */
function Totals({ stats }: { stats: SyncStatus["stats"] }) {
  const hours = Math.round(stats.playtime_minutes / 60);
  const big = "text-xl font-semibold tabular-nums text-fg";
  return (
    <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-muted">
      <CountLink filters={{}} title="Show all your games, including those with few reviews">
        <span className={big}>{stats.games.toLocaleString()}</span> {stats.games === 1 ? "game" : "games"}
      </CountLink>
      {stats.games > 0 && (
        <span>
          <span className={big}>{hours.toLocaleString()}</span> {hours === 1 ? "hour" : "hours"} played
        </span>
      )}
    </p>
  );
}

/**
 * The backlog on one line: played, a block bar of played vs never played,
 * never played. Each count links to those games.
 */
function Backlog({ stats }: { stats: SyncStatus["stats"] }) {
  const never = stats.games - stats.played;
  return (
    <div className="mt-3 flex max-w-3xl items-center gap-3 text-sm text-muted">
      <CountLink filters={{ played: "true" }} title="Show the games you have played" className="shrink-0">
        <span className="font-medium tabular-nums text-fg">{stats.played.toLocaleString()}</span> played
      </CountLink>
      <div className="min-w-24 flex-1">
        <Blocks filled={stats.played / stats.games} className="bg-accent" />
      </div>
      <CountLink filters={{ played: "false" }} title="Show the games you have never played" className="shrink-0">
        <span className="font-medium tabular-nums text-fg">{never.toLocaleString()}</span> never played
      </CountLink>
    </div>
  );
}
