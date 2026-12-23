// Kalender > Tracker Proker: DCM admins' task list per proker, with a summary, a month view of
// deadlines, the workbook's Ringkasan and a Drive directory. Opened from CalendarPage for admins
// only, and fetched only while open. Filters live in the URL, prefixed "t" so they never clash with
// the publication calendar's own (m, d, dept).

import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Archive, CalendarDays, ListChecks, Plus, Search, Settings2, Upload, X } from "lucide-react";
import { isDate, monthStart, todayWIB } from "../../../shared/dates";
import {
  DCM_DIVISIONS,
  DCM_DIVISION_LABEL,
  PROKER_STATUSES,
  PROKER_STATUS_INFO,
  UNMAPPED,
  UNMAPPED_LABEL,
  isOverdue,
  picIds,
  type ProkerSummaryRow,
  type ProkerTask,
} from "../../../shared/proker";
import { fmtDate, fmtStamp } from "../../lib/format";
import { useProkerCatalog, useProkerDrive, useProkerSummary, useProkerTasks } from "../../lib/proker";
import { Button, Card, cx, EmptyState, inputClass, Segmented, Select, Skeleton } from "../../components/ui";
import { DrivePanel } from "./DrivePanel";
import { EvidenceLink, OverdueTag, ProkerStatusTag, TaskCard, makeLookup, picNames, type Lookup } from "./bits";
import { ImportSheet } from "./ImportSheet";
import { ManageSheet } from "./ManageSheet";
import { ProkerCalendar } from "./ProkerCalendar";
import { TaskSheet } from "./TaskSheet";

type Mode = "list" | "cal";
type SortKey = "deadline" | "recent";

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** Five counts and the overdue figure as tiles, the completion share as one meter. */
function Totals() {
  const q = useProkerSummary(true);
  if (q.isPending) return <Skeleton className="h-[148px] w-full rounded-card" />;
  if (q.isError)
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-muted">Ringkasan belum bisa dimuat.</p>
        <Button variant="secondary" size="sm" onClick={() => q.refetch()} loading={q.isFetching}>
          Coba lagi
        </Button>
      </Card>
    );
  const t = q.data.totals;
  const tiles: Array<[string, number, string?]> = [
    ["Total task", t.total],
    ["To Do", t.todo],
    ["In Progress", t.in_progress],
    ["Revisi", t.revisi],
    ["Done", t.done],
    ["Terlambat", t.overdue, t.overdue ? "text-coral" : undefined],
  ];
  return (
    <Card className="space-y-3 p-3 sm:p-4">
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {tiles.map(([label, n, tone]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1 rounded-tile bg-surface px-3 py-2.5 ring-1 ring-line">
            <dt className="truncate text-label font-medium text-muted">{label}</dt>
            <dd className={cx("font-mono text-[17px] leading-6 font-medium tabular", tone ?? "text-ink")}>{n}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-3 px-1">
        <span className="shrink-0 text-meta font-semibold">Progres</span>
        <span className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-soft" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.progress * 100)} aria-label="Task selesai">
          <span className="absolute inset-0 origin-left rounded-full bg-brand-x transition-transform duration-500 ease-[var(--ease-out-soft)]" style={{ transform: `scaleX(${t.progress})` }} />
        </span>
        <span className="shrink-0 font-mono text-meta tabular">{pct(t.progress)}</span>
      </div>
    </Card>
  );
}

function SummaryRows({ title, rows }: { title: string; rows: ProkerSummaryRow[] }) {
  // Ranked by size, the largest first; the workbook order breaks ties.
  const ranked = rows.map((r, i) => ({ r, i })).sort((a, b) => b.r.total - a.r.total || a.i - b.i);
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="title-block mb-3">{title}</h3>
      <ul className="space-y-3">
        {ranked.map(({ r }) => (
          <li key={r.key}>
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.label}</span>
              <span className="shrink-0 font-mono text-label text-muted tabular">
                {r.done}/{r.total} selesai, {pct(r.progress)}
              </span>
            </div>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-gray-soft" aria-hidden>
              <span className="block h-full origin-left rounded-full bg-brand-x transition-transform duration-500" style={{ transform: `scaleX(${r.progress})` }} />
            </span>
            <p className="mt-1 font-mono text-label text-muted">
              To Do {r.todo}, In Progress {r.in_progress}, Revisi {r.revisi}, Done {r.done}
              {r.overdue ? <span className="text-coral">, terlambat {r.overdue}</span> : null}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Ringkasan() {
  const q = useProkerSummary(true);
  if (!q.data) return null;
  return (
    <section aria-labelledby="proker-ringkasan" className="space-y-3">
      <h2 id="proker-ringkasan" className="title-block">
        Ringkasan
      </h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SummaryRows title="Per proker" rows={q.data.byProgram} />
        <SummaryRows title="Per divisi (PIC 1)" rows={q.data.byDivision} />
      </div>
    </section>
  );
}

function TaskTable({ tasks, look, today, onOpen }: { tasks: ProkerTask[]; look: Lookup; today: string; onOpen: (t: ProkerTask) => void }) {
  const th = "px-3 py-2.5 text-left text-label font-semibold text-muted";
  const td = "px-3 py-3 align-top text-meta [overflow-wrap:anywhere]";
  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full table-fixed">
        <colgroup>
          <col className="w-[21%]" />
          <col className="w-[9%]" />
          <col className="w-[14%]" />
          <col className="w-[8%]" />
          <col className="w-[8%]" />
          <col className="w-[8%]" />
          <col className="w-[12%]" />
          <col className="w-[8%]" />
          <col className="w-[12%]" />
        </colgroup>
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Task</th>
            <th className={th}>Proker</th>
            <th className={th}>PIC</th>
            <th className={th}>Mulai</th>
            <th className={th}>Deadline</th>
            <th className={th}>Selesai</th>
            <th className={th}>Status</th>
            <th className={th}>Bukti</th>
            <th className={th}>Divisi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {tasks.map((t) => {
            const late = isOverdue(t, today);
            return (
              <tr key={t.id} className="transition-colors hover:bg-surface-hover">
                <td className={td}>
                  <button type="button" onClick={() => onOpen(t)} className="-my-2.5 min-h-11 py-2.5 text-left text-sm font-semibold text-ink hover:text-orbit-deep">
                    {t.title}
                  </button>
                  {t.notes && <p className="line-clamp-2 text-label text-muted">{t.notes}</p>}
                </td>
                <td className={td}>{look.category(t.categoryId)}</td>
                <td className={td}>
                  {picIds(t).map((id, i) => (
                    <span key={id} className={cx("block", i > 0 && "text-muted")}>
                      {look.name(id)}
                    </span>
                  ))}
                </td>
                <td className={cx(td, "font-mono text-label")}>{t.startDate ? fmtDate(t.startDate) : "-"}</td>
                <td className={cx(td, "font-mono text-label", late && "font-semibold text-coral")}>{t.deadline ? fmtDate(t.deadline) : "-"}</td>
                <td className={cx(td, "font-mono text-label")}>{t.completedDate ? fmtDate(t.completedDate) : "-"}</td>
                <td className={td}>
                  <span className="flex flex-col items-start gap-1">
                    <ProkerStatusTag status={t.status} />
                    {late && <OverdueTag />}
                  </span>
                </td>
                <td className={td}>{t.evidenceUrl ? <EvidenceLink url={t.evidenceUrl} compact /> : <span className="text-muted">-</span>}</td>
                <td className={td}>{look.division(t)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

export default function ProkerTracker() {
  const [params, setParams] = useSearchParams();
  const catalog = useProkerCatalog(true);
  const archived = params.get("tarch") === "1";
  const liveQ = useProkerTasks(true, false);
  // Archived tasks too: the Arsip view shows them, and the import checks against them so it never
  // brings an archived task back a second time.
  const archivedQ = useProkerTasks(true, true);
  const tasksQ = archived ? archivedQ : liveQ;
  const [sheet, setSheet] = useState<{ kind: "task"; task: ProkerTask | null } | { kind: "manage" } | { kind: "import" } | null>(null);
  const driveQ = useProkerDrive(sheet?.kind === "import");

  const today = tasksQ.data?.today ?? todayWIB();
  const look = useMemo(() => makeLookup(catalog.data), [catalog.data]);

  const get = (k: string) => params.get(k) ?? "";
  const mode: Mode = get("tv") === "cal" ? "cal" : "list";
  const q = get("q");
  const program = get("tp");
  const status = get("ts");
  const division = get("tdv");
  const pic = get("tpic");
  const sort: SortKey = get("tsort") === "recent" ? "recent" : "deadline";
  const month = isDate(`${get("tm")}-01`) ? `${get("tm")}-01` : monthStart(today);
  const dayParam = get("td");
  const day = isDate(dayParam) && dayParam.slice(0, 7) === month.slice(0, 7) ? dayParam : today.slice(0, 7) === month.slice(0, 7) ? today : month;

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const tasks = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const divisionKey = (t: ProkerTask) => look.person(t.pic1Id)?.division || UNMAPPED;
    const list = (tasksQ.data?.items ?? []).filter(
      (t) =>
        (!needle || [t.title, t.notes, look.category(t.categoryId), picNames(t, look)].join(" ").toLowerCase().includes(needle)) &&
        (!program || t.categoryId === program) &&
        (!status || (status === "overdue" ? isOverdue(t, today) : t.status === status)) &&
        (!division || divisionKey(t) === division) &&
        (!pic || picIds(t).includes(pic)),
    );
    return list.sort((a, b) =>
      sort === "recent" ? b.updatedAt.localeCompare(a.updatedAt) : (a.deadline || "9999").localeCompare(b.deadline || "9999") || a.title.localeCompare(b.title, "id"),
    );
  }, [tasksQ.data, q, program, status, division, pic, sort, today, look]);

  const filtering = !!(q || program || status || division || pic);
  const open = (task: ProkerTask | null) => setSheet({ kind: "task", task });
  const loading = tasksQ.isPending || catalog.isPending;
  const failed = tasksQ.isError || catalog.isError;

  return (
    <div className="space-y-5">
      {!archived && <Totals />}

      <div className="flex flex-wrap items-center gap-2">
        <Button icon={<Plus className="size-4" />} onClick={() => open(null)} disabled={!catalog.data}>
          Tambah task
        </Button>
        <Button variant="chip" size="sm" icon={<Settings2 className="size-4" />} onClick={() => setSheet({ kind: "manage" })} disabled={!catalog.data}>
          Kelola
        </Button>
        <Button variant="chip" size="sm" icon={<Upload className="size-4" />} onClick={() => setSheet({ kind: "import" })} disabled={!catalog.data || !liveQ.data || !archivedQ.data}>
          Impor workbook
        </Button>
        <Button variant={archived ? "primary" : "chip"} size="sm" icon={<Archive className="size-4" />} aria-pressed={archived} onClick={() => update({ tarch: archived ? "" : "1" })}>
          Arsip
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          label="Tampilan tracker"
          size="sm"
          value={mode}
          onChange={(v) => update({ tv: v === "cal" ? "cal" : "" })}
          className="w-full sm:w-64"
          options={[
            { value: "list", label: "Daftar", icon: <ListChecks className="size-4" aria-hidden /> },
            { value: "cal", label: "Kalender", icon: <CalendarDays className="size-4" aria-hidden /> },
          ]}
        />
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cari task</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={q} onChange={(e) => update({ q: e.target.value })} placeholder="Cari task, PIC, atau keterangan" className={inputClass(false, "h-11 pl-10")} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Select label="Filter proker" value={program} onChange={(v) => update({ tp: v })} options={[{ value: "", label: "Semua proker" }, ...(catalog.data?.categories ?? []).map((c) => ({ value: c.id, label: c.label }))]} />
        <Select
          label="Filter status"
          value={status}
          onChange={(v) => update({ ts: v })}
          options={[{ value: "", label: "Semua status" }, ...PROKER_STATUSES.map((s) => ({ value: s, label: PROKER_STATUS_INFO[s].label })), { value: "overdue", label: "Terlambat" }]}
        />
        <Select
          label="Filter divisi DCM"
          value={division}
          onChange={(v) => update({ tdv: v })}
          options={[{ value: "", label: "Semua divisi" }, ...DCM_DIVISIONS.map((d) => ({ value: d, label: DCM_DIVISION_LABEL[d] })), { value: UNMAPPED, label: UNMAPPED_LABEL }]}
        />
        <Select label="Filter PIC" value={pic} onChange={(v) => update({ tpic: v })} options={[{ value: "", label: "Semua PIC" }, ...(catalog.data?.people ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
        <Select
          label="Urutan"
          value={sort}
          onChange={(v) => update({ tsort: v === "recent" ? "recent" : "" })}
          className="col-span-2 md:col-span-1"
          options={[
            { value: "deadline", label: "Deadline terdekat" },
            { value: "recent", label: "Terakhir diubah" },
          ]}
        />
      </div>

      {filtering && (
        <div className="flex items-center gap-2 text-meta text-muted">
          <span>{tasks.length} task cocok</span>
          <Button variant="ghost" size="sm" icon={<X className="size-4" />} onClick={() => update({ q: "", tp: "", ts: "", tdv: "", tpic: "" })}>
            Hapus filter
          </Button>
        </div>
      )}

      <div aria-live="polite">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy aria-label="Memuat task">
            <Skeleton className="h-40 w-full rounded-card" />
            <Skeleton className="h-40 w-full rounded-card" />
          </div>
        ) : failed ? (
          <Card>
            <EmptyState
              icon={<ListChecks className="size-6" />}
              title="Task belum bisa dimuat"
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    void tasksQ.refetch();
                    void catalog.refetch();
                  }}
                  loading={tasksQ.isFetching || catalog.isFetching}
                >
                  Coba lagi
                </Button>
              }
            >
              Periksa koneksi kamu, lalu coba lagi.
            </EmptyState>
          </Card>
        ) : mode === "cal" ? (
          <ProkerCalendar
            tasks={tasks}
            look={look}
            today={today}
            month={month}
            selected={day}
            onMonth={(m) => update({ tm: m.slice(0, 7) === today.slice(0, 7) ? "" : m.slice(0, 7), td: "" })}
            onDay={(d) => update({ tm: d.slice(0, 7) === today.slice(0, 7) ? "" : d.slice(0, 7), td: d === today ? "" : d })}
            onOpen={open}
          />
        ) : tasks.length === 0 ? (
          <Card>
            {filtering ? (
              <EmptyState icon={<Search className="size-6" />} title="Tidak ada yang cocok">
                Ubah kata kunci atau hapus filter.
              </EmptyState>
            ) : archived ? (
              <EmptyState icon={<Archive className="size-6" />} title="Arsip kosong">
                Task yang diarsipkan muncul di sini dan bisa dipulihkan.
              </EmptyState>
            ) : (
              <EmptyState
                icon={<ListChecks className="size-6" />}
                title="Belum ada task"
                action={
                  <Button icon={<Plus className="size-4" />} onClick={() => open(null)}>
                    Tambah task
                  </Button>
                }
              >
                Catat task proker DCM, PIC-nya, dan deadline-nya di sini.
              </EmptyState>
            )}
          </Card>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
              {tasks.map((t) => (
                <li key={t.id} className="min-w-0">
                  <TaskCard task={t} look={look} today={today} onOpen={() => open(t)} note={sort === "recent" && t.updatedAt ? fmtStamp(t.updatedAt) : undefined} />
                </li>
              ))}
            </ul>
            <div className="max-xl:hidden">
              <TaskTable tasks={tasks} look={look} today={today} onOpen={open} />
            </div>
          </>
        )}
      </div>

      {!archived && <Ringkasan />}
      <DrivePanel />

      {catalog.data && (
        <>
          <TaskSheet open={sheet?.kind === "task"} onClose={() => setSheet(null)} task={sheet?.kind === "task" ? sheet.task : null} catalog={catalog.data} today={today} />
          <ManageSheet open={sheet?.kind === "manage"} onClose={() => setSheet(null)} catalog={catalog.data} />
          <ImportSheet
            open={sheet?.kind === "import"}
            onClose={() => setSheet(null)}
            catalog={catalog.data}
            tasks={[...(liveQ.data?.items ?? []), ...(archivedQ.data?.items ?? [])]}
            drive={driveQ.data ?? []}
          />
        </>
      )}
    </div>
  );
}
