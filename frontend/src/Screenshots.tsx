import { useCallback, useEffect, useRef, useState } from "react";
import type { Game } from "./api.ts";
import { CloseIcon, NextIcon, PreviousIcon } from "./icons.tsx";

type Shot = NonNullable<Game["screenshots"]>[number];

/** Smooth scrolling, unless Settings (or the system) asks for less motion. */
const scrollBehavior = (): ScrollBehavior =>
  document.documentElement.dataset.motion === "reduce" ? "auto" : "smooth";

/**
 * The store's screenshots as a strip that scrolls sideways, with buttons to
 * scroll it. Clicking one opens it full size in a preview on this page.
 */
export default function Screenshots({ game }: { game: Game }) {
  const shots = game.screenshots ?? [];
  const strip = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ back: false, forward: false });
  const [open, setOpen] = useState<number | null>(null);

  // Which way the strip can still scroll; checked on scroll and resize.
  const update = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    setCanScroll({
      back: el.scrollLeft > 1,
      forward: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  }, []);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    update();
    const resize = new ResizeObserver(update);
    resize.observe(el);
    return () => resize.disconnect();
  }, [update, shots.length]);

  if (shots.length === 0) return null;

  // About a strip's width at a time, so the next screenshots slide in whole.
  const scroll = (dir: 1 | -1) => {
    const el = strip.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: scrollBehavior() });
  };

  return (
    <section aria-label="Screenshots" className="relative">
      <ul ref={strip} onScroll={update} className="flex snap-x gap-3 overflow-x-auto pb-2">
        {shots.map((shot, i) => (
          <li key={shot.full} className="w-[280px] shrink-0 snap-start">
            <a
              href={shot.full}
              onClick={(e) => {
                // A middle or modified click still opens the image in a new tab.
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                setOpen(i);
              }}
              className="block overflow-hidden panel rounded-xl border border-line bg-raised"
            >
              <img
                src={shot.thumbnail}
                alt={`Screenshot ${i + 1} of ${shots.length}`}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            </a>
          </li>
        ))}
      </ul>
      {canScroll.back && (
        <StripButton side="left" label="Scroll screenshots back" onClick={() => scroll(-1)} />
      )}
      {canScroll.forward && (
        <StripButton side="right" label="Scroll screenshots forward" onClick={() => scroll(1)} />
      )}
      {open !== null && (
        <Preview
          shots={shots}
          index={open}
          onIndex={setOpen}
          onClose={() => {
            // Keep the last one viewed in sight in the strip.
            strip.current?.children[open]?.scrollIntoView({ block: "nearest", inline: "nearest" });
            setOpen(null);
          }}
        />
      )}
    </section>
  );
}

function StripButton({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  const Icon = side === "left" ? PreviousIcon : NextIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`btn-action absolute top-[calc(50%-1.5rem)] ${side === "left" ? "left-2" : "right-2"} inline-flex h-10 w-10 items-center justify-center rounded-md border border-line-strong bg-surface text-fg hover:border-accent hover:bg-raised`}
    >
      <Icon className="h-6 w-6" />
    </button>
  );
}

/**
 * One screenshot full size over the page, in a modal dialog: Escape or the
 * close button closes it, the arrow keys and buttons step through the rest.
 */
function Preview({
  shots,
  index,
  onIndex,
  onClose,
}: {
  shots: Shot[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // showModal focuses the first link; start on the close button instead.
    close.current?.focus();
  }, []);

  const step = (dir: 1 | -1) => onIndex((index + dir + shots.length) % shots.length);
  const shot = shots[index];
  const many = shots.length > 1;

  return (
    <dialog
      ref={dialog}
      aria-label="Screenshot preview"
      onClose={onClose}
      onKeyDown={(e) => {
        if (!many) return;
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
        else return;
        e.preventDefault();
      }}
      // A click on the dimmed backdrop (the dialog itself, outside its content) closes it.
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="m-auto max-h-none max-w-none bg-transparent p-0 text-fg backdrop:bg-black/80"
    >
      <div className="flex max-h-[100dvh] w-[min(1280px,100vw)] flex-col gap-3 p-4">
        {/* A bar in the theme's colours, so it reads on the dark backdrop in light themes too. */}
        <div className="panel flex items-center justify-between gap-3 rounded-md border border-line bg-surface py-1.5 pr-1.5 pl-4 text-sm text-muted">
          <span className="tabular-nums" aria-live="polite">
            Screenshot {index + 1} of {shots.length}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={shot.full}
              target="_blank"
              rel="noreferrer"
              className="text-link hover:text-link-hover"
            >
              Open full size<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <button
              type="button"
              ref={close}
              onClick={() => dialog.current?.close()}
              aria-label="Close preview"
              title="Close (Esc)"
              className="btn-action inline-flex h-10 w-10 items-center justify-center rounded-md border border-line-strong bg-surface text-fg hover:border-accent hover:bg-raised"
            >
              <CloseIcon className="h-6 w-6" />
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 items-center justify-center">
          <img
            key={shot.full}
            src={shot.full}
            alt={`Screenshot ${index + 1} of ${shots.length}`}
            className="max-h-[calc(100dvh-6rem)] w-auto max-w-full rounded-md object-contain"
          />
          {many && (
            <>
              <PreviewButton side="left" onClick={() => step(-1)} />
              <PreviewButton side="right" onClick={() => step(1)} />
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function PreviewButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? PreviousIcon : NextIcon;
  const label = side === "left" ? "Previous screenshot" : "Next screenshot";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={`${label} (${side === "left" ? "←" : "→"})`}
      className={`btn-action absolute top-[calc(50%-1.5rem)] ${side === "left" ? "left-2" : "right-2"} inline-flex h-12 w-12 items-center justify-center rounded-md border border-line-strong bg-surface text-fg hover:border-accent hover:bg-raised`}
    >
      <Icon className="h-6 w-6" />
    </button>
  );
}
