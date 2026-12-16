// The filters in effect, as a row of chips above the results. The sidebar
// scrolls, folds away on narrow screens and can hide groups (Settings), so
// this row is the one place that always shows what is narrowing the list.

import {
  MIN_REVIEWS,
  REVIEW_RATINGS,
  selectedRatings,
  type SetParam,
  type UrlParams,
} from "./filters.ts";
import { CloseIcon } from "./icons.tsx";

type Chip = { id: string; label: string; remove: () => void };

const PLATFORMS: Record<string, string> = {
  windows: "Windows",
  mac: "macOS",
  linux: "Linux / SteamOS",
};

const DETAILS_LABELS: Record<string, string> = {
  ok: "With store details",
  unavailable: "No store page",
  error: "Store details failed",
  pending: "Store details not fetched yet",
};

function hoursLabel(min: string | null, max: string | null) {
  if (min && max) return `${min} to ${max} hours`;
  if (min) return `${min}+ hours`;
  if (max) return `Up to ${max} hours`;
  return null;
}

/** Half-typed years don't filter (see apiParams), so they get no chip. */
function yearsLabel(from: string | null, to: string | null) {
  const year = (y: string | null) => (y && /^\d{4}$/.test(y) ? y : null);
  const [a, b] = [year(from), year(to)];
  if (a && b) return a === b ? `Released in ${a}` : `Released ${a} to ${b}`;
  if (a) return `Released ${a} or later`;
  if (b) return `Released ${b} or earlier`;
  return null;
}

/** One chip for the ticked ratings: their names, "X or better", or a count. */
function ratingsLabel(ticked: string[]) {
  const names = REVIEW_RATINGS.filter(([v]) => ticked.includes(v)).map(([, name]) => name);
  if (names.length <= 2) return names.join(", ");
  const scores = ticked.map(Number);
  const lowest = Math.min(...scores);
  const fromTop = scores.length === 10 - lowest; // 9 down to lowest, no gaps
  if (fromTop) return `${REVIEW_RATINGS.find(([v]) => Number(v) === lowest)![1]} or better`;
  return `${names.length} Steam ratings`;
}

export function activeFilterChips(params: UrlParams, setParam: SetParam): Chip[] {
  const chips: Chip[] = [];
  const one = (key: string, label: string | null) => {
    if (label) chips.push({ id: key, label, remove: () => setParam(key, null) });
  };
  const each = (key: string, label: (v: string) => string) => {
    for (const v of params.getAll(key)) {
      if (!v) continue;
      chips.push({
        id: `${key}=${v}`,
        label: label(v),
        remove: () => setParam(key, params.getAll(key).filter((x) => x !== v)),
      });
    }
  };
  const both = (a: string, b: string, label: string | null) => {
    if (label)
      chips.push({
        id: `${a}+${b}`,
        label,
        remove: () => {
          setParam(a, null);
          setParam(b, null);
        },
      });
  };

  const q = params.get("q")?.trim();
  one("q", q ? `Name: “${q}”` : null);
  const played = params.get("played");
  one("played", played === "true" ? "Played" : played === "false" ? "Unplayed" : null);
  both("min_hours", "max_hours", hoursLabel(params.get("min_hours"), params.get("max_hours")));

  const ratings = selectedRatings(params);
  both("review_score", "min_review_score", ratings.length ? ratingsLabel(ratings) : null);
  const minPct = params.get("min_review"); // older links
  one("min_review", minPct ? `Reviews ${minPct}%+` : null);
  one("few_reviews", params.get("few_reviews") === "1" ? `With fewer than ${MIN_REVIEWS} reviews` : null);

  const meta = params.get("min_metacritic");
  one("min_metacritic", meta ? `Metacritic ${meta}+` : null);
  both("from_year", "to_year", yearsLabel(params.get("from_year"), params.get("to_year")));
  each("platform", (v) => PLATFORMS[v] ?? v);
  each("genre", (v) => v);
  each("category", (v) => v);

  const details = params.get("details");
  one("details", details ? (DETAILS_LABELS[details] ?? details) : null);
  const reviews = params.get("has_reviews");
  one("has_reviews", reviews ? (reviews === "true" ? "With reviews" : "Without reviews") : null);
  return chips;
}

export default function ActiveFilters({
  params,
  setParam,
}: {
  params: UrlParams;
  setParam: SetParam;
}) {
  const chips = activeFilterChips(params, setParam);
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <h3 className="sr-only">Active filters</h3>
      <ul className="contents">
        {chips.map((c) => (
          <li key={c.id}>
            <button
              onClick={c.remove}
              aria-label={`Remove filter: ${c.label}`}
              title="Remove filter"
              className="inline-flex max-w-sm items-center gap-1.5 rounded-md border border-line-strong bg-raised py-1 pl-2.5 pr-1.5 text-fg hover:border-faint hover:bg-surface"
            >
              <span className="truncate">{c.label}</span>
              <CloseIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
