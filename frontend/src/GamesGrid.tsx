import { useState } from "react";
import type { Game } from "./api.ts";
import { formatHours, ReviewLabel, reviewDetail } from "./GamesTable.tsx";
import { gameHref } from "./GameDetails.tsx";
import { steamArtCandidates } from "./steamArt.ts";
import { formatDate, formatTimeAgo, isNewRelease, NewBadge } from "./ui.tsx";

/** The filtered games as box-art cards, like a shelf. */
export default function GamesGrid({ games, unplayedOnly = false }: { games: Game[]; unplayedOnly?: boolean }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-4">
      {games.map((g) => (
        <li key={g.appid}>
          <GameCard game={g} unplayedOnly={unplayedOnly} />
        </li>
      ))}
    </ul>
  );
}

function GameCard({ game, unplayedOnly }: { game: Game; unplayedOnly: boolean }) {
  const played = game.playtime_minutes > 0;
  return (
    <a
      href={gameHref(game.appid)}
      className="group flex h-full flex-col overflow-hidden panel rounded-xl border border-line bg-surface transition-[translate,box-shadow,border-color] duration-150 hover:border-line-strong"
    >
      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 font-medium group-hover:text-link" title={game.name}>
          {game.name}
        </h3>
        <Rating game={game} />

        <div className="mt-2 space-y-0.5 text-xs text-faint">
          {/* With only unplayed games listed, "Never played" on every card says nothing. */}
          {(played || !unplayedOnly) && (
            <p>
              {played ? (
                <>
                  <span className="tabular-nums text-fg">{formatHours(game.playtime_minutes)}</span> played
                </>
              ) : (
                "Never played"
              )}
            </p>
          )}
          {game.last_played_at && (
            <p>
              Last played{" "}
              <time dateTime={game.last_played_at} title={formatDate(game.last_played_at)}>
                {formatTimeAgo(game.last_played_at)}
              </time>
            </p>
          )}
          {game.release_date && <p className="tabular-nums">Released {game.release_date.slice(0, 4)}</p>}
        </div>

        <div className="mt-auto pt-3">
          <Genres game={game} />
        </div>
      </div>
      {/* After the text in the page, shown above it: a screen reader names the
          link by the game first, then the badges. */}
      <div className="relative order-first aspect-[600/900] overflow-hidden bg-raised">
        <Cover game={game} />
        {game.playtime_2weeks_minutes > 0 && (
          <span className="absolute left-2 top-2 label-caps rounded-md bg-accent px-1.5 py-0.5 text-on-accent">
            Recently played
          </span>
        )}
        {isNewRelease(game) && <NewBadge game={game} className="absolute right-2 top-2" />}
      </div>

    </a>
  );
}

/**
 * Steam's tall library cover (600×900), tried where it may be in turn. A game
 * without one shows its wide header art in the middle of the tall frame.
 */
function Cover({ game }: { game: Game }) {
  const covers = steamArtCandidates(game.appid, game.header_image, "library_600x900.jpg");
  const [failed, setFailed] = useState(0);
  const cover = covers[failed];
  if (cover)
    return (
      <img
        src={cover}
        alt=""
        loading="lazy"
        onError={() => setFailed((n) => n + 1)}
        className="h-full w-full object-cover"
      />
    );
  if (!game.header_image) return null;
  return (
    <div className="absolute inset-0 flex items-center">
      <img src={game.header_image} alt="" loading="lazy" className="w-full" />
    </div>
  );
}

/**
 * Steam's rating in words on its own line, e.g. "Very Positive", then the
 * share and count of positive reviews, "80% of 1,234 reviews", so the
 * numbers aren't the part a narrow card cuts off.
 */
function Rating({ game }: { game: Game }) {
  if (game.details_status === "pending")
    return <p className="mt-0.5 truncate text-xs text-faint">Store details not fetched yet</p>;
  if (game.details_status === "unavailable")
    return <p className="mt-0.5 truncate text-xs text-faint">No longer on the Steam store</p>;
  if (!game.review_score_desc || game.review_pct === null)
    return <p className="mt-0.5 truncate text-xs text-faint">No user reviews</p>;
  return (
    <>
      <p className="mt-0.5 text-xs">
        <ReviewLabel pct={game.review_pct}>{game.review_score_desc}</ReviewLabel>
      </p>
      <p className="text-xs tabular-nums text-faint">
        {reviewDetail(game)}
        {game.reviews_total ? (game.reviews_total === 1 ? " review" : " reviews") : ""}
      </p>
    </>
  );
}

const MAX_GENRES = 2;

/**
 * Up to two genres as small tags along the bottom of the card, then "+N".
 * They wrap rather than cut a name short.
 */
function Genres({ game }: { game: Game }) {
  if (game.genres.length === 0) return null;
  const shown = game.genres.slice(0, MAX_GENRES);
  const more = game.genres.length - shown.length;
  const tag = "max-w-full truncate rounded-sm bg-raised px-2 py-0.5 text-[0.6875rem] text-muted";
  return (
    <>
      {/* "+1" means nothing read aloud: screen readers get every genre instead. */}
      <ul aria-hidden className="flex flex-wrap gap-1 border-t border-line pt-2.5" title={game.genres.join(", ")}>
        {shown.map((g) => (
          <li key={g} className={tag}>
            {g}
          </li>
        ))}
        {more > 0 && <li className={`${tag} shrink-0`}>+{more}</li>}
      </ul>
      <p className="sr-only">Genres: {game.genres.join(", ")}</p>
    </>
  );
}
