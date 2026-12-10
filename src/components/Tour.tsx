import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import { ArrowLeft, ArrowRight, Bell, CalendarDays, Check, ListChecks, Plus, Sparkles, UserRound, X, type LucideIcon } from "lucide-react";
import { useSession } from "../app/session";
import { useMediaQuery } from "../lib/media";
import { closeTour, goToStep, markTourSeen, placeCard, scrollDelta, startTour, tourSeen, tourSteps, useTour, type Box, type PlaceOptions, type Placement, type TourOutcome, type TourStep } from "../lib/tour";
import { Button, cx } from "./ui";
import { motionSrc } from "../lib/motion";

/** Space between a control and the edge of its spotlight. */
const PAD = 8;
/** How long Home gets to settle before the tour opens on a first visit. */
const OPEN_DELAY = 900;

/** Each step's icon and the colour block it sits on, the way Akun's cards mark theirs. */
const MARK: Record<string, { icon: LucideIcon; block: string }> = {
  welcome: { icon: Sparkles, block: "block-mint" },
  new: { icon: Plus, block: "block-blue" },
  status: { icon: ListChecks, block: "block-amber" },
  calendar: { icon: CalendarDays, block: "block-sky" },
  bell: { icon: Bell, block: "block-mist" },
  profile: { icon: UserRound, block: "block-mint" },
};

/**
 * The onboarding tour for PJ accounts. It opens by itself the first time a PJ reaches Home on a
 * device, and again from "Putar tur lagi" in Akun. Closing it (the X or Esc) or finishing it
 * marks it seen for this person on this device. Mounted once, in the Shell.
 */
export function TourHost() {
  const { me, settings } = useSession();
  const { pathname } = useLocation();
  const tour = useTour();
  const pj = me.role === "requester";
  const onHome = pathname === "/";
  const { leadWorkdays, weeklyCap, weeklyMode } = settings.policy;
  const steps = useMemo(() => tourSteps({ leadWorkdays, weeklyCap, weeklyMode }), [leadWorkdays, weeklyCap, weeklyMode]);
  const shownOnHome = useRef(false);

  useEffect(() => {
    if (!pj || !onHome || tour.open || tourSeen(me.id)) return;
    let t = 0;
    const attempt = () => {
      // Sheets and Home's panels are modal <dialog>s in the top layer, above the tour: wait for them to close.
      if (document.querySelector("dialog[open]")) t = window.setTimeout(attempt, 500);
      else startTour();
    };
    t = window.setTimeout(attempt, OPEN_DELAY);
    return () => window.clearTimeout(t);
  }, [pj, onHome, tour.open, me.id]);

  // Akun starts the tour and then goes to Home, so an open tour off Home is only closed once it
  // has been on Home: that is someone leaving mid-tour with the back button.
  useEffect(() => {
    if (!tour.open) {
      shownOnHome.current = false;
      return;
    }
    if (onHome) shownOnHome.current = true;
    else if (shownOnHome.current) {
      markTourSeen(me.id, "closed");
      closeTour();
    }
  }, [tour.open, onHome, me.id]);

  if (!pj || !tour.open || !onHome) return null;
  const finish = (outcome: TourOutcome) => {
    markTourSeen(me.id, outcome);
    closeTour();
  };
  return createPortal(<TourOverlay steps={steps} index={Math.min(tour.step, steps.length - 1)} onFinish={finish} />, document.body);
}

/** The first visible element for a step: the bottom bar and the desktop rail each carry the same targets. */
function findTarget(id: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

interface Hole extends Box {
  r: number;
}

function holeFor(el: HTMLElement): Hole {
  const b = el.getBoundingClientRect();
  const box = { x: b.left - PAD, y: b.top - PAD, width: b.width + PAD * 2, height: b.height + PAD * 2 };
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  const r = Math.min(Number.isFinite(radius) ? radius + PAD : 16, box.width / 2, box.height / 2);
  return { ...box, r: Math.max(r, 12) };
}

/**
 * The bars stuck to the top and bottom of the screen over the control's column: the top bar and
 * the bottom nav, unless the control is in it. They would show through the spotlight.
 */
function barsOver(el: HTMLElement): { top: number; bottom: number } {
  const t = el.getBoundingClientRect();
  const h = window.innerHeight;
  const bars = { top: 0, bottom: 0 };
  for (const bar of document.querySelectorAll<HTMLElement>("#root header, #root nav")) {
    if (bar.contains(el)) continue;
    const { position } = getComputedStyle(bar);
    if (position !== "sticky" && position !== "fixed") continue;
    const r = bar.getBoundingClientRect();
    if (r.height === 0 || r.right <= t.left || r.left >= t.right) continue;
    if (r.top <= 1 && r.bottom < h / 2) bars.top = Math.max(bars.top, r.bottom);
    else if (r.bottom >= h - 1 && r.top > h / 2) bars.bottom = Math.max(bars.bottom, h - r.top);
  }
  return bars;
}

/** The spotlight stops at a bar's edge, so the bar stays dimmed; a control almost hidden under one keeps its whole outline. */
function clipToBars(hole: Hole, bars: { top: number; bottom: number }): Hole {
  const top = Math.max(hole.y, bars.top);
  const bottom = Math.min(hole.y + hole.height, window.innerHeight - bars.bottom);
  if (bottom - top < 24 || (top === hole.y && bottom === hole.y + hole.height)) return hole;
  return { ...hole, y: top, height: bottom - top };
}

const sameHole = (a: Hole | null, b: Hole | null) =>
  a === b || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** The scrim's outline: the whole screen, minus a rounded rectangle around the control. */
function scrimPath(w: number, h: number, hole: Hole): string {
  const { x, y, width, height } = hole;
  const r = Math.min(hole.r, width / 2, height / 2);
  const outer = `M0 0H${w}V${h}H0Z`;
  if (width <= 0 || height <= 0) return outer;
  return `${outer}M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

const viewport = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight });

function TourOverlay({ steps, index, onFinish }: { steps: TourStep[]; index: number; onFinish: (outcome: TourOutcome) => void }) {
  const step = steps[index]!;
  const last = index === steps.length - 1;
  const mark = MARK[step.id];
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const titleId = useId();
  const bodyId = useId();
  const card = useRef<HTMLDivElement>(null);
  const scrim = useRef<SVGPathElement>(null);
  const ring = useRef<SVGRectElement>(null);
  const [view, setView] = useState(viewport);
  const [hole, setHole] = useState<Hole | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [placed, setPlaced] = useState(false);

  const next = useCallback(() => (last ? onFinish("finished") : goToStep(index + 1)), [last, index, onFinish]);
  const back = useCallback(() => index > 0 && goToStep(index - 1), [index]);

  // The page behind stays put for screen readers and the keyboard while the tour is open.
  useEffect(() => {
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => root?.removeAttribute("inert");
  }, []);

  // Measure the control: on scroll, resize, size changes, and a slow poll for a block that is
  // still loading when the step starts.
  useEffect(() => {
    const measure = (): HTMLElement | null => {
      const el = step.target ? findTarget(step.target) : null;
      const next = el ? clipToBars(holeFor(el), barsOver(el)) : null;
      setHole((prev) => (sameHole(prev, next) ? prev : next));
      setView((prev) => {
        const v = viewport();
        return prev.width === v.width && prev.height === v.height ? prev : v;
      });
      return el;
    };
    const onChange = () => void measure();
    const target = measure();
    const observer = new ResizeObserver(onChange);
    observer.observe(document.body);
    if (target) observer.observe(target);
    const poll = window.setInterval(onChange, 400);
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      window.clearInterval(poll);
      window.removeEventListener("resize", onChange);
      window.removeEventListener("scroll", onChange, { capture: true });
    };
  }, [step.target]);

  // The card's own size, for placing it.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const read = () => setSize((prev) => (prev && prev.width === el.offsetWidth && prev.height === el.offsetHeight ? prev : { width: el.offsetWidth, height: el.offsetHeight }));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A control in the desktop rail gets the card on its right, beside the rail rather than over it.
  const options: PlaceOptions | undefined = useMemo(
    () => (hole && view.width >= 1024 && hole.x + hole.width < view.width * 0.2 ? { order: ["right", "bottom", "top", "left"] } : undefined),
    [hole, view],
  );
  const placement: Placement | null = useMemo(() => (size ? placeCard(hole, size, view, options) : null), [hole, size, view, options]);

  // Once per step, as soon as the control and the card are both measured: scroll the control into
  // view, with room for the card beside it.
  const scrolledFor = useRef(-1);
  const found = hole !== null;
  useEffect(() => {
    if (!size || !found || scrolledFor.current === index || !step.target) return;
    const el = findTarget(step.target);
    const box = card.current;
    if (!el || !box) return;
    scrolledFor.current = index;
    // Read the card now: `size` still holds the last step's card until its observer fires.
    const delta = scrollDelta(holeFor(el), { width: box.offsetWidth, height: box.offsetHeight }, viewport(), { ...options, bars: barsOver(el) });
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });
  }, [index, size, found, step.target, options, reduced]);

  // Show the card once it has a place, so it never flies in from the corner.
  useEffect(() => {
    if (!placement || placed) return;
    const raf = requestAnimationFrame(() => setPlaced(true));
    return () => cancelAnimationFrame(raf);
  }, [placement, placed]);

  // Move the spotlight to the new control. The path is tweened by hand (an SVG path has no CSS
  // transition), and it is written straight to the DOM so React does not render every frame.
  const drawn = useRef<Hole | null>(null);
  useEffect(() => {
    const centre: Hole = { x: view.width / 2, y: view.height / 2, width: 0, height: 0, r: 0 };
    const to = hole ?? (drawn.current ? { ...drawn.current, x: drawn.current.x + drawn.current.width / 2, y: drawn.current.y + drawn.current.height / 2, width: 0, height: 0 } : centre);
    const from = drawn.current ?? { ...to, x: to.x + to.width / 2, y: to.y + to.height / 2, width: 0, height: 0 };
    const paint = (h: Hole) => {
      drawn.current = h;
      scrim.current?.setAttribute("d", scrimPath(view.width, view.height, h));
      const r = ring.current;
      if (r) {
        r.setAttribute("x", String(h.x));
        r.setAttribute("y", String(h.y));
        r.setAttribute("width", String(Math.max(h.width, 0)));
        r.setAttribute("height", String(Math.max(h.height, 0)));
        r.setAttribute("rx", String(Math.min(h.r, h.width / 2, h.height / 2)));
        r.style.opacity = h.width > 1 && hole ? "1" : "0";
      }
    };
    if (reduced) {
      paint(to);
      return;
    }
    const start = performance.now();
    const duration = 320;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const e = 1 - Math.pow(1 - t, 3);
      const mix = (a: number, b: number) => a + (b - a) * e;
      paint({ x: mix(from.x, to.x), y: mix(from.y, to.y), width: mix(from.width, to.width), height: mix(from.height, to.height), r: mix(from.r, to.r) });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hole, view, reduced]);

  // Focus the main button on every step; the live region reads out where you are.
  useEffect(() => {
    if (!placed) return;
    card.current?.querySelector<HTMLButtonElement>("[data-tour-primary]")?.focus({ preventScroll: true });
  }, [index, placed]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onFinish("closed");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, back, onFinish]);

  // Tab stays inside the card.
  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !card.current) return;
    const items = [...card.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
    if (!items.length) return;
    const first = items[0]!;
    const end = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="tour">
      {/* Catches every click and tap: only the card can be used while the tour is open. */}
      <div aria-hidden className="fixed inset-0 z-[60]" />
      <svg aria-hidden className="pointer-events-none fixed inset-0 z-[60]" width={view.width} height={view.height} viewBox={`0 0 ${view.width} ${view.height}`}>
        <path ref={scrim} className="tour-scrim" fillRule="evenodd" d={`M0 0H${view.width}V${view.height}H0Z`} />
        <rect ref={ring} className="tour-ring" fill="none" strokeWidth={3} style={{ opacity: 0 }} />
      </svg>

      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        onKeyDown={trap}
        className={cx(
          "tour-card fixed top-0 left-0 z-[61] max-h-[calc(100dvh-24px)] w-[min(360px,calc(100vw-24px))] overflow-y-auto rounded-sheet bg-raised p-4 text-ink shadow-float ring-1 ring-line",
          placed ? "opacity-100" : "opacity-0",
          placed && "tour-card-moves",
        )}
        style={placement ? { transform: `translate3d(${Math.round(placement.x)}px, ${Math.round(placement.y)}px, 0)` } : undefined}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-label text-muted">
            Langkah {index + 1} dari {steps.length}
          </p>
          <button
            type="button"
            onClick={() => onFinish("closed")}
            aria-label="Tutup tur"
            title="Tutup tur"
            className="press -my-2 -mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-200 hover:bg-surface-hover hover:text-ink"
          >
            <X className="size-[18px]" strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        {/* Progress as a step bar, like the one over the request form. */}
        <div aria-hidden className="mt-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((s, i) => (
            <span key={s.id} className={cx("h-1.5 rounded-full transition-colors duration-200", i <= index ? "bg-accent" : "bg-line-strong")} />
          ))}
        </div>

        <div className="mt-3 aspect-[2/1] overflow-hidden rounded-tile bg-block-ink ring-1 ring-line">
          {reduced ? (
            <img src={motionSrc(`${step.clip}-ready.jpg`)} alt={step.clipLabel} width={720} height={360} className="block size-full object-cover" />
          ) : (
            <video
              key={step.clip}
              src={motionSrc(`${step.clip}.mp4`)}
              poster={motionSrc(`${step.clip}-start.jpg`)}
              role="img"
              aria-label={step.clipLabel}
              autoPlay
              muted
              loop
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              preload="auto"
              width={720}
              height={360}
              // Some phone browsers pause a muted video when the page comes back into view; start it again.
              onPause={(e) => {
                if (!document.hidden) void e.currentTarget.play().catch(() => undefined);
              }}
              className="pointer-events-none block size-full object-cover select-none"
            />
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          {mark && (
            <span aria-hidden className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-[14px]", mark.block)}>
              <mark.icon className="size-[18px]" />
            </span>
          )}
          <h2 id={titleId} className="title-block min-w-0 text-[22px] leading-6">
            {step.title}
          </h2>
        </div>
        <p id={bodyId} className="mt-3 text-sm text-ink-soft">
          {step.body}
        </p>

        {/* Back and on, laid out like the bar under the request form. */}
        <div className="mt-4 flex items-center justify-between gap-3">
          {index > 0 ? (
            <Button variant="ghost" icon={<ArrowLeft className="size-4" aria-hidden />} onClick={back}>
              Kembali
            </Button>
          ) : (
            <span />
          )}
          <Button data-tour-primary iconRight={last ? <Check className="size-4" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />} onClick={next}>
            {last ? "Selesai" : "Lanjut"}
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {placed ? `Langkah ${index + 1} dari ${steps.length}: ${step.title}` : ""}
      </p>
    </div>
  );
}
