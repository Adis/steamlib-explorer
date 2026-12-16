import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchFacets, type Facet } from "./api.ts";
import { activeFilterCount, MIN_REVIEWS, type SetParam, type UrlParams } from "./filters.ts";
import { useSidebarFilters } from "./sidebarFilters.ts";
import { CloseIcon } from "./icons.tsx";

type Props = {
  params: UrlParams;
  setParam: SetParam;
  clearFilters: () => void;
};

export default function FilterPanel({ params, setParam, clearFilters }: Props) {
  const facets = useQuery({ queryKey: ["facets"], queryFn: fetchFacets });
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

      <SyncDataFilters params={params} setParam={setParam} />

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
            placeholder={["0", "any"]}
          />
        </Group>
      )}

      {isShown("reviews") && (
        <Group title="Steam reviews">
          {REVIEW_RATINGS.map(([value, label]) => (
            <Check
              key={value}
              label={label}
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
            placeholder={["from", "to"]}
          />
        </Group>
      )}

      {isShown("platforms") && (
        <Group title="Platforms">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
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
          title="Features"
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

const DETAILS_LABELS: Record<string, string> = {
  ok: "With store details",
  unavailable: "No store page",
  error: "Store details failed",
  pending: "Store details not fetched yet",
};

/**
 * Filters set by the counts in the library panel, which have no controls of
 * their own: shown only while active, each with a button to remove it.
 */
function SyncDataFilters({ params, setParam }: { params: UrlParams; setParam: SetParam }) {
  const details = params.get("details");
  const reviews = params.get("has_reviews");
  const active: [string, string][] = [];
  if (details) active.push(["details", DETAILS_LABELS[details] ?? details]);
  if (reviews) active.push(["has_reviews", reviews === "true" ? "With reviews" : "Without reviews"]);
  if (active.length === 0) return null;
  return (
    <Group title="Sync data">
      <ul className="space-y-1">
        {active.map(([key, label]) => (
          <li key={key} className="flex items-center justify-between gap-2 rounded-md border border-line-strong bg-raised px-2.5 py-1 text-fg">
            {label}
            <button
              onClick={() => setParam(key, null)}
              aria-label={`Remove filter: ${label}`}
              title="Remove filter"
              className="-mr-1 rounded p-0.5 text-muted hover:bg-surface hover:text-fg"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </Group>
  );
}

// Steam's own review ratings, review_score 9 down to 1.
const REVIEW_RATINGS: (readonly [string, string])[] = [
  ["9", "Overwhelmingly Positive"],
  ["8", "Very Positive"],
  ["7", "Positive"],
  ["6", "Mostly Positive"],
  ["5", "Mixed"],
  ["4", "Mostly Negative"],
  ["3", "Negative"],
  ["2", "Very Negative"],
  ["1", "Overwhelmingly Negative"],
];

/** Ticked ratings; an older min_review_score=N link ticks N and every better one. */
function selectedRatings(params: UrlParams): string[] {
  const ticked = params.getAll("review_score");
  if (ticked.length > 0) return ticked;
  const min = Number(params.get("min_review_score"));
  if (!min) return [];
  return REVIEW_RATINGS.map(([v]) => v).filter((v) => Number(v) >= min);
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
}) {
  const { params, setParam, minKey, maxKey, step, placeholder } = props;
  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min={0}
        step={step}
        value={params.get(minKey) ?? ""}
        onChange={(e) => setParam(minKey, e.target.value || null)}
        placeholder={placeholder[0]}
        aria-label={`${minKey.replace("_", " ")}`}
        className={inputClass}
      />
      <span className="text-faint">to</span>
      <input
        type="number"
        min={0}
        step={step}
        value={params.get(maxKey) ?? ""}
        onChange={(e) => setParam(maxKey, e.target.value || null)}
        placeholder={placeholder[1]}
        aria-label={`${maxKey.replace("_", " ")}`}
        className={inputClass}
      />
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
  return (
    <label className="-mx-1 flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-surface">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-3.5 w-3.5 accent-(--color-accent)" />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="tabular-nums text-faint">{count}</span>}
    </label>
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
