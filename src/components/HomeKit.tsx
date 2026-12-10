import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { ArrowUpRight, Building2, CalendarDays, ChevronRight, Clock3, UserRound, X } from "lucide-react";
import { FORMAT_BY_CODE, formatLabel } from "../../shared/constants";
import type { RequestItem } from "../../shared/types";
import { due, fmtDayMonth, fmtRange } from "../lib/format";
import { morph, morphName } from "../lib/morph";
import { DatePoster, FormatIcon, FormatTile } from "./RequestBits";
import { ProductionTrack } from "./Track";
import { buttonClass, cx, Skeleton, StatusPill } from "./ui";
import "./home.css";

/**
 * Home's pieces, after the user's mobile reference video: a colour field behind a centred
 * greeting, a status strip, a stack of cards whose front card grows into a dark panel, rows of
 * round chips, and schedule cards that open in place. Every figure is counted from real requests.
 */


// ---------------------------------------------------------------------------
// Morphing panels

/**
 * Opens and closes one panel at a time, letting the card that opened it grow into it. The card
 * gets its `view-transition-name` only for the transition, so page-to-page slides still carry it
 * along with the rest of the page.
 */
export function useMorphPanel<T extends string>() {
  const [openKey, setOpenKey] = useState<T | null>(null);
  const trigger = useRef<{ el: HTMLElement; name: string } | null>(null);
  const open = (key: T, el: HTMLElement, name: string) => {
    trigger.current = { el, name };
    el.style.viewTransitionName = name;
    morph(
      () => {
        el.style.viewTransitionName = "";
        setOpenKey(key);
      },
      undefined,
      "open",
    );
  };
  const close = () => {
    const t = trigger.current;
    morph(
      () => {
        setOpenKey(null);
        if (t?.el.isConnected) t.el.style.viewTransitionName = t.name;
      },
      () => {
        if (t) t.el.style.viewTransitionName = "";
      },
      "close",
    );
  };
  return { openKey, open, close };
}

/**
 * The dark panel a card grows into, over a frosted scrim. Built on <dialog>, so focus stays
 * inside, Escape closes it and the page behind is inert. The close button comes first in the
 * markup, so it takes focus, and sits in the top right corner.
 */
export function MorphPanel({
  open,
  name,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  name: string;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    const root = document.documentElement;
    if (open && !d.open) {
      // Keep the scrollbar's room while the page is locked, so nothing behind the scrim shifts.
      if (window.innerWidth > root.clientWidth) root.style.setProperty("scrollbar-gutter", "stable");
      root.style.overflow = "hidden";
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      root.style.overflow = "";
      root.style.removeProperty("scrollbar-gutter");
    }
  }, [open]);
  useEffect(
    () => () => {
      document.documentElement.style.overflow = "";
      document.documentElement.style.removeProperty("scrollbar-gutter");
    },
    [],
  );

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-ink backdrop:bg-transparent"
    >
      {open && (
        <>
          <div aria-hidden className="morph-scrim absolute inset-0 bg-scrim backdrop-blur-md" onClick={onClose} />
          <div className="pointer-events-none relative flex h-full items-center justify-center px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
            <div
              className="morph-item block-ink pointer-events-auto relative flex max-h-full w-full max-w-[420px] flex-col overflow-hidden rounded-sheet shadow-float ring-1 ring-white/10"
              style={{ viewTransitionName: name }}
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                title="Tutup"
                className="press absolute top-3 right-3 z-10 inline-flex size-11 items-center justify-center rounded-full bg-block-ink/70 text-white ring-1 ring-white/20 backdrop-blur transition-colors duration-200 hover:bg-block-ink"
              >
                <X className="size-5" aria-hidden />
              </button>
              {children}
            </div>
          </div>
        </>
      )}
    </dialog>,
    document.body,
  );
}

/** Title and one line under it, at the top of a panel; leaves room for the close button. */
export function PanelHeader({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  return (
    <header className="shrink-0 px-5 pt-5 pr-16 pb-1">
      <h2 id={id} className="title-block">
        {title}
      </h2>
      {children && <p className="mt-1 text-sm text-(--block-muted)">{children}</p>}
    </header>
  );
}

/** Requests as rows inside a dark panel; each opens the request. Rows rise in one after another. */
export function PanelRows({ items, today, showDepartment }: { items: RequestItem[]; today: string; showDepartment?: boolean }) {
  return (
    <ul className="space-y-2">
      {items.map((r, i) => (
        <li key={r.id} className="animate-rise-in" style={{ animationDelay: `${60 + Math.min(i, 6) * 30}ms` }}>
          <Link
            to={`/requests/${r.id}`}
            viewTransition
            className="press flex items-center gap-3 rounded-[20px] bg-(--block-chip) p-2.5 pr-3 transition-colors duration-200 hover:bg-white/15"
          >
            <FormatTile format={r.format} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{r.title}</span>
              <span className="mt-1 flex min-w-0 items-center gap-2">
                <StatusPill status={r.status} className="shrink-0" />
                <span className="min-w-0 truncate text-label text-(--block-muted)">
                  {showDepartment ? `${r.department || "Tanpa divisi"}, ` : ""}
                  {r.publishDate ? `${fmtDayMonth(r.publishDate)}, ${due(r.publishDate, today)}` : "Belum dijadwalkan"}
                </span>
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-(--block-muted)" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Hero

/**
 * The top of Home: a slow colour field in the brand's mint and blue that bleeds to the screen's
 * edges on a phone, a centred greeting with the name set large, and whatever sits under it (the
 * status strip). On a laptop the field becomes a rounded panel.
 */
export function HomeHero({ name, sub, children }: { name: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section aria-labelledby="home-hello" className="relative isolate pb-2">
      <div
        aria-hidden
        className={cx(
          "hero-field -top-[calc(env(safe-area-inset-top)+96px)] -right-5 -left-5 h-[calc(env(safe-area-inset-top)+430px)] sm:-right-6 sm:-left-6",
          // From 1024px the panel starts level with the top of the header row, which sits inside it.
          "lg:-top-[76px] lg:-right-5 lg:-left-5 lg:h-[436px] lg:rounded-sheet",
        )}
      >
        <span />
        <span />
        <span />
      </div>
      <div className="flex flex-col items-center px-2 pt-3 pb-7 text-center lg:pt-6 lg:pb-10">
        <p className="text-body font-medium text-ink-soft animate-rise-in">Selamat datang,</p>
        <h1 id="home-hello" className="title-page mt-1 max-w-full animate-rise-in [animation-delay:60ms]">
          {name}
        </h1>
        {sub && <p className="mt-3 rounded-full bg-surface/70 px-3 py-1 font-mono text-label text-ink-soft ring-1 ring-line backdrop-blur animate-rise-in [animation-delay:120ms]">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

export type PillTone = "amber" | "mint" | "accent";

const PILL_BADGE: Record<PillTone, string> = {
  amber: "bg-block-amber text-on-block",
  mint: "bg-block-mint text-on-block",
  accent: "bg-accent text-on-accent",
};

/** The frosted strip under the greeting: a round badge, one sentence, a chevron. */
export function HeroPill({ to, tone, badge, children }: { to: string; tone: PillTone; badge: ReactNode; children: ReactNode }) {
  return (
    <Link
      to={to}
      viewTransition
      className="press relative mx-auto flex min-h-14 w-full max-w-[440px] items-center gap-3 rounded-full bg-surface/80 py-2 pr-4 pl-2 shadow-raised ring-1 ring-line backdrop-blur-xl transition-colors duration-200 animate-rise-in [animation-delay:160ms] hover:bg-surface"
    >
      <span aria-hidden className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full font-mono text-[15px] font-medium tabular", PILL_BADGE[tone])}>
        {badge}
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{children}</span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// The status card

/**
 * Home's main card: the figures that matter now, and the card that grows into the panel it
 * opens. Hidden while its panel is open, so the card and the panel read as one object.
 */
export function StatusCard({
  ref,
  hidden,
  labelledBy,
  children,
  ...rest
}: { ref?: Ref<HTMLElement>; hidden: boolean; labelledBy: string; children: ReactNode } & Record<`data-${string}`, string>) {
  return (
    <section
      ref={ref}
      aria-labelledby={labelledBy}
      className="morph-item relative rounded-card bg-raised p-5 shadow-raised ring-1 ring-line animate-rise-in [animation-delay:200ms] sm:p-6"
      style={{ visibility: hidden ? "hidden" : undefined }}
      {...rest}
    >
      {children}
    </section>
  );
}

export interface Stat {
  label: string;
  value: number;
  to: string;
  /** Filled amber: the count that needs someone now. */
  focus?: boolean;
}

/** Counts in a row of soft tiles; each opens its filtered list. */
export function StatTiles({ stats, pending, className }: { stats: Stat[]; pending: boolean; className?: string }) {
  return (
    <ol className={cx("grid gap-2", className)} style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
      {stats.map((s) => (
        <li key={s.label} className="min-w-0">
          <Link
            to={s.to}
            viewTransition
            aria-label={`${s.label}: ${s.value} request`}
            className={cx(
              "press flex min-h-[76px] flex-col justify-between gap-1 rounded-tile px-3 py-2.5 transition-colors duration-200",
              s.focus ? "bg-block-amber text-on-block hover:bg-block-amber/85" : "bg-gray-soft text-ink hover:bg-surface-hover",
            )}
          >
            {pending ? <Skeleton className="h-7 w-8" /> : <span className="font-mono text-[26px] leading-7 font-medium tabular">{s.value}</span>}
            <span className={cx("text-label leading-4 font-semibold text-balance", s.focus ? "text-on-block/80" : "text-muted")}>{s.label}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** The line under a stack card's title: a clock and when the next request goes live. */
export function NextUp({ items, today, empty }: { items: RequestItem[]; today: string; empty: string }) {
  const next = items
    .filter((r) => r.publishDate && (r.publishEnd || r.publishDate) >= today)
    .sort((a, b) => a.publishDate.localeCompare(b.publishDate))[0];
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-meta text-muted">
      <Clock3 className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{next ? `Tayang terdekat ${fmtDayMonth(next.publishDate)}, ${due(next.publishDate, today)}` : empty}</span>
    </p>
  );
}

// ---------------------------------------------------------------------------
// Chips

export interface ChipItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Tints the icon's circle. */
  tint?: "mint" | "sky" | "amber" | "plain";
  count?: number;
}

const TINT: Record<NonNullable<ChipItem["tint"]>, string> = {
  mint: "bg-block-mint text-on-block",
  sky: "bg-block-sky text-on-block",
  amber: "bg-block-amber text-on-block",
  plain: "bg-gray-soft text-ink",
};

/**
 * Round chips in two staggered rows that scroll sideways on a phone, as in the reference's
 * services. From 1024px they wrap instead.
 */
export function ChipRows({ items, label }: { items: ChipItem[]; label: string }) {
  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half)];
  return (
    <nav aria-label={label} className="no-scrollbar -mx-5 overflow-x-auto overscroll-x-contain px-5 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:overflow-visible lg:px-0">
      <div className="flex w-max flex-col gap-2.5 lg:w-auto lg:flex-row lg:flex-wrap">
        {rows.map((row, r) => (
          <ul key={r} className="flex gap-2.5 lg:contents">
            {row.map((c, i) => (
              <li key={c.to} className="animate-rise-in" style={{ animationDelay: `${240 + (r * half + i) * 30}ms` }}>
                <Link
                  to={c.to}
                  viewTransition
                  className="press inline-flex h-12 items-center gap-2.5 rounded-full bg-surface py-1.5 pr-4 pl-1.5 text-sm font-semibold whitespace-nowrap text-ink ring-1 ring-line transition-colors duration-200 hover:bg-surface-hover"
                >
                  <span aria-hidden className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-full", TINT[c.tint ?? "plain"])}>
                    {c.icon}
                  </span>
                  {c.label}
                  {!!c.count && <span className="rounded-full bg-gray-soft px-2 py-0.5 font-mono text-label font-medium tabular text-ink-soft">{c.count}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </nav>
  );
}

/** A format chip: its icon, tinted mint for content and sky for everything else. */
export function formatChip(code: string): ChipItem {
  return {
    to: `/requests/new?format=${code}`,
    label: formatLabel(code),
    icon: <FormatIcon format={code} className="size-[18px]" />,
    tint: FORMAT_BY_CODE[code]?.kind === "non_content" ? "sky" : "mint",
  };
}

// ---------------------------------------------------------------------------
// Schedule

/** The date set as a poster: the day huge, the month and weekday beside it, the format faint. */
function MetaLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden className="inline-flex shrink-0 [&>svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

/**
 * Upcoming publish dates as cards that scroll sideways on a phone, like the reference's list.
 * A card opens in place into a bigger one with the details and a way to the full request.
 */
export function ScheduleCards({
  items,
  pending,
  today,
  empty,
  showDepartment,
}: {
  items: RequestItem[];
  pending: boolean;
  today: string;
  empty: ReactNode;
  showDepartment?: boolean;
}) {
  const panel = useMorphPanel<string>();
  const titleId = useId();
  const open = items.find((r) => r.id === panel.openKey) ?? null;

  if (pending) {
    return (
      <div className="-mx-5 flex gap-3 overflow-hidden px-5 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:px-0 xl:grid-cols-1" aria-busy aria-label="Memuat jadwal">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-[236px] w-[min(72vw,264px)] shrink-0 rounded-card lg:w-auto" />
        ))}
      </div>
    );
  }
  if (!items.length) return <p className="rounded-card bg-surface px-5 py-5 text-sm text-muted ring-1 ring-line">{empty}</p>;

  return (
    <>
      <ul className="no-scrollbar -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto overscroll-x-contain px-5 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 lg:pb-0 xl:grid-cols-1">
        {items.map((r, i) => (
          <li key={r.id} className="w-[min(72vw,264px)] shrink-0 snap-start animate-rise-in lg:w-auto" style={{ animationDelay: `${260 + i * 50}ms` }}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(e) => panel.open(r.id, e.currentTarget, morphName(r.id))}
              className="morph-item press flex w-full flex-col rounded-card bg-surface p-2 text-left ring-1 ring-line transition-shadow duration-200 hover:shadow-raised"
              style={{ visibility: panel.openKey === r.id ? "hidden" : undefined }}
            >
              <DatePoster date={r.publishDate} format={r.format} />
              <span className="flex min-w-0 flex-col gap-2 px-2 pt-3 pb-2">
                <span className="flex items-center gap-2">
                  <StatusPill status={r.status} />
                  <span className="font-mono text-label text-muted">{due(r.publishDate, today)}</span>
                </span>
                <span className="line-clamp-2 min-h-11 text-body leading-[22px] font-semibold [overflow-wrap:anywhere] text-ink">{r.title}</span>
                <span className="flex flex-col gap-1 text-meta text-muted">
                  <MetaLine icon={<FormatIcon format={r.format} />}>{formatLabel(r.format)}</MetaLine>
                  {showDepartment && <MetaLine icon={<Building2 />}>{r.department || "Tanpa divisi"}</MetaLine>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <MorphPanel open={!!open} name={open ? morphName(open.id) : "morph-none"} onClose={panel.close} labelledBy={titleId}>
        {open && <ScheduleDetail req={open} today={today} titleId={titleId} />}
      </MorphPanel>
    </>
  );
}

function ScheduleDetail({ req, today, titleId }: { req: RequestItem; today: string; titleId: string }) {
  const month = req.publishDate.slice(0, 7);
  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
      <DatePoster date={req.publishDate} format={req.format} size="lg" />
      <div className="px-3 pt-4 pb-2">
        <div className="flex items-center gap-2 animate-rise-in [animation-delay:60ms]">
          <StatusPill status={req.status} />
          <span className="font-mono text-label text-(--block-muted)">{due(req.publishDate, today)}</span>
        </div>
        <h2 id={titleId} className="mt-2 text-h2 font-semibold [overflow-wrap:anywhere] animate-rise-in [animation-delay:80ms]">
          {req.title}
        </h2>
        <div className="mt-3 flex flex-col gap-1.5 text-meta text-(--block-muted) animate-rise-in [animation-delay:100ms]">
          <MetaLine icon={<FormatIcon format={req.format} />}>
            {formatLabel(req.format)}
            {req.slidesCount ? `, ${req.slidesCount} slide` : ""}
          </MetaLine>
          <MetaLine icon={<Clock3 />}>
            {fmtRange(req.publishDate, req.publishEnd)}
            {req.publishTime ? `, pukul ${req.publishTime}` : ""}
          </MetaLine>
          <MetaLine icon={<Building2 />}>{req.department || "Tanpa divisi"}</MetaLine>
          {req.requesterName && <MetaLine icon={<UserRound />}>{req.requesterName}</MetaLine>}
        </div>
        <div className="mt-5 animate-rise-in [animation-delay:120ms]">
          <ProductionTrack req={req} onDark />
        </div>
        <div className="mt-5 flex items-center gap-2 animate-rise-in [animation-delay:140ms]">
          <Link to={`/requests/${req.id}`} viewTransition className={buttonClass("light", "md", false, "flex-1")}>
            <ArrowUpRight className="size-4" aria-hidden />
            Buka detail
          </Link>
          <Link
            to={`/calendar?m=${month}&d=${req.publishDate}`}
            viewTransition
            aria-label="Lihat di kalender"
            title="Lihat di kalender"
            className="press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-(--block-chip) text-white transition-colors duration-200 hover:bg-white/20"
          >
            <CalendarDays className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
