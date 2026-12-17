// Explorer filters live in the page's query string, so a filtered view can be
// bookmarked, shared and survives a reload. Names match GET /api/games, plus
// `page`, `from_year` and `to_year`, which are translated in apiParams.

import { useCallback, useEffect, useRef, useState } from "react";

export const DEFAULT_LIMIT = 50;

/** Sort used when the address bar has none; must match the backend default. */
export const DEFAULT_SORT = "review";

/**
 * Steam shows no rating below this many reviews ("3 user reviews"), so such
 * games are hidden unless `few_reviews` is set; otherwise a 100% from three
 * reviews tops the Reviews sort.
 */
export const MIN_REVIEWS = 10;

/**
 * Filters a first visit starts with: Overwhelmingly Positive games, ticked in
 * the sidebar like any other choice. Once the explorer has a saved view, even
 * an empty one after Clear all, that view is used instead.
 */
export const DEFAULT_VIEW = "review_score=9";

/**
 * Whether the list leaves out games with fewer than MIN_REVIEWS reviews. A
 * name search never does: the rule keeps the Reviews sort honest, and someone
 * typing a name is looking for that game, however few reviews it has.
 */
export function hidesFewReviews(p: UrlParams) {
  return p.get("few_reviews") !== "1" && !p.get("q")?.trim();
}

/** Query parameters passed to the backend unchanged. */
const PASS_THROUGH = [
  "q",
  "genre",
  "category",
  "played",
  "min_hours",
  "max_hours",
  "min_review", // kept so older bookmarked links still filter
  "min_review_score", // kept so older links still filter; the panel now sets review_score
  "review_score",
  "min_metacritic",
  "platform",
  "details", // store details state; set by the library panel's counts
  "has_reviews", // set by the library panel's counts
  "sort",
  "order",
  "limit",
];

export type UrlParams = URLSearchParams;

/** Steam's own review ratings, review_score 9 down to 1. */
export const REVIEW_RATINGS: (readonly [string, string])[] = [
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
export function selectedRatings(params: UrlParams): string[] {
  const ticked = params.getAll("review_score");
  if (ticked.length > 0) return ticked;
  const min = Number(params.get("min_review_score"));
  if (!min) return [];
  return REVIEW_RATINGS.map(([v]) => v).filter((v) => Number(v) >= min);
}
export type SetParam = (key: string, value: string | string[] | null) => void;

export function pageOf(p: UrlParams) {
  return Math.max(1, Math.floor(Number(p.get("page"))) || 1);
}

export function limitOf(p: UrlParams) {
  return Number(p.get("limit")) || DEFAULT_LIMIT;
}

/** The /api/games query for the explorer's URL state. */
export function apiParams(p: UrlParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of p) {
    if (PASS_THROUGH.includes(k) && v.trim() !== "") out.append(k, v);
  }
  if (hidesFewReviews(p)) out.set("min_reviews", String(MIN_REVIEWS));
  // Half-typed years are ignored instead of producing a 400.
  const from = p.get("from_year");
  if (from && /^\d{4}$/.test(from)) out.set("released_after", `${from}-01-01`);
  const to = p.get("to_year");
  if (to && /^\d{4}$/.test(to)) out.set("released_before", `${to}-12-31`);
  const page = pageOf(p);
  if (page > 1) out.set("offset", String((page - 1) * limitOf(p)));
  return out;
}

/** The /api/facets query: the games query without sorting or paging. */
export function facetParams(p: UrlParams): URLSearchParams {
  const out = apiParams(p);
  for (const k of ["sort", "order", "limit", "offset"]) out.delete(k);
  return out;
}

/**
 * Number of active filters, ignoring sorting, paging and whether games with
 * few reviews are included: that is a view choice like sorting, so "all my
 * games" (the library panel's count) doesn't read as a filtered list.
 */
/** URL keys that set one filter together: a range's two ends, or the ways to pick ratings. */
const FILTER_GROUP: Record<string, string> = {
  min_hours: "hours",
  max_hours: "hours",
  from_year: "year",
  to_year: "year",
  review_score: "rating",
  min_review_score: "rating",
};

/**
 * How many filters are in use, counting each filter once however many of
 * its boxes are ticked: three genres are one filter, as are both ends of a
 * range. The view choices (sort, page size, games with few reviews) don't count.
 */
export function activeFilterCount(p: UrlParams) {
  const ignore = ["sort", "order", "limit", "page", "few_reviews"];
  const groups = new Set<string>();
  for (const [k, v] of p.entries()) {
    if (!ignore.includes(k) && v !== "") groups.add(FILTER_GROUP[k] ?? k);
  }
  return groups.size;
}

/** Parameters kept when filters are cleared or a library count replaces them. */
const VIEW_KEEP = ["sort", "order", "limit", "few_reviews"];

/**
 * The explorer link for a library panel count: only these filters, plus
 * games with few reviews, so the list matches the count. Sorting and page
 * size stay as they are.
 */
export function libraryCountHref(filters: Record<string, string>) {
  const current = new URLSearchParams(window.location.search);
  const next = new URLSearchParams();
  for (const k of VIEW_KEEP) {
    const v = current.get(k);
    if (v) next.set(k, v);
  }
  next.set("few_reviews", "1");
  for (const [k, v] of Object.entries(filters)) next.set(k, v);
  return `?${next}`;
}

/**
 * Opens an explorer link without reloading the page: a new history entry
 * (so Back returns to the previous filters), and the explorer picks it up
 * like a Back press.
 */
export function openExplorerLink(href: string) {
  const qs = href.replace(/^\?/, "");
  window.history.pushState(null, "", `${window.location.pathname}?${qs}`);
  saveLastView(qs);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** localStorage key holding the explorer's last query string. */
const LAST_VIEW_KEY = "explorer.lastView";

function saveLastView(qs: string) {
  try {
    localStorage.setItem(LAST_VIEW_KEY, qs);
  } catch {
    // Storage blocked: the view just isn't remembered.
  }
}

/**
 * The address bar's parameters, or, when it has none, the sort, filters and
 * page from the last visit, so reopening the app resumes where you left off.
 * A first visit gets DEFAULT_VIEW.
 */
function initialParams(): URLSearchParams {
  const search = window.location.search;
  if (search) {
    saveLastView(search.slice(1)); // an opened link counts as the last view
    return new URLSearchParams(search);
  }
  let saved = DEFAULT_VIEW;
  try {
    saved = localStorage.getItem(LAST_VIEW_KEY) ?? DEFAULT_VIEW;
  } catch {
    // Storage blocked: start from the defaults.
  }
  if (saved) {
    const { pathname, hash } = window.location;
    window.history.replaceState(null, "", `${pathname}?${saved}${hash}`);
  }
  return new URLSearchParams(saved);
}

/**
 * The page's query string as state. setParam replaces one parameter and goes
 * back to page 1; setPage changes only the page.
 */
export function useUrlParams() {
  const [params, setParams] = useState(initialParams);
  const current = useRef(params);

  useEffect(() => {
    const onPop = () => {
      current.current = new URLSearchParams(window.location.search);
      setParams(current.current);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const commit = useCallback((next: URLSearchParams) => {
    current.current = next;
    const qs = next.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `?${qs}` : window.location.pathname,
    );
    saveLastView(qs);
    setParams(next);
  }, []);

  const setParam: SetParam = useCallback(
    (key, value) => {
      const next = new URLSearchParams(current.current);
      next.delete(key);
      next.delete("page");
      for (const v of Array.isArray(value) ? value : value ? [value] : []) {
        next.append(key, v);
      }
      commit(next);
    },
    [commit],
  );

  const setPage = useCallback(
    (page: number) => {
      const next = new URLSearchParams(current.current);
      if (page > 1) next.set("page", String(page));
      else next.delete("page");
      commit(next);
    },
    [commit],
  );

  /** Sets sort and order together. order null means the backend default. */
  const setSort = useCallback(
    (sort: string, order: "asc" | "desc" | null) => {
      const next = new URLSearchParams(current.current);
      next.delete("page");
      if (sort === DEFAULT_SORT) next.delete("sort");
      else next.set("sort", sort);
      if (order) next.set("order", order);
      else next.delete("order");
      commit(next);
    },
    [commit],
  );

  /** Clears every filter but keeps sorting, page size and the few-reviews choice. */
  const clearFilters = useCallback(() => {
    const next = new URLSearchParams();
    for (const k of VIEW_KEEP) {
      const v = current.current.get(k);
      if (v) next.set(k, v);
    }
    commit(next);
  }, [commit]);

  return { params, setParam, setPage, setSort, clearFilters };
}
