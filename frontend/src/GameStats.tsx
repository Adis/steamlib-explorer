import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchGameStats, type GameStats as Stats, type StatsGame } from "./api.ts";
import ActivityTracker from "./ActivityTracker.tsx";
import { formatHours } from "./GamesTable.tsx";
import { ErrorBox, formatDate } from "./ui.tsx";

/**
 * Game stats page (#stats): hours played all time, in a year (#stats/2025) or
 * in a range of months (#stats/2025-03..2025-09). Behind the game-stats
 * feature until it is released.
 */
export default function GameStats() {
  const period = usePeriod();
  const stats = useQuery({
    queryKey: ["stats", periodKey(period)],
    queryFn: () => fetchGameStats(periodParams(period)),
    placeholderData: keepPreviousData,
  });
  const data = stats.data;

  return (
    <article className="mx-auto max-w-6xl space-y-6">
      <header>
        <a href="#" className="text-sm text-link hover:text-link-hover">
          ← Back to your library
        </a>
        <h2 className="page-title mt-3 text-2xl">Game stats</h2>
        <p className="mt-1 text-sm text-muted">How much you played, all time or in the period you choose.</p>
      </header>

      <PeriodPicker period={period} years={data?.years ?? []} />

      {stats.isPending && <p className="text-muted">Loading…</p>}
      {stats.isError && <ErrorBox>Could not load your stats: {stats.error.message}</ErrorBox>}
      {data && (
        <div aria-busy={stats.isPlaceholderData} className={stats.isPlaceholderData ? "opacity-60" : undefined}>
          <h3 className="sr-only">{periodLabel(period)}</h3>
          <Coverage stats={data} period={period} />
          {data.minutes > 0 ? (
            <div className="mt-4 space-y-6">
              <Headline stats={data} period={period} />
              {data.days.length > 0 && (
                <ActivityTracker
                  key={periodKey(period)}
                  days={data.days}
                  trackedSince={data.tracked_since}
                  title={period.kind === "year" ? String(period.year) : "last 12 months"}
                />
              )}
              {period.kind !== "all" && data.months.length > 1 && <MonthsPanel months={data.months} />}
              <div className="grid items-start gap-6 lg:grid-cols-3">
                <TopGames key={periodKey(period)} games={data.games} className="lg:col-span-2" />
                <div className="space-y-6">
                  <PlatformsPanel platforms={data.platforms} total={data.minutes} />
                  <GenresPanel genres={data.genres} />
                </div>
              </div>
            </div>
          ) : (
            <NothingRecorded stats={data} period={period} />
          )}
        </div>
      )}
    </article>
  );
}

// ---- Period, kept in the address bar ----

type Period =
  | { kind: "all" }
  | { kind: "year"; year: number }
  | { kind: "range"; from: string; to: string }; // YYYY-MM, both included

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function parsePeriod(hash: string): Period {
  const rest = hash.replace(/^#?stats\/?/, "");
  if (/^\d{4}$/.test(rest)) return { kind: "year", year: Number(rest) };
  const [from, to] = rest.split("..");
  if (MONTH.test(from ?? "") && MONTH.test(to ?? "") && from <= to) return { kind: "range", from, to };
  return { kind: "all" };
}

export function periodHash(p: Period) {
  return p.kind === "all" ? "#stats" : p.kind === "year" ? `#stats/${p.year}` : `#stats/${p.from}..${p.to}`;
}

const periodKey = (p: Period) => periodHash(p);

function periodParams(p: Period) {
  if (p.kind === "year") return new URLSearchParams({ year: String(p.year) });
  if (p.kind === "range") return new URLSearchParams({ from: p.from, to: p.to });
  return new URLSearchParams();
}

function usePeriod() {
  const [period, setPeriod] = useState(() => parsePeriod(window.location.hash));
  useEffect(() => {
    const onChange = () => setPeriod(parsePeriod(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return period;
}

function monthLabel(ym: string, withYear = true) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", withYear ? { month: "short", year: "numeric" } : { month: "short" });
}

function periodLabel(p: Period) {
  if (p.kind === "all") return "All time";
  if (p.kind === "year") return String(p.year);
  return p.from === p.to ? monthLabel(p.from) : `${monthLabel(p.from)} to ${monthLabel(p.to)}`;
}

/** The period as words inside a sentence: "in 2025", "all time". */
function inPeriod(p: Period) {
  return p.kind === "all" ? "all time" : `in ${periodLabel(p)}`;
}

function PeriodPicker({ period, years }: { period: Period; years: number[] }) {
  const thisYear = new Date().getFullYear();
  // The current year is always offered, even before anything is recorded.
  const shown = years.includes(thisYear) ? years : [thisYear, ...years];
  const [custom, setCustom] = useState(period.kind === "range");
  const chip = "rounded-sm border px-2.5 py-1 text-sm";
  const on = "border-accent bg-raised font-semibold text-fg";
  const off = "border-line-strong text-muted hover:border-faint hover:text-fg";
  const link = (p: Period, label: string) => {
    const current = periodKey(p) === periodKey(period);
    return (
      <a
        key={periodKey(p)}
        href={periodHash(p)}
        aria-current={current ? "page" : undefined}
        className={`${chip} inline-block ${current ? on : off}`}
      >
        {label}
      </a>
    );
  };
  return (
    <nav aria-label="Period" className="space-y-3">
      {/* Not a list: the app underlines links inside list items, and these are buttons in look. */}
      <div className="flex flex-wrap items-center gap-1.5">
        {link({ kind: "all" }, "All time")}
        {shown.map((y) => link({ kind: "year", year: y }, String(y)))}
        <button
            type="button"
            aria-expanded={custom}
            aria-controls="custom-range"
            onClick={() => setCustom(!custom)}
            className={`${chip} ${period.kind === "range" ? on : off}`}
          >
            Custom range
          </button>
      </div>
      {custom && <RangeForm period={period} />}
    </nav>
  );
}

function RangeForm({ period }: { period: Period }) {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [from, setFrom] = useState(period.kind === "range" ? period.from : `${now.getFullYear()}-01`);
  const [to, setTo] = useState(period.kind === "range" ? period.to : thisMonth);
  const valid = MONTH.test(from) && MONTH.test(to) && from <= to;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) window.location.hash = periodHash({ kind: "range", from, to });
  };
  const input = "rounded-md border border-control bg-canvas px-2 py-1 text-sm text-fg";
  return (
    <form id="custom-range" onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="text-sm text-muted">
        <span className="mb-1 block">From</span>
        <input type="month" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={input} required />
      </label>
      <label className="text-sm text-muted">
        <span className="mb-1 block">To</span>
        <input type="month" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={input} required />
      </label>
      <button
        type="submit"
        disabled={!valid}
        className="btn-action rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:opacity-50"
      >
        Show
      </button>
      {!valid && from && to && <p className="w-full text-sm text-warn">The first month must come before the last.</p>}
    </form>
  );
}

// ---- What the numbers are based on ----

/** One line on where the numbers come from, so a short history isn't mistaken for little play. */
function Coverage({ stats, period }: { stats: Stats; period: Period }) {
  const since = stats.tracked_since ? formatDate(stats.tracked_since) : null;
  const last = stats.last_sync ? formatDate(stats.last_sync) : null;
  let text: ReactNode;
  if (period.kind === "all") {
    text = last ? `Totals from Steam as of your last sync on ${last}.` : "Totals from Steam as of your last sync.";
  } else if (!since) {
    text = "Hours in a year or range are counted from your syncs, and none has recorded play time yet.";
  } else {
    const partial = stats.from !== null && new Date(stats.from) < new Date(stats.tracked_since!);
    text = (
      <>
        Counted from your syncs, {since} to {last}.{" "}
        {partial && <>Time played before {since} isn't included. </>}
        <a href="#help/game-stats" className="text-link hover:text-link-hover">
          How this is counted
        </a>
      </>
    );
  }
  return <p className="text-sm text-muted">{text}</p>;
}

function NothingRecorded({ stats, period }: { stats: Stats; period: Period }) {
  const since = stats.tracked_since ? formatDate(stats.tracked_since) : null;
  return (
    <div className="mt-4 space-y-6">
      <section className="panel rounded-xl border border-line bg-surface p-5">
        <h3 className="heading">No hours recorded {inPeriod(period)}</h3>
        <p className="readable mt-1 text-sm text-muted">
          {period.kind === "all"
            ? "Steam reports no play time for your library."
            : since
              ? `Steam only reports total hours, so the app counts time played from one sync to the next. Your history starts on ${since}.`
              : "Steam only reports total hours, so the app counts time played from one sync to the next. Press Sync library on your library page to start."}
        </p>
      </section>
      {stats.last_played.length > 0 && <LastPlayedPanel stats={stats} period={period} />}
    </div>
  );
}

/** For periods with no recorded hours: the games whose latest session fell in it. */
function LastPlayedPanel({ stats, period }: { stats: Stats; period: Period }) {
  const [all, setAll] = useState(false);
  const shown = all ? stats.last_played : stats.last_played.slice(0, 10);
  return (
    <section className="panel rounded-xl border border-line bg-surface p-5">
      <h3 className="heading">Last played {inPeriod(period)}</h3>
      <p className="readable mt-1 text-sm text-muted">
        Steam keeps only the date you last played each game, so this lists games whose most recent
        session was {inPeriod(period)}, without hours.
      </p>
      <ol className="mt-4 divide-y divide-line">
        {shown.map((g) => (
          <li key={g.appid} className="flex items-center gap-3 py-2">
            <Capsule src={g.header_image} />
            <a href={`#game/${g.appid}`} className="min-w-0 flex-1 truncate font-medium text-fg hover:text-link-hover">
              {g.name}
            </a>
            <span className="shrink-0 text-sm text-muted">{formatDate(g.last_played_at)}</span>
          </li>
        ))}
      </ol>
      <ShowAll count={stats.last_played.length} all={all} setAll={setAll} />
    </section>
  );
}

// ---- The numbers ----

function Headline({ stats, period }: { stats: Stats; period: Period }) {
  const hours = Math.round(stats.minutes / 60);
  const big = "text-3xl font-semibold tabular-nums text-fg";
  const started = stats.library_games > 0 ? Math.round((stats.games_played / stats.library_games) * 100) : 0;
  return (
    <dl className="panel grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-3">
      <div>
        <dt className="label-caps text-xs text-muted">Hours played</dt>
        <dd className={big}>{hours.toLocaleString()}</dd>
      </div>
      <div>
        <dt className="label-caps text-xs text-muted">Games played</dt>
        <dd className={big}>{stats.games_played.toLocaleString()}</dd>
      </div>
      {period.kind === "all" ? (
        <div>
          <dt className="label-caps text-xs text-muted">Library started</dt>
          <dd>
            <span className={big}>{started}%</span>{" "}
            <span className="text-sm text-muted">of {stats.library_games.toLocaleString()} games</span>
          </dd>
        </div>
      ) : (
        <div>
          <dt className="label-caps text-xs text-muted">Played for the first time</dt>
          <dd className={big}>{stats.first_played.toLocaleString()}</dd>
        </div>
      )}
    </dl>
  );
}

function MonthsPanel({ months }: { months: Stats["months"] }) {
  const top = Math.max(1, ...months.map((m) => m.minutes));
  const spansYears = months[0].month.slice(0, 4) !== months[months.length - 1].month.slice(0, 4);
  return (
    <section className="panel rounded-xl border border-line bg-surface p-5">
      <h3 className="heading">By month</h3>
      <ol className="mt-4 flex h-40 items-end gap-1.5">
        {months.map((m) => (
          <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1">
            <span className="sr-only">
              {monthLabel(m.month)}: {m.minutes > 0 ? formatHours(m.minutes) : "nothing played"}
            </span>
            {/* The bar's height is a share of this box, which leaves room for the label below. */}
            <div aria-hidden className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums text-muted">{m.minutes > 0 ? Math.round(m.minutes / 60) : ""}</span>
              <span
                className={`w-full max-w-12 ${m.minutes > 0 ? "bg-accent" : "bg-(--block-off)"}`}
                style={{ height: m.minutes > 0 ? `calc(${(m.minutes / top) * 100}% - 1.25rem)` : "3px", minHeight: "3px" }}
              />
            </div>
            <span aria-hidden className="truncate text-xs text-muted">
              {monthLabel(m.month, spansYears && m.month.endsWith("-01"))}
            </span>
          </li>
        ))}
      </ol>
      <p aria-hidden className="mt-2 text-xs text-faint">Hours per month</p>
    </section>
  );
}

function TopGames({ games, className = "" }: { games: StatsGame[]; className?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? games : games.slice(0, 10);
  const top = Math.max(1, games[0]?.minutes ?? 1);
  return (
    <section className={`panel rounded-xl border border-line bg-surface p-5 ${className}`}>
      <h3 className="heading">Most played</h3>
      <ol className="mt-4 space-y-3">
        {shown.map((g, i) => (
          <li key={g.appid} className="flex items-center gap-3">
            <span aria-hidden className="w-6 shrink-0 text-right text-sm tabular-nums text-faint">
              {i + 1}
            </span>
            <Capsule src={g.header_image} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <a href={`#game/${g.appid}`} className="min-w-0 truncate font-medium text-fg hover:text-link-hover">
                  {g.name}
                </a>
                {g.first_played && (
                  <span className="label-caps shrink-0 rounded-md border border-accent px-1.5 text-[0.7rem] text-fg">
                    First played
                  </span>
                )}
                <span className="ml-auto shrink-0 text-sm tabular-nums text-fg">{formatHours(g.minutes)}</span>
              </div>
              <div aria-hidden className="mt-1 h-2 bg-(--block-off)">
                <div className="h-full bg-accent" style={{ width: `${(g.minutes / top) * 100}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <ShowAll count={games.length} all={all} setAll={setAll} />
    </section>
  );
}

const PLATFORMS = [
  ["windows", "Windows"],
  ["mac", "macOS"],
  ["linux", "Linux"],
  ["deck", "Steam Deck"],
] as const;

function PlatformsPanel({ platforms, total }: { platforms: Stats["platforms"]; total: number }) {
  const rows = PLATFORMS.map(([key, label]) => ({ label, minutes: platforms[key] })).filter((r) => r.minutes > 0);
  if (rows.length === 0) return null;
  return (
    <section className="panel rounded-xl border border-line bg-surface p-5">
      <h3 className="heading">By platform</h3>
      <Bars rows={rows} total={total} />
      <p className="mt-3 text-xs text-faint">Steam counts the Steam Deck apart from Linux.</p>
    </section>
  );
}

function GenresPanel({ genres }: { genres: Stats["genres"] }) {
  if (genres.length === 0) return null;
  const rows = genres.slice(0, 8).map((g) => ({ label: g.genre, minutes: g.minutes }));
  return (
    <section className="panel rounded-xl border border-line bg-surface p-5">
      <h3 className="heading">By genre</h3>
      <Bars rows={rows} total={Math.max(...rows.map((r) => r.minutes))} />
      <p className="mt-3 text-xs text-faint">A game with several genres counts for each.</p>
    </section>
  );
}

/** Labelled bars, each as long as its share of total. */
function Bars({ rows, total }: { rows: { label: string; minutes: number }[]; total: number }) {
  return (
    <ul className="mt-4 space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-fg">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{formatHours(r.minutes)}</span>
          </div>
          <div aria-hidden className="mt-1 h-2 bg-(--block-off)">
            <div className="h-full bg-accent" style={{ width: `${Math.min(100, (r.minutes / Math.max(1, total)) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A game's small store capsule, or an empty frame when it has none. */
function Capsule({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="aspect-[460/215] w-20 shrink-0 overflow-hidden rounded-sm bg-raised">
      {src && !failed && (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      )}
    </div>
  );
}

function ShowAll({ count, all, setAll }: { count: number; all: boolean; setAll: (v: boolean) => void }) {
  if (count <= 10) return null;
  return (
    <button type="button" onClick={() => setAll(!all)} className="mt-4 text-sm text-link hover:text-link-hover">
      {all ? "Show fewer" : `Show all ${count.toLocaleString()}`}
    </button>
  );
}
