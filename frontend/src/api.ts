// Types and fetchers for the Go backend. Every call goes through Vite's proxy
// in development, so paths are relative.

export type User = {
  steam_id: string;
  persona_name: string;
  avatar_url: string;
  /** Unfinished features switched on with FEATURES on the server. */
  features: string[];
};

export type SyncRun = {
  id: number;
  status: "running" | "ok" | "error";
  started_at: string;
  finished_at: string | null;
  games_seen: number;
  details_total: number;
  details_fetched: number;
  details_started_at: string | null; // null while the library is still being read
  seconds_left: number | null; // estimate while store details are fetched
  error: string | null;
};

export type SyncStatus = {
  run: SyncRun | null;
  stats: {
    games: number;
    with_details: number;
    with_reviews: number;
    unavailable: number;
    failed: number;
    played: number; // games with any playtime
    playtime_minutes: number; // total across the library
  };
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // not JSON
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** The signed-in user, or null when signed out. */
export async function fetchMe(): Promise<User | null> {
  try {
    return await request<User>("/api/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

/** Whether the app still needs a Steam Web API key (first run). */
export const fetchSetup = () => request<{ needs_api_key: boolean }>("/api/setup");

/** Checks the key with Steam, then saves it; the error message says what was wrong. */
export const saveApiKey = (key: string) =>
  request<void>("/api/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ steam_api_key: key }),
  });

export const fetchSyncStatus = () => request<SyncStatus>("/api/sync");

export const startSync = () =>
  request<{ run_id: number }>("/api/sync", { method: "POST" });

export const logout = () => request<void>("/auth/logout", { method: "POST" });

export type Game = {
  appid: number;
  name: string;
  store_url: string;
  header_image: string | null;
  short_description: string | null;
  release_date: string | null; // YYYY-MM-DD
  release_date_text: string | null;
  coming_soon: boolean;
  genres: string[];
  categories: string[];
  developers: string[];
  publishers: string[];
  platforms: { windows: boolean; mac: boolean; linux: boolean };
  metacritic_score: number | null;
  metacritic_url: string | null; // Metacritic's review page, when Steam links one
  price_cents: number | null;
  price_currency: string | null;
  is_free: boolean;
  review_score_desc: string | null;
  review_pct: number | null;
  reviews_total: number | null;
  details_status: "pending" | "ok" | "unavailable" | "error";
  playtime_minutes: number;
  playtime_2weeks_minutes: number;
  last_played_at: string | null;
  screenshots?: { thumbnail: string; full: string }[]; // only from fetchGame
};

export type GamesPage = {
  games: Game[];
  total: number;
  limit: number;
  offset: number;
};

export type Facet = { value: string; games: number };
export type Facets = {
  genres: Facet[];
  categories: Facet[];
  ratings: Facet[]; // Steam ratings "9" down to "1"
};

/** One page of games; params are the query string /api/games accepts. */
export const fetchGames = (params: URLSearchParams) =>
  request<GamesPage>(`/api/games?${params}`);

/** One game from the signed-in user's library; 404 when they don't own it. */
export const fetchGame = (appid: number) => request<Game>(`/api/games/${appid}`);

export type DeveloperGame = {
  appid: number;
  name: string;
  store_url: string;
  capsule_image: string | null;
  released_text: string | null; // as the store shows it
  review_score_desc: string | null;
  review_pct: number | null;
  reviews_total: number | null;
  owned: boolean; // in the signed-in user's library
};

/** A developer's games on the Steam store, each marked owned or not. */
export const fetchDeveloperGames = (developer: string) =>
  request<{ developer: string; games: DeveloperGame[] }>(
    `/api/developer-games?${new URLSearchParams({ developer })}`,
  );

/**
 * Genres, categories and ratings with how many games each would show, given
 * the filters in params (the query string /api/games accepts).
 */
export const fetchFacets = (params: URLSearchParams) => request<Facets>(`/api/facets?${params}`);

/** The signed-in user's token for the MCP server (/mcp), used by AI assistants. */
export type McpToken = {
  exists: boolean;
  created_at: string | null;
  token?: string; // only right after it is made: it can't be read again
};

export const fetchMcpToken = () => request<McpToken>("/api/mcp-token");

/** Makes a new token, replacing the old one, and returns it this once. */
export const createMcpToken = () =>
  request<McpToken>("/api/mcp-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });

export const deleteMcpToken = () => request<void>("/api/mcp-token", { method: "DELETE" });

export type StatsGame = {
  appid: number;
  name: string;
  header_image: string | null;
  minutes: number;
  first_played: boolean;
  review_score_desc: string | null;
  review_pct: number | null;
};

/** Game stats for one period, or all time (from and to null). */
export type GameStats = {
  from: string | null;
  to: string | null; // exclusive
  tracked_since: string | null; // first sync that recorded play time
  last_sync: string | null;
  years: number[]; // newest first
  library_games: number;
  minutes: number;
  games_played: number;
  first_played: number;
  platforms: { windows: number; mac: number; linux: number; deck: number };
  games: StatsGame[];
  months: { month: string; minutes: number }[]; // YYYY-MM
  genres: { genre: string; minutes: number }[];
  last_played: { appid: number; name: string; header_image: string | null; last_played_at: string }[];
  /** Minutes per day for the activity tracker: the year, or the last 12 months. */
  days: { date: string; minutes: number }[];
};

/** params: none (all time), year=2025, or from=2025-03&to=2025-09. */
export const fetchGameStats = (params: URLSearchParams) => request<GameStats>(`/api/stats?${params}`);
