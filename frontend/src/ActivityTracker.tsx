import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { formatHours } from "./GamesTable.tsx";

type Day = { date: string; minutes: number };

/**
 * Activity tracker: one square per day, weeks as columns (Monday on top),
 * coloured by how long you played. The colours are steps of the theme's
 * accent mixed into the empty-square colour (index.css .activity-*), so the
 * tracker follows every theme.
 *
 * For keyboard and screen reader users it is an ARIA grid with one tab stop:
 * arrow keys move by day (up, down) and week (left, right), Home and End go
 * to the first and last day, and each square says its date and hours.
 */
export default function ActivityTracker({
  days,
  trackedSince,
  title,
}: {
  days: Day[];
  trackedSince: string | null;
  title: string;
}) {
  const { weeks, monthLabels } = useMemo(() => layout(days), [days]);
  const today = isoDay(new Date());
  const since = trackedSince ? isoDay(new Date(trackedSince)) : null;
  const playedDays = days.filter((d) => d.minutes > 0).length;
  const streak = longestStreak(days);
  // The day under the pointer or the keyboard, described below the grid.
  // Start on today, or the last day of a past year.
  const lastIndex = days.reduce((last, d, i) => (d.date <= today ? i : last), -1);
  const [active, setActive] = useState(Math.max(0, lastIndex));
  const [focusable, setFocusable] = useState(Math.max(0, lastIndex));
  const cells = useRef<(HTMLDivElement | null)[]>([]);

  const describe = (d: Day) => {
    const date = longDate(d.date);
    if (d.date > today) return `${date}: still to come`;
    if (since === null || d.date < since) return `${date}: not recorded`;
    return d.minutes > 0 ? `${date}: ${formatHours(d.minutes)}` : `${date}: not played`;
  };

  const move = (e: KeyboardEvent, index: number) => {
    const step: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
    let next = index;
    if (e.key in step) next = index + step[e.key];
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = days.length - 1;
    else return;
    e.preventDefault();
    next = Math.min(days.length - 1, Math.max(0, next));
    setFocusable(next);
    setActive(next);
    cells.current[next]?.focus();
  };

  const current = days[active];
  return (
    <section className="panel rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="heading" id="activity-title">
          Activity <span className="font-normal text-muted">· {title}</span>
        </h3>
        <p className="text-sm text-muted">
          Played on <span className="font-medium tabular-nums text-fg">{playedDays}</span>{" "}
          {playedDays === 1 ? "day" : "days"}
          {streak > 1 && (
            <>
              {" "}· longest streak <span className="font-medium tabular-nums text-fg">{streak}</span> days
            </>
          )}
        </p>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-grid grid-cols-[auto_1fr] gap-x-2">
          {/* Month names above the week where each month starts. */}
          <span />
          <div aria-hidden className="activity-months relative h-4 text-xs text-muted">
            {monthLabels.map((m) => (
              <span key={m.week} className="absolute" style={{ left: `calc(${m.week} * var(--activity-step))` }}>
                {m.label}
              </span>
            ))}
          </div>
          <div aria-hidden className="activity-weekdays grid text-xs text-muted">
            {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) => (
              <span key={i} className="leading-none">
                {d}
              </span>
            ))}
          </div>
          <div
            role="grid"
            aria-labelledby="activity-title"
            aria-describedby="activity-key"
            className="activity-grid grid"
            onMouseLeave={() => setActive(focusable)}
          >
            {/* One row per weekday, so arrow keys and screen readers read it like a calendar. */}
            {Array.from({ length: 7 }, (_, row) => (
              <div role="row" key={row} className="contents">
                {weeks.map((week, col) => {
                  const cell = week[row];
                  if (cell === null) {
                    return <div key={col} role="presentation" style={{ gridRow: row + 1, gridColumn: col + 1 }} />;
                  }
                  const d = days[cell];
                  const notRecorded = since === null || d.date < since;
                  const future = d.date > today;
                  return (
                    <div
                      key={col}
                      ref={(el) => {
                        cells.current[cell] = el;
                      }}
                      role="gridcell"
                      tabIndex={cell === focusable ? 0 : -1}
                      aria-label={describe(d)}
                      aria-selected={cell === active}
                      onKeyDown={(e) => move(e, cell)}
                      onFocus={() => {
                        setFocusable(cell);
                        setActive(cell);
                      }}
                      onMouseEnter={() => setActive(cell)}
                      data-level={future ? undefined : level(d.minutes)}
                      className={`activity-cell ${future ? "activity-future" : ""} ${notRecorded && !future ? "activity-unrecorded" : ""}`}
                      style={{ gridRow: row + 1, gridColumn: col + 1 }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <p className="text-muted" aria-hidden>
          {current ? describe(current) : ""}
        </p>
        <div id="activity-key" className="flex items-center gap-1.5 text-xs text-muted">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} aria-hidden data-level={l} className="activity-cell" />
          ))}
          <span>More</span>
          <span className="sr-only">: no play, under 1 hour, 1 to 2 hours, 2 to 4 hours, 4 hours or more</span>
        </div>
      </div>
    </section>
  );
}

/** Colour step for a day: none, under 1 h, 1 to 2 h, 2 to 4 h, 4 h and up. */
function level(minutes: number) {
  return minutes <= 0 ? 0 : minutes < 60 ? 1 : minutes < 120 ? 2 : minutes < 240 ? 3 : 4;
}

/**
 * Weeks as columns of seven day indexes (Monday first), null where the
 * range starts mid-week or ends early, and where each month's label goes.
 */
function layout(days: Day[]) {
  const weeks: (number | null)[][] = [];
  const monthLabels: { week: number; label: string }[] = [];
  days.forEach((d, i) => {
    const date = parseDay(d.date);
    const row = (date.getDay() + 6) % 7; // Monday = 0
    if (i === 0 || row === 0) weeks.push(Array(7).fill(null));
    weeks[weeks.length - 1][row] = i;
    if (date.getDate() === 1 || i === 0) {
      const week = weeks.length - 1;
      // Skip a label that would crowd the previous one (a range starting late in a month).
      if (!monthLabels.length || week - monthLabels[monthLabels.length - 1].week >= 3) {
        monthLabels.push({ week, label: date.toLocaleDateString("en-GB", { month: "short" }) });
      } else if (date.getDate() === 1) {
        monthLabels[monthLabels.length - 1] = { week, label: date.toLocaleDateString("en-GB", { month: "short" }) };
      }
    }
  });
  return { weeks, monthLabels };
}

function longestStreak(days: Day[]) {
  let best = 0;
  let run = 0;
  for (const d of days) {
    run = d.minutes > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function parseDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function longDate(iso: string) {
  return parseDay(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
