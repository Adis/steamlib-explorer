import { Fragment, useEffect, useId, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchFacets, type Facet } from "./api.ts";
import {
  activeFilterCount,
  facetParams,
  MIN_REVIEWS,
  REVIEW_RATINGS,
  selectedRatings,
  type SetParam,
  type UrlParams,
} from "./filters.ts";
import { useSidebarFilters } from "./sidebarFilters.ts";

type Props = {
  params: UrlParams;
  setParam: SetParam;
  clearFilters: () => void;
};

export default function FilterPanel({ params, setParam, clearFilters }: Props) {
  // Counts follow the other filters; the old ones stay up while new ones load.
  const facetQuery = facetParams(params);
  const facets = useQuery({
    queryKey: ["facets", facetQuery.toString()],
    queryFn: () => fetchFacets(facetQuery),
    placeholderData: keepPreviousData,
  });
  const ratingCounts = new Map(facets.data?.ratings.map((f) => [f.value, f.games]));
  const active = activeFilterCount(params);
  const { isShown } = useSidebarFilters();
  const ratings = selectedRatings(params);

  return (
    <aside className="space-y-6 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="heading">Filters</h2>
        {active > 0 && (
          <button
            onClick={clearFilters}
            className="text-link hover:text-link-hover"
          >
            Clear all ({active})
          </button>
        )}
      </div>

      {isShown("search") && (
        <SearchBox value={params.get("q") ?? ""} onChange={(v) => setParam("q", v)} />
      )}

      {isShown("played") && (
        <Group title="Played">
          <Segmented
            value={params.get("played") ?? ""}
            options={[
              ["", "All"],
              ["true", "Played"],
              ["false", "Unplayed"],
            ]}
            onChange={(v) => setParam("played", v || null)}
          />
        </Group>
      )}

      {isShown("playtime") && (
        <Group title="Hours played">
          <Range
            params={params}
            setParam={setParam}
            minKey="min_hours"
            maxKey="max_hours"
            step="any"
            placeholder={["min", "max"]}
            labels={["Fewest hours played", "Most hours played"]}
          />
        </Group>
      )}

      {isShown("reviews") && (
        <Group title="Steam reviews">
          <RatingPresets
            ratings={ratings}
            onPick={(set) => {
              setParam("min_review_score", null);
              setParam("review_score", set);
            }}
          />
          {REVIEW_RATINGS.map(([value, label]) => (
            <Check
              key={value}
              label={label}
              count={ratingCounts.get(value)}
              checked={ratings.includes(value)}
              onChange={() => {
                // Links from before the checkboxes used min_review_score; the
                // first click turns it into the equivalent ticked ratings.
                setParam("min_review_score", null);
                setParam("review_score", toggle(ratings, value));
              }}
            />
          ))}
          <div className="mt-2">
            <Check
              label={`Include games with fewer than ${MIN_REVIEWS} reviews`}
              checked={params.get("few_reviews") === "1"}
              onChange={() => setParam("few_reviews", params.get("few_reviews") === "1" ? null : "1")}
            />
            {params.get("q")?.trim() && params.get("few_reviews") !== "1" && (
              <p className="mt-1 text-xs text-faint">Searching by name always includes them.</p>
            )}
          </div>
        </Group>
      )}

      {isShown("metacritic") && (
        <Group title="Metacritic">
          <Select
            value={params.get("min_metacritic") ?? ""}
            onChange={(v) => setParam("min_metacritic", v || null)}
            label="Metacritic"
            options={[["", "Any"], ...[90, 80, 70, 60, 50].map((n) => [String(n), `${n} or more`] as const)]}
          />
        </Group>
      )}

      {isShown("year") && (
        <Group title="Release year">
          <Range
            params={params}
            setParam={setParam}
            minKey="from_year"
            maxKey="to_year"
            step="1"
            placeholder={["earliest", "latest"]}
            labels={["Released from year", "Released up to year"]}
            // The API ignores anything but a whole year: say so instead of silently not filtering.
            invalidHint={(v) => (/^\d{4}$/.test(v) ? null : "Enter a 4-digit year, like 2015.")}
          />
        </Group>
      )}

      {isShown("platforms") && (
        <Group title="Platforms">
          {/* One per line, like the other checkbox groups: side by side they wrapped raggedly. */}
          <div>
            {[
              ["windows", "Windows"],
              ["mac", "macOS"],
              ["linux", "Linux / SteamOS"],
            ].map(([value, label]) => (
              <Check
                key={value}
                label={label}
                checked={params.getAll("platform").includes(value)}
                onChange={() => setParam("platform", toggle(params.getAll("platform"), value))}
              />
            ))}
          </div>
        </Group>
      )}

      {facets.isError && (isShown("genres") || isShown("features")) && (
        <p className="text-warn-fg">Could not load genres: {facets.error.message}</p>
      )}
      {isShown("genres") && (
        <FacetList
          title="Genres"
          facets={facets.data?.genres}
          selected={params.getAll("genre")}
          onChange={(v) => setParam("genre", v)}
        />
      )}
      {isShown("features") && (
        <FacetList
          title="Steam features"
          facets={facets.data?.categories}
          selected={params.getAll("category")}
          onChange={(v) => setParam("category", v)}
        />
      )}
      <a href="#settings" className="block text-xs text-faint hover:text-muted">
        Choose which filters to show
      </a>
    </aside>
  );
}

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="label-caps mb-2 text-muted">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

const inputClass =
  "w-full rounded-md border border-control bg-surface px-2.5 py-1.5 text-fg placeholder:text-faint transition-colors hover:border-faint focus:border-accent";

/** Name search; waits for a pause in typing before filtering. */
function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const pushed = useRef(value);

  // Follow outside changes such as "Clear all" or the back button.
  useEffect(() => {
    if (value !== pushed.current) {
      pushed.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === pushed.current) return;
    const t = setTimeout(() => {
      pushed.current = text;
      onChange(text);
    }, 300);
    return () => clearTimeout(t);
  }, [text, onChange]);

  return (
    <input
      type="search"
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Search by name"
      aria-label="Search by name"
      className={inputClass}
    />
  );
}

function Range(props: {
  params: UrlParams;
  setParam: SetParam;
  minKey: string;
  maxKey: string;
  step: string;
  placeholder: [string, string];
  labels: [string, string];
  /** A message for a value the filter can't use, or null when it's fine. */
  invalidHint?: (value: string) => string | null;
}) {
  const { params, setParam, minKey, maxKey, step, placeholder, labels, invalidHint } = props;
  const hintId = useId();
  const hints = [minKey, maxKey].map((k) => {
    const v = params.get(k);
    return v && invalidHint ? invalidHint(v) : null;
  });
  const hint = hints.find(Boolean) ?? null;
  return (
    <div>
      <div className="flex items-center gap-2">
        {[minKey, maxKey].map((key, i) => (
          <Fragment key={key}>
            {i === 1 && <span className="text-faint">to</span>}
            <input
              type="number"
              min={0}
              step={step}
              value={params.get(key) ?? ""}
              onChange={(e) => setParam(key, e.target.value || null)}
              placeholder={placeholder[i]}
              aria-label={labels[i]}
              aria-invalid={hints[i] ? true : undefined}
              aria-describedby={hints[i] ? hintId : undefined}
              className={inputClass}
            />
          </Fragment>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-warn-fg">
          {hint}
        </p>
      )}
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: (readonly [string, string])[];
  label: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={inputClass}>
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

function Segmented({
  value,
  options,
  onChange,
}: {
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-0.5 rounded-md border border-control bg-surface p-0.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex-1 rounded px-2 py-1 transition-colors ${value === v ? "bg-raised font-medium text-fg shadow-sm ring-1 ring-line-strong" : "text-muted hover:bg-raised hover:text-fg"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * A checkbox with an optional count of the games it would show. An unticked
 * option that would show none is greyed out and can't be ticked.
 */
function Check({
  label,
  checked,
  onChange,
  count,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  count?: number;
}) {
  const dead = count === 0 && !checked;
  return (
    <label
      className={`-mx-1 flex items-center gap-2 rounded px-1 py-0.5 ${dead ? "text-faint" : "cursor-pointer hover:bg-surface"}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={dead}
        className="h-3.5 w-3.5 accent-(--color-accent)"
      />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="tabular-nums text-faint">{count}</span>}
    </label>
  );
}

const RATING_PRESETS: (readonly [string, string[]])[] = [
  ["Positive and up", ["9", "8", "7", "6"]],
  ["Mixed", ["5"]],
  ["Negative and down", ["4", "3", "2", "1"]],
];

/** One-click rating groups above the nine boxes; clicking the active one clears it. */
function RatingPresets({ ratings, onPick }: { ratings: string[]; onPick: (set: string[]) => void }) {
  const current = [...ratings].sort().join();
  return (
    <div className="mb-2 flex flex-wrap gap-1 text-xs" role="group" aria-label="Rating presets">
      {RATING_PRESETS.map(([label, set]) => {
        const active = [...set].sort().join() === current;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(active ? [] : set)}
            className={`rounded-sm border px-1.5 py-0.5 ${active ? "border-accent bg-raised font-semibold text-fg" : "border-line-strong text-muted hover:border-faint hover:text-fg"}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

const COLLAPSED = 8;

/** Genre or category checkboxes; a game must have every checked one. */
function FacetList({
  title,
  facets,
  selected,
  onChange,
}: {
  title: string;
  facets: Facet[] | undefined;
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!facets || facets.length === 0) return null;

  // Checked values stay visible when the list is collapsed.
  const shown = expanded
    ? facets
    : facets.filter((f, i) => i < COLLAPSED || selected.includes(f.value));

  return (
    <Group title={title}>
      {selected.length > 1 && (
        <p className="mb-1 text-xs text-faint">Showing games with all of them</p>
      )}
      {shown.map((f) => (
        <Check
          key={f.value}
          label={f.value}
          count={f.games}
          checked={selected.includes(f.value)}
          onChange={() => onChange(toggle(selected, f.value))}
        />
      ))}
      {facets.length > COLLAPSED && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-1 text-link hover:text-link-hover"
        >
          {expanded ? "Show fewer" : `Show all ${facets.length}`}
        </button>
      )}
    </Group>
  );
}
