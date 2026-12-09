import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { RequestItem } from "../../shared/types";
import { trackFor, trackPosition } from "../../shared/workflow";
import { cx } from "./ui";

type TrackReq = Pick<RequestItem, "status" | "kind" | "service">;

function progress(req: TrackReq): { stops: ReturnType<typeof trackFor>; pos: number; fill: number } {
  const stops = trackFor(req);
  const pos = trackPosition(req);
  const fill = pos < 0 ? 0 : pos >= stops.length ? 1 : pos / (stops.length - 1);
  return { stops, pos, fill };
}

/** Fills from zero on mount so a status change reads as movement. */
function useAnimatedFill(target: number) {
  const [fill, setFill] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFill(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return fill;
}

/**
 * The production track, the one object every request carries: Brief, Desain, Review, Tayang.
 * The current stop is the rounded diamond from the + button: "this is where it is now".
 */
export function ProductionTrack({ req, onDark }: { req: TrackReq; onDark?: boolean }) {
  const { stops, pos, fill } = progress(req);
  const shown = useAnimatedFill(fill);
  const stopped = pos < 0;
  const at = (i: number) => `${(i / (stops.length - 1)) * 100}%`;
  return (
    <div>
      <div className="relative mx-[11px] h-[22px]">
        <div className={cx("absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full", onDark ? "bg-white/25" : "bg-line")} />
        <div
          className={cx("absolute inset-x-0 top-1/2 h-1 origin-left -translate-y-1/2 rounded-full transition-transform duration-700 ease-[var(--ease-out-soft)]", onDark ? "bg-white" : "bg-orbit")}
          style={{ transform: `scaleX(${shown})` }}
        />
        {stops.map((s, i) => {
          const done = !stopped && (i < pos || pos >= stops.length);
          const current = !stopped && i === pos;
          return (
            <span key={s.key} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: at(i) }}>
              {current ? (
                <span className={cx("block size-4 rotate-45 rounded-[5px] ring-4 animate-dot-in", onDark ? "bg-white ring-white/30" : "bg-orbit ring-halo")} />
              ) : (
                <span
                  className={cx(
                    "flex size-[18px] items-center justify-center rounded-full transition-colors duration-500",
                    done ? (onDark ? "bg-white text-featured-ink" : "bg-accent text-on-accent") : onDark ? "bg-white/35" : "bg-surface ring-2 ring-line-strong",
                  )}
                >
                  {done && <Check className="size-3" strokeWidth={3} aria-hidden />}
                </span>
              )}
            </span>
          );
        })}
      </div>
      <ol className="relative mx-[11px] mt-2 h-4 text-label">
        {stops.map((s, i) => (
          <li
            key={s.key}
            className={cx(
              "absolute top-0 whitespace-nowrap",
              i === 0 ? "-left-[11px]" : i === stops.length - 1 ? "-right-[11px]" : "-translate-x-1/2",
              onDark ? (i === pos ? "font-bold text-white" : "text-white") : i === pos ? "font-bold text-ink" : "text-muted",
            )}
            style={i === 0 || i === stops.length - 1 ? undefined : { left: at(i) }}
            aria-current={i === pos ? "step" : undefined}
          >
            {s.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The same track for list cards: one short segment per stop, filled up to where the request is. */
export function MiniTrack({ req, className }: { req: TrackReq; className?: string }) {
  const { stops, pos } = progress(req);
  const stopped = pos < 0;
  return (
    <div className={cx("grid gap-1", className)} style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }} aria-hidden>
      {stops.map((s, i) => {
        const done = !stopped && (i < pos || pos >= stops.length);
        const current = !stopped && i === pos;
        return (
          <span key={s.key} className="h-1 overflow-hidden rounded-full bg-line">
            {(done || current) && (
              <span
                className={cx("block h-full origin-left rounded-full animate-grow-x", done ? "bg-orbit" : "bg-orbit/45")}
                style={{ animationDelay: `${i * 70}ms` }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}
