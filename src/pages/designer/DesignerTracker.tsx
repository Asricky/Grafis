// Kalender > Tracker Designer: where each DCM designer is assigned right now. One card per
// designer with the requests on their plate (being designed, in review, ready to post), plus the
// accepted requests that still have no designer. Built from the request list admins already load,
// so it needs no tab or route of its own. Filters live in the URL, prefixed "g".
// "Salin untuk Sheets" copies the rows in the column order of the Tracker Designer sheet.

import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { ClipboardCopy, Palette, Search, UserX } from "lucide-react";
import { formatLabel } from "../../../shared/constants";
import { relativeDay, todayWIB } from "../../../shared/dates";
import { DESIGN_STEPS, STEP_LABEL, designerLoads, sheetRows, type Assignment, type DesignerLoad, type Step } from "../../../shared/designers";
import { useSession } from "../../app/session";
import { fmtDate } from "../../lib/format";
import { useRequests } from "../../lib/hooks";
import { useToast } from "../../components/Toast";
import { Avatar, Button, Card, Chips, EmptyState, inputClass, Pill, Select, Skeleton, StatusPill } from "../../components/ui";

function DueTag({ left, date }: { left: number | null; date: string }) {
  if (left === null) return <Pill>Tanpa tanggal</Pill>;
  const tone = left < 0 ? "coral" : left <= 2 ? "amber" : "slate";
  return <Pill tone={tone}>{left < 0 ? `Lewat ${-left} hari` : relativeDay(date, todayWIB())}</Pill>;
}

function AssignmentRow({ a }: { a: Assignment }) {
  return (
    <li>
      <Link to={`/requests/${a.req.id}`} viewTransition className="press -mx-2 flex min-h-11 items-center gap-2 rounded-tile px-2 py-1.5 hover:bg-surface-hover">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{a.req.title}</span>
          <span className="block truncate text-label text-muted">
            {a.req.department}, {formatLabel(a.req.format)}
            {a.lead ? "" : ", anggota tim"}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill status={a.req.status} />
          <DueTag left={a.left} date={a.req.publishDate} />
        </span>
      </Link>
    </li>
  );
}

function DesignerCard({ load }: { load: DesignerLoad }) {
  const late = load.items.filter((a) => a.left !== null && a.left < 0 && a.req.status === "in_progress").length;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={load.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{load.name}</p>
          <p className="text-label text-muted">{load.former ? "Bukan admin DCM lagi, alihkan tugasnya" : load.hasAccount ? (load.items.length ? `${load.items.length} tugas aktif` : "Sedang kosong") : "Nama dari Content Matrix, belum punya akun"}</p>
        </div>
        {late > 0 && <Pill tone="coral">{late} telat</Pill>}
      </div>
      {load.items.length > 0 && (
        <ul className="space-y-0.5 border-t border-line pt-2">
          {load.items.map((a) => (
            <AssignmentRow key={a.req.id} a={a} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function DesignerTracker() {
  const { team } = useSession();
  const q = useRequests("all");
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = todayWIB();
  const needle = (params.get("gq") ?? "").trim();
  const step = (DESIGN_STEPS as readonly string[]).includes(params.get("gs") ?? "") ? (params.get("gs") as Step) : "";
  const show = params.get("gshow") === "busy" ? "busy" : params.get("gshow") === "free" ? "free" : "";

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const all = useMemo(() => designerLoads(q.data ?? [], team, today), [q.data, team, today]);

  // Filter the work inside each card, then the cards themselves.
  const loads = useMemo(() => {
    const n = needle.toLowerCase();
    return all.loads
      .map((l) => {
        const nameHit = !n || l.name.toLowerCase().includes(n);
        const items = l.items.filter((a) => (!step || a.req.status === step) && (nameHit || `${a.req.title} ${a.req.code} ${a.req.department}`.toLowerCase().includes(n)));
        return { ...l, items, nameHit };
      })
      .filter((l) => (l.nameHit || l.items.length) && (show === "busy" ? l.items.length > 0 : show === "free" ? l.items.length === 0 : !step || l.items.length > 0));
  }, [all, needle, step, show]);

  const counts = useMemo(() => {
    const seen = new Map<string, Step>();
    for (const l of all.loads) for (const a of l.items) seen.set(a.req.id, a.req.status as Step);
    const c = { all: seen.size, in_progress: 0, in_review: 0, ready: 0 };
    for (const s of seen.values()) c[s]++;
    return c;
  }, [all]);

  const copy = async () => {
    const text = sheetRows(loads);
    if (!text) return toast("Belum ada tugas untuk disalin.");
    try {
      await navigator.clipboard.writeText(text);
      toast("Tabel disalin. Tempel di sel B2 sheet Tracker Designer.");
    } catch {
      toast("Belum bisa menyalin. Izinkan akses clipboard di browser, lalu coba lagi.");
    }
  };

  const busy = all.loads.filter((l) => l.items.length > 0).length;

  return (
    <div className="space-y-4">
      {q.data && (
        <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <span className="flex min-w-0 flex-1 flex-wrap gap-x-5 gap-y-1 font-mono text-meta tabular">
            <span>
              {busy}/{all.loads.length} desainer sedang bertugas
            </span>
            <span>{counts.all} request aktif</span>
            {all.unassigned.length > 0 && <span className="font-semibold text-amber">{all.unassigned.length} belum ada desainer</span>}
          </span>
          <Button variant="chip" size="sm" icon={<ClipboardCopy className="size-4" />} onClick={copy}>
            Salin untuk Sheets
          </Button>
        </Card>
      )}

      <div className="flex items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Cari desainer atau request</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={params.get("gq") ?? ""} onChange={(e) => update({ gq: e.target.value })} placeholder="Cari desainer atau request" className={inputClass(false, "h-11 pl-10")} />
        </label>
        <Select
          label="Tampilkan desainer"
          value={show}
          onChange={(v) => update({ gshow: v })}
          className="w-32 sm:w-44"
          options={[
            { value: "", label: "Semua" },
            { value: "busy", label: "Sedang bertugas" },
            { value: "free", label: "Sedang kosong" },
          ]}
        />
      </div>

      <Chips
        label="Filter tahap"
        scroll
        value={step || "all"}
        onChange={(v) => update({ gs: v === "all" ? "" : v })}
        options={[{ value: "all", label: "Semua", count: counts.all }, ...DESIGN_STEPS.map((s) => ({ value: s, label: STEP_LABEL[s], count: counts[s] }))]}
      />

      {q.isPending ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy aria-label="Memuat tracker designer">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-card" />
          ))}
        </div>
      ) : q.isError ? (
        <Card>
          <EmptyState
            icon={<Palette className="size-6" />}
            title="Tracker belum bisa dimuat"
            action={
              <Button variant="secondary" onClick={() => void q.refetch()} loading={q.isFetching}>
                Coba lagi
              </Button>
            }
          >
            Periksa koneksi kamu, lalu coba lagi.
          </EmptyState>
        </Card>
      ) : (
        <>
          {all.unassigned.length > 0 && !needle && !step && show !== "free" && (
            <section aria-label="Belum ada desainer" className="block-amber rounded-card bg-block-amber p-4">
              <h2 className="title-block mb-2 flex items-center gap-2">
                <UserX className="size-5" aria-hidden />
                Belum ada desainer
              </h2>
              <ul className="space-y-1">
                {all.unassigned.map((r) => (
                  <li key={r.id}>
                    <Link to={`/requests/${r.id}`} viewTransition className="press flex min-h-11 items-center gap-2 rounded-tile text-sm font-semibold hover:underline">
                      <span className="min-w-0 flex-1 truncate">{r.title}</span>
                      <span className="shrink-0 font-mono text-label text-[var(--block-muted)]">{r.publishDate ? fmtDate(r.publishDate) : "Tanpa tanggal"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {loads.length === 0 ? (
            <Card>
              {needle || step || show ? (
                <EmptyState icon={<Search className="size-6" />} title="Tidak ada yang cocok">
                  Ubah kata kunci atau filter.
                </EmptyState>
              ) : (
                <EmptyState icon={<Palette className="size-6" />} title="Belum ada desainer">
                  Tandai admin sebagai desainer di Pengguna, lalu atur tim di tiap request.
                </EmptyState>
              )}
            </Card>
          ) : (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {loads.map((l) => (
                <li key={l.key} className="min-w-0">
                  <DesignerCard load={l} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
