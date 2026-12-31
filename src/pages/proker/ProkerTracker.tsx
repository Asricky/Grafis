// Kalender > Tracker Proker: DCM's task list per proker. The queue's requests show up here by
// themselves (read-only, they open the request); admins still add their own tasks by hand.
// Kept compact: one progress strip, status chips with counts, the rest of the filters folded away.
// Opened from CalendarPage for admins only, and fetched only while open. Filters live in the URL,
// prefixed "t" so they never clash with the publication calendar's own (m, d, dept).

import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Archive, ExternalLink, Ellipsis, ListChecks, Plus, Search, Settings2, SlidersHorizontal, Upload, X } from "lucide-react";
import { isDate, monthStart, todayWIB } from "../../../shared/dates";
import {
  DCM_DIVISIONS,
  DCM_DIVISION_LABEL,
  PROKER_STATUSES,
  PROKER_STATUS_INFO,
  UNMAPPED,
  UNMAPPED_LABEL,
  fromQueue,
  isOverdue,
  picIds,
  type ProkerSummaryRow,
  type ProkerTask,
} from "../../../shared/proker";
import { isHttpsUrl } from "../../../shared/links";
import { fmtDate, fmtStamp } from "../../lib/format";
import { useProkerCatalog, useProkerDrive, useProkerSummary, useProkerTasks } from "../../lib/proker";
import { Sheet } from "../../components/Sheet";
import { Button, Card, Chips, cx, EmptyState, IconButton, inputClass, Segmented, Select, Skeleton } from "../../components/ui";
import { DrivePanel } from "./DrivePanel";
import { OverdueTag, ProkerStatusTag, QueueTag, TaskCard, makeLookup, picNames, type Lookup } from "./bits";
import { ImportSheet } from "./ImportSheet";
import { ManageSheet } from "./ManageSheet";
import { ProkerCalendar } from "./ProkerCalendar";
import { TaskSheet } from "./TaskSheet";

type Mode = "list" | "cal";
type SortKey = "deadline" | "recent";
type Source = "" | "queue" | "manual";

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** Progress in one line: the meter, how many are done, and how many are late. */
function ProgressStrip({ tasks, today }: { tasks: ProkerTask[]; today: string }) {
  const done = tasks.filter((t) => t.status === "done").length;
  const late = tasks.filter((t) => isOverdue(t, today)).length;
  const progress = tasks.length ? done / tasks.length : 0;
  return (
    <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="relative h-2.5 min-w-32 flex-1 overflow-hidden rounded-full bg-gray-soft" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Task selesai">
        <span className="absolute inset-0 origin-left rounded-full bg-brand-x transition-transform duration-500 ease-[var(--ease-out-soft)]" style={{ transform: `scaleX(${progress})` }} />
      </span>
      <span className="font-mono text-meta tabular">
        {done}/{tasks.length} selesai, {pct(progress)}
      </span>
      {late > 0 && <span className="font-mono text-meta font-semibold text-coral tabular">{late} terlambat</span>}
    </Card>
  );
}

function SummaryRows({ title, rows }: { title: string; rows: ProkerSummaryRow[] }) {
  // Ranked by size, the largest first; the workbook order breaks ties. Empty rows say nothing.
  const ranked = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.total > 0)
    .sort((a, b) => b.r.total - a.r.total || a.i - b.i);
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-meta font-semibold text-muted">{title}</h3>
      {ranked.length === 0 ? (
        <p className="text-meta text-muted">Belum ada task.</p>
      ) : (
        <ul className="space-y-2">
          {ranked.map(({ r }) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3">
              <span className="truncate text-meta font-semibold">{r.label}</span>
              <span className="block h-2 overflow-hidden rounded-full bg-gray-soft" aria-hidden>
                <span className="block h-full origin-left rounded-full bg-brand-x transition-transform duration-500" style={{ transform: `scaleX(${r.progress})` }} />
              </span>
              <span className="font-mono text-label text-muted tabular">
                {r.done}/{r.total}
                {r.overdue ? <span className="text-coral">, {r.overdue} telat</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Ringkasan() {
  const q = useProkerSummary(true);
  if (!q.data) return null;
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="title-block mb-3">Ringkasan</h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SummaryRows title="Per proker" rows={q.data.byProgram} />
        <SummaryRows title="Per divisi DCM (PIC 1)" rows={q.data.byDivision} />
      </div>
    </Card>
  );
}

function TaskTable({ tasks, look, today, onOpen }: { tasks: ProkerTask[]; look: Lookup; today: string; onOpen: (t: ProkerTask) => void }) {
  const th = "px-3 py-2.5 text-left text-label font-semibold text-muted";
  const td = "px-3 py-2.5 align-middle text-meta [overflow-wrap:anywhere]";
  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full table-fixed">
        <colgroup>
          <col className="w-[46%]" />
          <col className="w-[24%]" />
          <col className="w-[13%]" />
          <col className="w-[17%]" />
        </colgroup>
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Task</th>
            <th className={th}>PIC</th>
            <th className={th}>Deadline</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {tasks.map((t) => {
            const late = isOverdue(t, today);
            return (
              <tr key={t.id} className="transition-colors hover:bg-surface-hover">
                <td className={td}>
                  <span className="flex min-w-0 items-center gap-2">
                    <button type="button" onClick={() => onOpen(t)} className="-my-2.5 min-h-11 min-w-0 truncate py-2.5 text-left text-sm font-semibold text-ink hover:text-orbit-deep">
                      {t.title}
                    </button>
                    {t.evidenceUrl && isHttpsUrl(t.evidenceUrl) && (
                      <a href={t.evidenceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Buka bukti ${t.title}`} title="Buka bukti" className="press inline-flex size-8 shrink-0 items-center justify-center rounded-full text-orbit-deep hover:bg-surface-hover">
                        <ExternalLink className="size-4" aria-hidden />
                      </a>
                    )}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 text-label text-muted">
                    {fromQueue(t) && <QueueTag />}
                    <span className="truncate">{[look.categoryOf(t), t.requestCode].filter(Boolean).join(", ")}</span>
                  </span>
                </td>
                <td className={cx(td, "text-ink-soft")}>{picNames(t, look) || <span className="text-muted">-</span>}</td>
                <td className={cx(td, "font-mono text-label", late && "font-semibold text-coral")}>{t.deadline ? fmtDate(t.deadline) : "-"}</td>
                <td className={td}>
                  <span className="flex flex-wrap items-center gap-1">
                    <ProkerStatusTag status={t.status} />
                    {late && <OverdueTag />}
                  </span>
                </td>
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
  const navigate = useNavigate();
  const catalog = useProkerCatalog(true);
  const archived = params.get("tarch") === "1";
  const liveQ = useProkerTasks(true, false);
  // Archived tasks too: the Arsip view shows them, and the import checks against them so it never
  // brings an archived task back a second time.
  const archivedQ = useProkerTasks(true, true);
  const tasksQ = archived ? archivedQ : liveQ;
  const [sheet, setSheet] = useState<{ kind: "task"; task: ProkerTask | null } | { kind: "manage" } | { kind: "import" } | { kind: "more" } | null>(null);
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
  const source = (["queue", "manual"].includes(get("tsrc")) ? get("tsrc") : "") as Source;
  const sort: SortKey = get("tsort") === "recent" ? "recent" : "deadline";
  const month = isDate(`${get("tm")}-01`) ? `${get("tm")}-01` : monthStart(today);
  const dayParam = get("td");
  const day = isDate(dayParam) && dayParam.slice(0, 7) === month.slice(0, 7) ? dayParam : today.slice(0, 7) === month.slice(0, 7) ? today : month;
  const advanced = [program, division, pic, source].filter(Boolean).length + (sort === "recent" ? 1 : 0);
  const [showFilters, setShowFilters] = useState(advanced > 0);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // Every filter but the status, so the status chips can count what each would show.
  const base = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const divisionKey = (t: ProkerTask) => look.person(t.pic1Id)?.division || UNMAPPED;
    return (tasksQ.data?.items ?? []).filter(
      (t) =>
        (!needle || [t.title, t.notes, t.requestCode ?? "", look.categoryOf(t), picNames(t, look)].join(" ").toLowerCase().includes(needle)) &&
        (!program || t.categoryId === program) &&
        (!division || divisionKey(t) === division) &&
        (!pic || picIds(t).includes(pic)) &&
        (!source || (source === "queue") === fromQueue(t)),
    );
  }, [tasksQ.data, q, program, division, pic, source, look]);

  const tasks = useMemo(() => {
    const list = base.filter((t) => !status || (status === "overdue" ? isOverdue(t, today) : t.status === status));
    return list.sort((a, b) =>
      sort === "recent" ? b.updatedAt.localeCompare(a.updatedAt) : (a.deadline || "9999").localeCompare(b.deadline || "9999") || a.title.localeCompare(b.title, "id"),
    );
  }, [base, status, sort, today]);

  const statusChips = [
    { value: "all", label: "Semua", count: base.length },
    ...PROKER_STATUSES.map((s) => ({ value: s, label: PROKER_STATUS_INFO[s].label, count: base.filter((t) => t.status === s).length })),
    { value: "overdue", label: "Terlambat", count: base.filter((t) => isOverdue(t, today)).length },
  ];

  const filtering = !!(q || program || status || division || pic || source);
  // A task from the queue is changed on its request's page; the rest open the editor.
  const open = (task: ProkerTask | null) => {
    if (task?.requestId) void navigate(`/requests/${task.requestId}`, { viewTransition: true });
    else setSheet({ kind: "task", task });
  };
  const loading = tasksQ.isPending || catalog.isPending;
  const failed = tasksQ.isError || catalog.isError;

  return (
    <div className="space-y-4">
      {!archived && liveQ.data && <ProgressStrip tasks={liveQ.data.items} today={today} />}
      {!archived && liveQ.isPending && <Skeleton className="h-[50px] w-full rounded-card" />}

      <div className="flex items-center gap-2">
        <Button size="sm" className="shrink-0" icon={<Plus className="size-4" />} onClick={() => open(null)} disabled={!catalog.data} aria-label="Tambah task">
          Tambah<span className="max-sm:hidden"> task</span>
        </Button>
        <Segmented
          label="Tampilan tracker"
          size="sm"
          value={mode}
          onChange={(v) => update({ tv: v === "cal" ? "cal" : "" })}
          className="ml-auto min-w-0 flex-1 sm:w-64 sm:flex-none"
          options={[
            { value: "list", label: "Daftar" },
            { value: "cal", label: "Kalender" },
          ]}
        />
        <IconButton label="Lainnya: kelola, impor, arsip" variant="surface" onClick={() => setSheet({ kind: "more" })} disabled={!catalog.data}>
          <Ellipsis className="size-5" aria-hidden />
        </IconButton>
      </div>

      {archived && (
        <div className="flex items-center gap-2 text-meta text-muted">
          <Archive className="size-4" aria-hidden />
          <span className="flex-1">Kamu sedang melihat arsip.</span>
          <Button variant="ghost" size="sm" onClick={() => update({ tarch: "" })}>
            Kembali ke task aktif
          </Button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cari task</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={q} onChange={(e) => update({ q: e.target.value })} placeholder="Cari task, PIC, atau kode" className={inputClass(false, "h-11 pl-10")} />
        </label>
        <Button variant={showFilters || advanced ? "primary" : "chip"} size="sm" icon={<SlidersHorizontal className="size-4" />} aria-expanded={showFilters} aria-controls="proker-filters" onClick={() => setShowFilters((v) => !v)}>
          Filter{advanced ? ` (${advanced})` : ""}
        </Button>
      </div>

      {showFilters && (
        <div id="proker-filters" className="grid grid-cols-2 gap-2 animate-fade-in md:grid-cols-5">
          <Select label="Filter proker" value={program} onChange={(v) => update({ tp: v })} options={[{ value: "", label: "Semua proker" }, ...(catalog.data?.categories ?? []).map((c) => ({ value: c.id, label: c.label }))]} />
          <Select
            label="Filter divisi DCM"
            value={division}
            onChange={(v) => update({ tdv: v })}
            options={[{ value: "", label: "Semua divisi" }, ...DCM_DIVISIONS.map((d) => ({ value: d, label: DCM_DIVISION_LABEL[d] })), { value: UNMAPPED, label: UNMAPPED_LABEL }]}
          />
          <Select label="Filter PIC" value={pic} onChange={(v) => update({ tpic: v })} options={[{ value: "", label: "Semua PIC" }, ...(catalog.data?.people ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
          <Select
            label="Filter sumber"
            value={source}
            onChange={(v) => update({ tsrc: v })}
            options={[
              { value: "", label: "Semua sumber" },
              { value: "queue", label: "Dari antrean" },
              { value: "manual", label: "Ditambah manual" },
            ]}
          />
          <Select
            label="Urutan"
            value={sort}
            onChange={(v) => update({ tsort: v === "recent" ? "recent" : "" })}
            options={[
              { value: "deadline", label: "Deadline terdekat" },
              { value: "recent", label: "Terakhir diubah" },
            ]}
          />
        </div>
      )}

      <Chips label="Filter status" scroll value={status || "all"} onChange={(v) => update({ ts: v === "all" ? "" : v })} options={statusChips} />

      {filtering && (
        <div className="flex items-center gap-2 text-meta text-muted">
          <span>{tasks.length} task cocok</span>
          <Button variant="ghost" size="sm" icon={<X className="size-4" />} onClick={() => update({ q: "", tp: "", ts: "", tdv: "", tpic: "", tsrc: "" })}>
            Hapus filter
          </Button>
        </div>
      )}

      <div aria-live="polite">
        {loading ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-busy aria-label="Memuat task">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[76px] w-full rounded-card" />
            ))}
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
                Request di antrean muncul di sini sendiri. Task lain bisa kamu tambah manual.
              </EmptyState>
            )}
          </Card>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:hidden">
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

      <Sheet open={sheet?.kind === "more"} onClose={() => setSheet(null)} title="Lainnya">
        <ul className="-mx-2 space-y-1">
          {[
            { key: "manage", label: "Kelola proker dan divisi", icon: <Settings2 className="size-5" aria-hidden />, run: () => setSheet({ kind: "manage" }) },
            {
              key: "import",
              label: "Impor workbook",
              icon: <Upload className="size-5" aria-hidden />,
              run: () => setSheet({ kind: "import" }),
              disabled: !liveQ.data || !archivedQ.data,
            },
            {
              key: "archive",
              label: archived ? "Kembali ke task aktif" : "Lihat arsip",
              icon: <Archive className="size-5" aria-hidden />,
              run: () => {
                setSheet(null);
                update({ tarch: archived ? "" : "1" });
              },
            },
          ].map((m) => (
            <li key={m.key}>
              <button type="button" disabled={m.disabled} onClick={m.run} className="press flex min-h-12 w-full items-center gap-3 rounded-tile px-3 text-left text-sm font-semibold hover:bg-surface-hover disabled:opacity-50">
                <span className="text-muted">{m.icon}</span>
                {m.label}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      {catalog.data && (
        <>
          <TaskSheet open={sheet?.kind === "task"} onClose={() => setSheet(null)} task={sheet?.kind === "task" ? sheet.task : null} catalog={catalog.data} today={today} />
          <ManageSheet open={sheet?.kind === "manage"} onClose={() => setSheet(null)} catalog={catalog.data} />
          <ImportSheet
            open={sheet?.kind === "import"}
            onClose={() => setSheet(null)}
            catalog={catalog.data}
            tasks={[...(liveQ.data?.items ?? []).filter((t) => !fromQueue(t)), ...(archivedQ.data?.items ?? [])]}
            drive={driveQ.data ?? []}
          />
        </>
      )}
    </div>
  );
}
