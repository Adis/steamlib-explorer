import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { ReactNode } from "react";
import { MixedIcon, ThumbsDownIcon, ThumbsUpIcon } from "./icons.tsx";
import type { Game } from "./api.ts";
import { useTableColumns } from "./tableColumns.ts";
import { gameHref } from "./GameDetails.tsx";
import { formatDate, isNewRelease, NewBadge } from "./ui.tsx";

/** Sort keys accepted by GET /api/games, by column id. */
const SORT_KEYS: Record<string, string> = {
  name: "name",
  playtime: "playtime",
  recent: "recent",
  last_played: "last_played",
  review: "review",
  metacritic: "metacritic",
  release: "release",
};

const col = createColumnHelper<Game>();

const columns = [
  col.accessor("name", {
    id: "name",
    header: "Game",
    cell: ({ row }) => <NameCell game={row.original} />,
  }),
  col.accessor("playtime_minutes", {
    id: "playtime",
    header: "Hours played",
    cell: ({ getValue }) =>
      getValue() > 0 ? (
        formatHours(getValue())
      ) : (
        // A quiet dash, so the column doesn't fill up with words; read as "never played".
        <Muted>
          <span aria-hidden>–</span>
          <span className="sr-only">never played</span>
        </Muted>
      ),
    meta: { numeric: true },
  }),
  col.accessor("playtime_2weeks_minutes", {
    id: "recent",
    header: "Last 2 weeks",
    cell: ({ getValue }) => (getValue() > 0 ? formatHours(getValue()) : <Muted>–</Muted>),
    meta: { numeric: true },
  }),
  col.accessor("last_played_at", {
    id: "last_played",
    header: "Last played",
    cell: ({ getValue }) => {
      const v = getValue();
      return v ? formatDate(v) : <Muted>–</Muted>;
    },
    meta: { numeric: true },
  }),
  col.accessor("review_pct", {
    id: "review",
    header: "Steam reviews",
    cell: ({ row }) => <ReviewCell game={row.original} />,
    meta: { numeric: true },
  }),
  col.accessor("metacritic_score", {
    id: "metacritic",
    header: "Metacritic",
    cell: ({ getValue }) => getValue() ?? <Muted>–</Muted>,
    meta: { numeric: true },
  }),
  col.accessor("release_date", {
    id: "release",
    header: "Released",
    cell: ({ row }) => {
      const g = row.original;
      if (g.release_date) return g.release_date.slice(0, 4);
      return <Muted>{g.release_date_text || "–"}</Muted>;
    },
    meta: { numeric: true },
  }),
  col.accessor("platforms", {
    id: "platforms",
    header: "Platforms",
    cell: ({ getValue }) => <Platforms p={getValue()} />,
    // Narrower windows show platforms in the name cell instead (NameCell).
    meta: { wideOnly: true },
  }),
];

type Props = {
  games: Game[];
  sort: string;
  descending: boolean;
  onSort: (sort: string, order: "asc" | "desc" | null) => void;
  /** Only unplayed games are listed: the play columns would all be empty. */
  unplayedOnly?: boolean;
};

const PLAY_COLUMNS = ["playtime", "recent", "last_played"];

export default function GamesTable({ games, sort, descending, onSort, unplayedOnly = false }: Props) {
  const { hidden: chosenHidden } = useTableColumns();
  const hidden = unplayedOnly ? [...chosenHidden, ...PLAY_COLUMNS] : chosenHidden;
  // Sorting and paging happen in the database; the table only renders a page.
  const table = useReactTable({
    data: games,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (g) => String(g.appid),
    manualSorting: true,
    manualPagination: true,
    state: {
      sorting: [{ id: sort, desc: descending }],
      columnVisibility: Object.fromEntries(hidden.map((id) => [id, false])),
    },
  });

  const clickHeader = (id: string) => {
    const key = SORT_KEYS[id];
    if (!key) return;
    if (key === sort) onSort(key, descending ? "asc" : "desc");
    else onSort(key, null); // each column starts in its natural direction
  };

  return (
    <div className="overflow-x-auto panel rounded-xl border border-line bg-surface/40">
      <table className="w-full text-sm">
        <caption className="sr-only">Your games. Column headers with a button sort the table.</caption>
        <thead className="border-b border-line bg-surface label-caps text-left text-faint">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((h) => {
                const sortable = h.column.id in SORT_KEYS;
                const sorted = h.column.getIsSorted();
                const numeric = isNumeric(h.column.columnDef.meta);
                return (
                  <th
                    key={h.id}
                    scope="col"
                    aria-sort={sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined}
                    className={`px-2 py-2.5 align-bottom xl:whitespace-nowrap font-semibold xl:px-3 ${numeric ? "text-right" : ""} ${wideOnlyClass(h.column.columnDef.meta)}`}
                  >
                    {sortable ? (
                      <button
                        onClick={() => clickHeader(h.column.id)}
                        className={`inline-flex items-center gap-1 uppercase hover:text-fg ${sorted ? "text-fg" : ""}`}
                      >
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <span aria-hidden className="w-3">
                          {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : ""}
                        </span>
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-line/70">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="transition-colors hover:bg-raised/50">
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className={`px-2 py-2 align-middle xl:px-3 ${isNumeric(cell.column.columnDef.meta) ? "whitespace-nowrap text-right tabular-nums" : ""} ${wideOnlyClass(cell.column.columnDef.meta)}`}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function isNumeric(meta: unknown) {
  return (meta as { numeric?: boolean } | undefined)?.numeric === true;
}

/** Columns shown only from xl (1280px) up, so the table fits beside the filters. */
function wideOnlyClass(meta: unknown) {
  return (meta as { wideOnly?: boolean } | undefined)?.wideOnly ? "hidden xl:table-cell" : "";
}

/** "Win, Linux": the platforms in words, for the name cell on narrower windows. */
function platformNames(p: Game["platforms"]) {
  return [
    ["Win", p.windows],
    ["Mac", p.mac],
    ["Linux", p.linux],
  ]
    .filter(([, on]) => on)
    .map(([label]) => label)
    .join(", ");
}

function NameCell({ game }: { game: Game }) {
  return (
    <div className="flex min-w-56 items-center gap-3">
      {game.header_image ? (
        <img
          src={game.header_image}
          alt=""
          loading="lazy"
          className="h-[37px] w-[80px] shrink-0 rounded object-cover ring-1 ring-white/5"
        />
      ) : (
        <div className="h-[37px] w-[80px] shrink-0 rounded bg-raised" />
      )}
      <div className="min-w-0 flex-1">
        <a href={gameHref(game.appid)} className="font-medium transition-colors hover:text-link">
          {game.name}
        </a>
        {isNewRelease(game) && <NewBadge game={game} className="ml-2 align-[0.1em] leading-none" />}
        {/* Long genre lists are cut off with an ellipsis instead of widening
            the column: contain-inline-size keeps this line out of the
            table's width calculation, so the table fits its box. */}
        <div className="truncate text-xs text-faint contain-inline-size" title={game.details_status === "ok" ? game.genres.join(", ") : undefined}>
          {/* Below xl the Platforms column is hidden; the platforms lead this line. */}
          {game.details_status === "ok" && platformNames(game.platforms) && (
            <span className="xl:hidden">{platformNames(game.platforms)} · </span>
          )}
          {game.details_status === "pending"
            ? "Store details not fetched yet"
            : game.details_status === "unavailable"
              ? "No longer on the Steam store"
              : game.genres.join(", ")}
        </div>
      </div>
    </div>
  );
}

/** Steam's rating in words, with the share and count beneath, as on the cards. */
function ReviewCell({ game }: { game: Game }) {
  if (game.review_pct === null) return <Muted>–</Muted>;
  return (
    <span>
      <ReviewLabel pct={game.review_pct}>
        {game.review_score_desc || `${Math.round(game.review_pct)}%`}
      </ReviewLabel>
      <span className="block text-xs text-faint">{reviewDetail(game)}</span>
    </span>
  );
}

/** "80% of 68,133": the positive share and the number of reviews. */
export function reviewDetail(game: Game) {
  const pct = game.review_pct === null ? "" : `${Math.round(game.review_pct)}%`;
  return game.reviews_total ? `${pct} of ${game.reviews_total.toLocaleString()}` : pct;
}

function Platforms({ p }: { p: Game["platforms"] }) {
  const supported = [
    ["Win", p.windows],
    ["Mac", p.mac],
    ["Linux", p.linux],
  ].filter(([, on]) => on);
  if (supported.length === 0) return <Muted>–</Muted>;
  return (
    <span className="flex gap-1 text-xs">
      {supported.map(([label]) => (
        <span key={String(label)} className="rounded border border-line-strong px-1.5 py-px text-[0.6875rem] text-muted">
          {label}
        </span>
      ))}
    </span>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-faint">{children}</span>;
}

export function formatHours(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = minutes / 60;
  return `${h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString()} h`;
}

/** Text colour for a positive-review percentage. */
/**
 * The rating in its colour, after a thumbs up, a dash or a thumbs down, so
 * it can be read without telling the colours apart.
 */
export function ReviewLabel({ pct, children }: { pct: number; children: ReactNode }) {
  const Icon = pct >= 70 ? ThumbsUpIcon : pct >= 40 ? MixedIcon : ThumbsDownIcon;
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${reviewColor(pct)}`}>
      <Icon className="h-3.5 w-3.5" />
      {children}
    </span>
  );
}

export function reviewColor(pct: number) {
  return pct >= 80
    ? "text-review-great"
    : pct >= 70
      ? "text-review-good"
      : pct >= 40
        ? "text-review-mixed"
        : "text-review-bad";
}
