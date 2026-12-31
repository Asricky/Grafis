// Small pieces the Tracker Proker views share: status tags, names, the task card.

import { ExternalLink } from "lucide-react";
import {
  DCM_DIVISION_LABEL,
  PROKER_STATUS_INFO,
  UNMAPPED_LABEL,
  fromQueue,
  isOverdue,
  picIds,
  type ProkerCatalog,
  type ProkerPerson,
  type ProkerStatus,
  type ProkerTask,
} from "../../../shared/proker";
import { describeLink, isHttpsUrl } from "../../../shared/links";
import { fmtDate } from "../../lib/format";
import { cx, Pill } from "../../components/ui";

export function ProkerStatusTag({ status, className }: { status: ProkerStatus; className?: string }) {
  const info = PROKER_STATUS_INFO[status];
  return (
    <Pill tone={info.tone} className={className}>
      {info.label}
    </Pill>
  );
}

export function OverdueTag() {
  return <Pill tone="coral">Terlambat</Pill>;
}

/** Names, categories and divisions for the ids a task holds. */
export interface Lookup {
  person: (id: string) => ProkerPerson | undefined;
  name: (id: string) => string;
  category: (id: string) => string;
  /** The task's proker, or the request's division for a queue task no proker matches. */
  categoryOf: (task: ProkerTask) => string;
  /** PIC 1's DCM division, or "Belum dipetakan". */
  division: (task: ProkerTask) => string;
}

export function makeLookup(catalog: ProkerCatalog | undefined): Lookup {
  const people = new Map((catalog?.people ?? []).map((p) => [p.id, p]));
  const cats = new Map((catalog?.categories ?? []).map((c) => [c.id, c.label]));
  return {
    person: (id) => people.get(id),
    name: (id) => people.get(id)?.name ?? "Akun dihapus",
    category: (id) => cats.get(id) ?? "Tanpa proker",
    categoryOf: (t) => cats.get(t.categoryId) ?? t.categoryLabel ?? "Tanpa proker",
    division: (t) => {
      const d = people.get(t.pic1Id)?.division;
      return d ? DCM_DIVISION_LABEL[d] : UNMAPPED_LABEL;
    },
  };
}

export function picNames(task: ProkerTask, look: Lookup): string {
  return task.picLabel ?? picIds(task).map(look.name).join(", ");
}

/** Marks a task that mirrors a request from the queue. */
export function QueueTag() {
  return <Pill tone="cobalt">Antrean</Pill>;
}

/** A task's evidence as an icon button, for the table and the cards. Nothing without a safe link. */
export function EvidenceIcon({ task, className }: { task: ProkerTask; className?: string }) {
  if (!task.evidenceUrl || !isHttpsUrl(task.evidenceUrl)) return null;
  return (
    <a
      href={task.evidenceUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Buka bukti ${task.title}`}
      title="Buka bukti"
      className={cx("press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-orbit-deep hover:bg-surface-hover", className)}
    >
      <ExternalLink className="size-4" aria-hidden />
    </a>
  );
}

export function EvidenceLink({ url }: { url: string }) {
  if (!url) return <span className="text-muted">Belum ada</span>;
  // The API only stores https links, but a row typed into the sheet by hand skips it.
  if (!isHttpsUrl(url)) return <span className="text-muted">Link tidak valid</span>;
  const info = describeLink(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex min-h-11 min-w-0 items-center gap-1.5 font-semibold text-orbit-deep underline-offset-4 hover:underline"
    >
      <ExternalLink className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{info.label}</span>
    </a>
  );
}

/** A task as a compact card, for phones and for the tracker calendar's day list. */
export function TaskCard({ task, look, today, onOpen, note }: { task: ProkerTask; look: Lookup; today: string; onOpen: () => void; note?: string }) {
  const late = isOverdue(task, today);
  const pics = picNames(task, look);
  return (
    <article className="relative flex flex-col gap-1.5 rounded-card bg-raised px-4 py-3 shadow-raised ring-1 ring-line">
      <div className="flex min-w-0 items-start gap-2">
        <h3 className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">
          {/* The whole card opens the task; the link stays a separate target above it. */}
          <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-orbit">
            {task.title}
          </button>
        </h3>
        <ProkerStatusTag status={task.status} />
        <EvidenceIcon task={task} className="relative z-10 -my-3 -mr-3 -ml-1" />
      </div>
      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-label text-muted">
        {fromQueue(task) && <QueueTag />}
        {late && <OverdueTag />}
        {task.archivedAt && <Pill tone="gray">Diarsipkan</Pill>}
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {[look.categoryOf(task), pics].filter(Boolean).join(", ")}
        </span>
        <span className={cx("font-mono", late && "font-semibold text-coral")}>{task.deadline ? fmtDate(task.deadline) : "Tanpa deadline"}</span>
        {note && <span className="font-mono">{note}</span>}
      </p>
    </article>
  );
}
