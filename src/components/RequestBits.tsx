import { useState, type ComponentType } from "react";
import { Link } from "react-router";
import {
  Award,
  CalendarClock,
  ChevronRight,
  Clapperboard,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Film,
  Flag,
  FolderOpen,
  Globe,
  Image,
  Layers,
  LayoutGrid,
  Monitor,
  Newspaper,
  Palette,
  PenLine,
  Presentation,
  Radio,
  Shapes,
  Smartphone,
  SquarePlay,
  TriangleAlert,
} from "lucide-react";
import { FORMAT_BY_CODE, formatLabel } from "../../shared/constants";
import { describeLink, type LinkKind } from "../../shared/links";
import { photoUrl, type SlidePhoto } from "../../shared/photos";
import { todayWIB } from "../../shared/dates";
import { isEscalated, isOverdue, type Policy } from "../../shared/policy";
import type { RequestItem } from "../../shared/types";
import { due, fmtDayMonth, fmtRange, fmtWeekday } from "../lib/format";
import { MiniTrack } from "./Track";
import { Avatar, cx, Pill, Skeleton, StatusPill } from "./ui";
import { designersOf } from "../../shared/workflow";

type IconType = ComponentType<{ className?: string; strokeWidth?: number }>;

/** A slide photo in a square tile: its small copy, or the file name where there is none (HEIC). */
export function PhotoThumb({ photo }: { photo: SlidePhoto }) {
  return photo.preview ? (
    <img src={photoUrl(photo.id, { preview: true })} alt={photo.name} loading="lazy" decoding="async" className="size-full object-cover" />
  ) : (
    <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center">
      <Image className="size-5 text-muted" aria-hidden />
      <span className="line-clamp-2 text-label break-all text-muted">{photo.name}</span>
    </span>
  );
}

const FORMAT_ICON: Record<string, IconType> = {
  ig_feed: LayoutGrid,
  ig_single: Image,
  ig_story: Smartphone,
  ig_reels: Clapperboard,
  tiktok: SquarePlay,
  live_report: Radio,
  poster: Newspaper,
  banner: Flag,
  certificate: Award,
  vbg: Monitor,
  live_template: Layers,
  vertical_video: Film,
  logo: Shapes,
  other: Palette,
};

export function FormatIcon({ format, className }: { format: string; className?: string }) {
  const Icon = FORMAT_ICON[format] ?? Palette;
  return <Icon className={className ?? "size-5"} strokeWidth={1.9} />;
}

export function FormatTile({ format, size = 44, className }: { format: string; size?: number; className?: string }) {
  const content = FORMAT_BY_CODE[format]?.kind !== "non_content";
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center rounded-[16px] text-on-block", content ? "bg-block-mint" : "bg-block-sky", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <FormatIcon format={format} className={size >= 60 ? "size-7" : size >= 44 ? "size-5" : "size-4"} />
    </span>
  );
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/**
 * A publish date set like a wall calendar: the day large in the title face, the month and weekday
 * beside it, on mint for content and sky for everything else. Home's schedule cards, the request
 * list and the detail page all show a date this way.
 */
export function DatePoster({ date, format, size = "md", className }: { date: string; format: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const content = FORMAT_BY_CODE[format]?.kind !== "non_content";
  const day = Number(date.slice(8, 10));
  const month = MONTH_SHORT[Number(date.slice(5, 7)) - 1] ?? "";
  const tint = content ? "bg-block-mint" : "bg-block-sky";
  if (size === "sm") {
    return (
      <span aria-hidden className={cx("flex size-16 shrink-0 flex-col items-center justify-center rounded-[18px] text-on-block", tint, className)}>
        <span className="font-display text-[30px] leading-7 font-semibold tabular">{day}</span>
        <span className="font-display text-[13px] leading-4 font-semibold uppercase">{month}</span>
      </span>
    );
  }
  const large = size === "lg";
  const box = cx("relative flex shrink-0 overflow-hidden text-on-block", tint, large ? "h-40 rounded-[24px] p-5" : "h-28 rounded-[22px] p-3.5", className);
  const mark = <FormatIcon format={format} className={cx("absolute opacity-25", large ? "-right-3 -bottom-4 size-32" : "-right-2 -bottom-3 size-20")} />;
  if (!date) {
    return (
      <span aria-hidden className={box}>
        <span className={cx("max-w-[10ch] self-end font-display font-semibold uppercase", large ? "text-[34px] leading-8" : "text-[22px] leading-6")}>Belum dijadwalkan</span>
        {mark}
      </span>
    );
  }
  return (
    <span aria-hidden className={box}>
      <span className={cx("font-display font-semibold tabular", large ? "text-[96px] leading-[76px]" : "text-[64px] leading-[52px]")}>{day}</span>
      <span className={cx("ml-2 flex flex-col", large ? "pt-2" : "pt-1")}>
        <span className={cx("font-display font-semibold uppercase", large ? "text-[28px] leading-7" : "text-[20px] leading-5")}>{month}</span>
        <span className="mt-1 font-mono text-label">
          {fmtWeekday(date)}
          {date.slice(0, 4) !== todayWIB().slice(0, 4) ? ` ${date.slice(0, 4)}` : ""}
        </span>
      </span>
      {mark}
    </span>
  );
}

/** Small flags for the admin queue. */
export function RequestFlags({ req, today, policy }: { req: RequestItem; today: string; policy: Policy }) {
  const escalated = isEscalated(req, today, policy);
  const overdue = isOverdue(req, today);
  if (!escalated && !overdue) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {escalated && (
        <Pill tone="coral">
          <TriangleAlert className="size-3.5" aria-hidden />
          Lewat H+{policy.escalationDays}
        </Pill>
      )}
      {overdue && (
        <Pill tone="amber">
          <CalendarClock className="size-3.5" aria-hidden />
          Lewat jadwal
        </Pill>
      )}
    </span>
  );
}

function isFinal(req: RequestItem) {
  return req.status === "done" || req.status === "rejected" || req.status === "cancelled";
}

/** When a request goes out, in words (with the year when it is not this one), and how far off it is. */
function whenLine(req: RequestItem, today: string): string {
  if (!req.publishDate) return "Belum dijadwalkan";
  const parts = [fmtRange(req.publishDate, req.publishEnd)];
  if (!isFinal(req)) parts.push(due(req.publishDate, today));
  return parts.join(", ");
}

/**
 * A request in a list, in Home's card language: the publish date as a small poster (the format
 * tile when there is no date yet), the title in sentence case, then where it stands.
 */
export function RequestCard({ req, today, policy, showRequester }: { req: RequestItem; today: string; policy?: Policy; showRequester?: boolean }) {
  return (
    <Link to={`/requests/${req.id}`} viewTransition className="press-card block rounded-card bg-raised p-3.5 shadow-raised ring-1 ring-line">
      <div className="flex items-center gap-3.5">
        {req.publishDate ? <DatePoster date={req.publishDate} format={req.format} size="sm" /> : <FormatTile format={req.format} size={64} className="rounded-[18px]" />}
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-body leading-[21px] font-semibold [overflow-wrap:anywhere]">{req.title}</h3>
          <p className="mt-0.5 truncate text-meta text-muted">
            {formatLabel(req.format)}, {req.department}
            {showRequester && req.requesterName ? `, ${req.requesterName}` : ""}
          </p>
          <div className="mt-2 flex min-w-0 items-center gap-2">
            <StatusPill status={req.status} />
            <span className="min-w-0 truncate font-mono text-label text-ink-soft">{whenLine(req, today)}</span>
          </div>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </div>
      <MiniTrack req={req} className="mt-3.5 px-1" />
      {policy && (
        <div className="mt-3 empty:hidden">
          <RequestFlags req={req} today={today} policy={policy} />
        </div>
      )}
    </Link>
  );
}

/** Holds a RequestCard's shape while the list loads, so nothing jumps when it arrives. */
export function RequestCardSkeleton() {
  return (
    <div className="rounded-card bg-raised p-3.5 ring-1 ring-line" aria-hidden>
      <div className="flex items-center gap-3.5">
        <Skeleton className="size-16 rounded-[18px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-5 w-2/5 rounded-tag" />
        </div>
      </div>
      <Skeleton className="mt-4 h-1 w-full" />
    </div>
  );
}

/** Dense row for the admin queue on wide screens. */
export function RequestRow({ req, today, policy }: { req: RequestItem; today: string; policy: Policy }) {
  const team = [req.picName, ...designersOf(req).map((d) => d.name), req.socialName].filter(Boolean);
  return (
    <Link
      to={`/requests/${req.id}`}
      viewTransition
      className="grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_212px] items-center gap-4 rounded-tile px-4 py-3 transition-colors duration-200 hover:bg-surface-hover"
    >
      <span className="flex min-w-0 items-center gap-3">
        <FormatTile format={req.format} size={40} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{req.title}</span>
          <span className="block truncate text-label text-muted">
            {req.code}, {formatLabel(req.format)}
          </span>
        </span>
      </span>
      <span className="min-w-0 truncate text-sm text-ink-soft">{req.department}</span>
      <span className="text-sm tabular">
        <span className="font-semibold">{req.publishDate ? fmtDayMonth(req.publishDate) : "Belum ada"}</span>
        {req.publishDate && !isFinal(req) && <span className="ml-2 text-label font-semibold text-orbit-deep">{due(req.publishDate, today)}</span>}
      </span>
      <span className="flex min-w-0 items-center">
        {team.length ? (
          team.map((n, i) => <Avatar key={`${n}-${i}`} name={n} size={28} className={i ? "-ml-2" : ""} />)
        ) : (
          <span className="text-label text-muted">Belum ada tim</span>
        )}
      </span>
      <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
        <RequestFlags req={req} today={today} policy={policy} />
        <StatusPill status={req.status} />
      </span>
    </Link>
  );
}

const LINK_ICON: Record<LinkKind, IconType> = {
  gdoc: FileText,
  gsheet: FileSpreadsheet,
  gslides: Presentation,
  gform: FileText,
  gdrive_file: Image,
  gdrive_folder: FolderOpen,
  canva: Palette,
  figma: PenLine,
  instagram: Image,
  tiktok: SquarePlay,
  youtube: SquarePlay,
  sharepoint: FolderOpen,
  web: Globe,
};

/** A pasted link with its type, and an in-app preview when Google allows embedding. */
export function LinkCard({ url, title, previewable = true, className }: { url: string; title?: string; previewable?: boolean; className?: string }) {
  const info = describeLink(url);
  const [open, setOpen] = useState(false);
  const Icon = LINK_ICON[info.kind];
  return (
    <div className={cx("rounded-tile bg-mist ring-1 ring-line", className)}>
      <div className="flex items-center gap-3 p-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-orbit-deep ring-1 ring-line" aria-hidden>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title || info.label}</p>
          <p className="truncate text-label text-muted">{info.host || url}</p>
        </div>
        {previewable && info.embedUrl && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? "Tutup pratinjau" : "Pratinjau"}
            className="press relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-meta font-semibold text-orbit-deep after:absolute after:-inset-1 after:content-[''] hover:bg-surface"
          >
            {open ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
            <span className="max-sm:hidden">{open ? "Tutup" : "Pratinjau"}</span>
          </button>
        )}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="press relative inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-meta font-semibold text-ink ring-1 ring-line after:absolute after:-inset-1 after:content-[''] hover:bg-surface-hover"
        >
          Buka
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      {open && info.embedUrl && (
        <div className="px-3 pb-3 animate-fade-in">
          <iframe
            src={info.embedUrl}
            title={`Pratinjau ${info.label}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            className="aspect-[4/3] w-full rounded-[12px] bg-surface ring-1 ring-line"
          />
          <p className="mt-2 text-label text-muted">Pratinjau kosong? Bagikan file ke &quot;Siapa saja yang memiliki link&quot;, atau buka di tab baru.</p>
        </div>
      )}
    </div>
  );
}
