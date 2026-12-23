// Small pieces the Tracker Proker views share: status tags, names, the task card.

import { ExternalLink } from "lucide-react";
import {
  DCM_DIVISION_LABEL,
  PROKER_STATUS_INFO,
  UNMAPPED_LABEL,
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
    division: (t) => {
      const d = people.get(t.pic1Id)?.division;
      return d ? DCM_DIVISION_LABEL[d] : UNMAPPED_LABEL;
    },
  };
}

export function picNames(task: ProkerTask, look: Lookup): string {
  return picIds(task).map(look.name).join(", ");
}

export function EvidenceLink({ url, compact }: { url: string; compact?: boolean }) {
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
      <span className="truncate">{compact ? "Buka" : info.label}</span>
    </a>
  );
}

/** A task as a card, for phones and for the tracker calendar's day list. */
export function TaskCard({ task, look, today, onOpen, note }: { task: ProkerTask; look: Lookup; today: string; onOpen: () => void; note?: string }) {
  const late = isOverdue(task, today);
  return (
    <article className="relative flex flex-col gap-2 rounded-card bg-raised p-4 shadow-raised ring-1 ring-line">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <ProkerStatusTag status={task.status} />
        {late && <OverdueTag />}
        {task.archivedAt && <Pill tone="gray">Diarsipkan</Pill>}
        {note && <span className="font-mono text-label text-muted">{note}</span>}
      </div>
      <h3 className="min-w-0 text-body font-semibold [overflow-wrap:anywhere]">
        {/* The whole card opens the task; the link stays a separate target above it. */}
        <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-orbit">
          {task.title}
        </button>
      </h3>
      <p className="min-w-0 text-meta text-muted [overflow-wrap:anywhere]">
        <span className="font-semibold text-ink-soft">{look.category(task.categoryId)}</span>
        {", "}
        {picNames(task, look)}
      </p>
      <dl className="grid grid-cols-3 gap-2 font-mono text-label">
        <div className="min-w-0">
          <dt className="text-muted">Mulai</dt>
          <dd className="truncate">{task.startDate ? fmtDate(task.startDate) : "-"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted">Deadline</dt>
          <dd className={cx("truncate", late && "font-semibold text-coral")}>{task.deadline ? fmtDate(task.deadline) : "-"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted">Selesai</dt>
          <dd className="truncate">{task.completedDate ? fmtDate(task.completedDate) : "-"}</dd>
        </div>
      </dl>
      {task.notes && <p className="line-clamp-2 min-w-0 text-meta text-ink-soft [overflow-wrap:anywhere]">{task.notes}</p>}
      {task.evidenceUrl && (
        <div className="relative z-10 -my-2 min-w-0 text-meta">
          <EvidenceLink url={task.evidenceUrl} />
        </div>
      )}
    </article>
  );
}
