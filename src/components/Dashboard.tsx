import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { formatLabel } from "../../shared/constants";
import type { RequestItem } from "../../shared/types";
import { cx, Skeleton } from "./ui";

/**
 * Home's blocks, after the user's dashboard reference: solid colour cards with condensed
 * uppercase titles, a round arrow to the full list, and figures counted from the requests the
 * page already has. Nothing here is estimated.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export type BlockTone = "blue" | "mint" | "sky" | "mist" | "amber" | "ink" | "surface";

const BLOCK: Record<BlockTone, string> = {
  blue: "block-blue",
  mint: "block-mint",
  sky: "block-sky",
  mist: "block-mist",
  amber: "block-amber",
  ink: "block-ink",
  surface: "card [--block-muted:var(--color-muted)] [--block-chip:var(--color-gray-soft)]",
};

/** Requests that still count toward the schedule: not cancelled, not rejected, with a date. */
function scheduled(items: RequestItem[]): RequestItem[] {
  return items.filter((r) => r.publishDate && r.status !== "cancelled" && r.status !== "rejected");
}

/** The twelve months ending with the one `today` falls in, oldest first, as YYYY-MM. */
export function lastTwelveMonths(today: string): string[] {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------

/** The round arrow in a block's corner that opens the full list. */
export function ArrowLink({ to, label, onBlock = true, className }: { to: string; label: string; onBlock?: boolean; className?: string }) {
  return (
    <Link
      to={to}
      viewTransition
      aria-label={label}
      title={label}
      className={cx(
        "press inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-200",
        onBlock ? "bg-white text-on-block hover:bg-white/85" : "bg-chip text-on-chip ring-1 ring-black/5 hover:bg-chip/85",
        className,
      )}
    >
      <ArrowUpRight className="size-5" strokeWidth={2.2} aria-hidden />
    </Link>
  );
}

/** A solid colour card with a condensed title, after the reference. */
export function Block({
  tone,
  title,
  titleId,
  action,
  className,
  children,
}: {
  tone: BlockTone;
  title: ReactNode;
  titleId?: string;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={titleId} className={cx("relative isolate flex min-w-0 flex-col overflow-hidden rounded-card p-5 sm:p-6 animate-rise-in", BLOCK[tone], className)}>
      <div className="flex min-h-11 items-start justify-between gap-3">
        <h2 id={titleId} className="title-block min-w-0 pt-1.5">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------

export interface Stage {
  label: string;
  value: number;
  to: string;
  /** The one circle filled dark: what needs attention first. */
  focus?: boolean;
}

/**
 * Counts as a row of circles, after the reference's capacity row: one circle per stage, the
 * figure inside, the stage named above it. The circle that needs you is filled dark.
 */
export function StageCircles({ stages, pending, className }: { stages: Stage[]; pending: boolean; className?: string }) {
  return (
    <ol className={cx("grid gap-2", className)} style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
      {stages.map((s) => (
        <li key={s.label} className="min-w-0">
          <Link
            to={s.to}
            viewTransition
            aria-label={`${s.label}: ${s.value} request`}
            className="press group flex flex-col items-center gap-2 rounded-tile py-1 outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            <span aria-hidden className="w-full truncate text-center text-label font-semibold text-(--block-muted)">
              {s.label}
            </span>
            {pending ? (
              <Skeleton className="size-14 rounded-full" />
            ) : (
              <span
                aria-hidden
                className={cx(
                  "inline-flex size-14 items-center justify-center rounded-full font-mono text-[18px] font-medium tabular transition-transform duration-200 group-hover:scale-105",
                  s.focus ? "bg-block-ink text-white" : "bg-white text-on-block",
                )}
              >
                {s.value}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------

/**
 * Publish dates per month, last twelve months, on the blue block. One series, so no legend: the
 * title names it. Each month is a rounded column with its empty part hatched, as in the
 * reference. This month is mint and labelled; the busiest month is labelled too. Hover or focus
 * a column for its exact count.
 */
export function MonthlyChart({ items, today, pending }: { items: RequestItem[]; today: string; pending: boolean }) {
  const months = lastTwelveMonths(today);
  const list = scheduled(items);
  const counts = months.map((m) => list.filter((r) => r.publishDate.startsWith(m)).length);
  const max = Math.max(0, ...counts);
  const top = Math.max(4, Math.ceil(max * 1.15));
  const peak = counts.indexOf(max);
  const current = months.length - 1;
  const total = counts.reduce((a, b) => a + b, 0);

  if (pending) return <Skeleton className="mt-6 h-[214px] w-full" />;
  if (total === 0) {
    return <p className="mt-6 flex h-[214px] items-center justify-center rounded-tile bg-white/10 px-4 text-center text-sm">Belum ada jadwal tayang dalam 12 bulan terakhir.</p>;
  }
  return (
    <div className="mt-6">
      <ol className="grid h-44 grid-cols-12 gap-1.5 sm:gap-2" aria-label="Jumlah jadwal tayang per bulan, 12 bulan terakhir">
        {months.map((m, i) => {
          const n = counts[i]!;
          const name = `${MONTHS_LONG[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
          const labelled = n > 0 && (i === current || i === peak);
          const height = (n / top) * 100;
          // Centred on the bar, a tooltip on the first or last months would run off the block.
          const align = i < 4 ? "left-0" : i > 7 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <li
              key={m}
              tabIndex={0}
              aria-label={`${name}: ${n} request`}
              className="group relative flex h-full justify-center rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span aria-hidden className="hatch relative block h-full w-full max-w-9 overflow-hidden rounded-[10px] text-white/20">
                <span
                  className={cx("absolute inset-x-0 bottom-0 origin-bottom rounded-[10px] animate-grow-y", i === current ? "bg-brand-mint" : "bg-white/55 group-hover:bg-white/75")}
                  style={{ height: `${height}%` }}
                />
              </span>
              {labelled && (
                <span
                  aria-hidden
                  className="absolute left-1/2 z-[1] mb-1.5 -translate-x-1/2 rounded-full bg-block-ink px-2 py-0.5 font-mono text-label whitespace-nowrap text-white transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0"
                  style={{ bottom: `${height}%` }}
                >
                  {n}
                </span>
              )}
              <span
                aria-hidden
                className={cx(
                  "pointer-events-none absolute z-10 mb-1.5 rounded-[10px] bg-block-ink px-2.5 py-1.5 text-label whitespace-nowrap text-white opacity-0 shadow-float transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100",
                  align,
                )}
                style={{ bottom: `${height}%` }}
              >
                {name}: {n} request
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 grid grid-cols-12 gap-1.5 text-center text-label sm:gap-2" aria-hidden>
        {months.map((m, i) => (
          <span key={m} className={cx("truncate rounded-full py-1", i === current && "bg-block-ink font-semibold text-white")}>
            {/* Three letters do not fit twelve columns on a phone; the tooltip names the month. */}
            <span className="sm:hidden">{MONTHS[Number(m.slice(5, 7)) - 1]!.charAt(0)}</span>
            <span className="hidden sm:inline">{MONTHS[Number(m.slice(5, 7)) - 1]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

/**
 * What the team makes: requests per format over the same twelve months, largest first. Ranked
 * bars on one baseline compare the formats more exactly than slices of a ring would.
 */
export function FormatBars({ items, today, pending }: { items: RequestItem[]; today: string; pending: boolean }) {
  const months = lastTwelveMonths(today);
  const from = `${months[0]}-01`;
  const list = scheduled(items).filter((r) => r.publishDate >= from);
  const byFormat = new Map<string, number>();
  for (const r of list) byFormat.set(r.format, (byFormat.get(r.format) ?? 0) + 1);
  const ranked = [...byFormat.entries()].sort((a, b) => b[1] - a[1]);
  const rows = ranked.slice(0, 5).map(([code, n]) => ({ label: formatLabel(code), n }));
  const rest = ranked.slice(5).reduce((a, [, n]) => a + n, 0);
  if (rest) rows.push({ label: "Lainnya", n: rest });
  const max = Math.max(1, ...rows.map((r) => r.n));

  if (pending) {
    return (
      <div className="mt-5 space-y-4">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-4/5" />
        <Skeleton className="h-8 w-3/5" />
      </div>
    );
  }
  if (rows.length === 0) return <p className="mt-5 text-sm text-(--block-muted)">Belum ada request dalam 12 bulan terakhir.</p>;
  return (
    <ul className="mt-5 space-y-3.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-meta">
            <span className="truncate font-semibold">{r.label}</span>
            <span className="font-mono font-medium tabular">{r.n}</span>
          </div>
          <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-(--block-chip)" aria-hidden>
            <span className="block h-full min-w-2 origin-left rounded-full bg-brand-x animate-grow-x" style={{ width: `${(r.n / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
