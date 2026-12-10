import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { ArrowDownUp, Calendar, CalendarArrowDown, CalendarArrowUp, CalendarRange, ClipboardList, ClockArrowDown, ClockArrowUp, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { OPEN_STATUSES, STATUS_INFO, type Status } from "../../shared/constants";
import { todayWIB, wibDateOf } from "../../shared/dates";
import { isEscalated, isOverdue, type Policy } from "../../shared/policy";
import type { RequestItem } from "../../shared/types";
import { useSession } from "../app/session";
import { useRequests } from "../lib/hooks";
import { RequestCard, RequestCardSkeleton, RequestRow } from "../components/RequestBits";
import { Sheet } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import { Dropdown, type DropdownOption } from "../components/Dropdown";
import { Button, ButtonLink, Card, Chips, cx, EmptyState, IconButton, Notice, Segmented, Toggle } from "../components/ui";

type Sort = "new" | "old" | "date" | "date_desc";

const SORTS: DropdownOption<Sort>[] = [
  { value: "new", label: "Dibuat terbaru", icon: <ClockArrowDown className="size-[18px]" /> },
  { value: "old", label: "Dibuat terlama", icon: <ClockArrowUp className="size-[18px]" /> },
  { value: "date", label: "Tayang terawal", icon: <CalendarArrowUp className="size-[18px]" />, separated: true },
  { value: "date_desc", label: "Tayang terakhir", icon: <CalendarArrowDown className="size-[18px]" /> },
];

/** A request's period is the year it goes out, or the year it was made when it has no date yet. */
function periodOf(r: RequestItem): string {
  return (r.publishDate || wibDateOf(r.createdAt)).slice(0, 4);
}

function compare(sort: Sort) {
  return (a: RequestItem, b: RequestItem): number => {
    switch (sort) {
      case "old":
        return a.createdAt.localeCompare(b.createdAt);
      case "date":
        // Requests without a date go last either way.
        return (a.publishDate || "9999").localeCompare(b.publishDate || "9999");
      case "date_desc":
        return (b.publishDate || "0000").localeCompare(a.publishDate || "0000");
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  };
}

/** The white chip that opens a period or sort menu. */
const PICKER = cx(
  "h-11 min-w-0 rounded-full bg-chip px-3.5 text-meta font-semibold text-on-chip ring-1 ring-black/5 outline-none",
  "transition-[box-shadow,background-color] duration-200 hover:bg-chip/85 focus-visible:ring-2 focus-visible:ring-brand-blue aria-expanded:ring-2 aria-expanded:ring-brand-blue",
  // Two pickers share a phone row; under 400px the leading icon goes so "Semua periode" is not cut.
  "max-[399px]:[&>span[aria-hidden]]:hidden",
);

type Filter = "active" | "action" | "attention" | "closed" | "all" | Status;

const CLOSED: Status[] = ["done", "rejected", "cancelled"];

function matches(r: RequestItem, filter: Filter, today: string, policy: Policy): boolean {
  switch (filter) {
    case "all":
      return true;
    case "active":
      return OPEN_STATUSES.includes(r.status);
    case "action":
      return r.status === "in_review" || r.status === "needs_brief";
    case "attention":
      return isOverdue(r, today) || isEscalated(r, today, policy);
    case "closed":
      return CLOSED.includes(r.status);
    default:
      return r.status === filter;
  }
}

function search(items: RequestItem[], q: string): RequestItem[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  return items.filter((r) => {
    const hay = `${r.title} ${r.code} ${r.program} ${r.department} ${r.requesterName} ${r.designerName} ${r.format}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}

const ADMIN_FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "active", label: "Aktif" },
  { value: "attention", label: "Perlu perhatian" },
  ...(["submitted", "needs_brief", "in_progress", "in_review", "ready", "done"] as Status[]).map((s) => ({ value: s as Filter, label: STATUS_INFO[s].short })),
  { value: "closed", label: "Ditutup" },
  { value: "all", label: "Semua" },
];

const PJ_FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "action", label: "Perlu tindakan" },
  { value: "active", label: "Berjalan" },
  { value: "done", label: "Selesai" },
  { value: "closed", label: "Ditutup" },
];

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full bg-chip pr-1 pl-4 text-on-chip ring-1 ring-black/5 transition-shadow duration-200 focus-within:ring-2 focus-within:ring-brand-blue md:min-w-60">
      <Search className="size-5 shrink-0" aria-hidden />
      <span className="sr-only">Cari request</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Cari judul, kode, atau proker"
        enterKeyHint="search"
        className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-on-chip/65 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <IconButton label="Hapus pencarian" variant="ghost" size={36} onClick={() => onChange("")} className="text-on-chip animate-fade-in hover:bg-black/5">
          <X className="size-4" />
        </IconButton>
      )}
    </label>
  );
}

export default function Requests() {
  const { me, isAdmin, settings, departments } = useSession();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = todayWIB();
  const policy = settings.policy;

  const q = params.get("q") ?? "";
  const scope = isAdmin ? "all" : params.get("scope") === "department" && me.department ? "department" : "mine";
  const fallback: Filter = isAdmin ? "active" : "all";
  const filter = (params.get("status") as Filter | null) ?? fallback;
  const dept = isAdmin ? (params.get("dept") ?? "") : "";
  const onlyMine = isAdmin && params.get("mine") === "1";
  const sort: Sort = SORTS.some((o) => o.value === params.get("sort")) ? (params.get("sort") as Sort) : "new";
  const period = params.get("period") ?? "";
  const query = useRequests(scope);

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // Years that have requests, newest first, so the picker never offers an empty period.
  const periods = useMemo(() => [...new Set((query.data ?? []).map(periodOf))].sort((a, b) => b.localeCompare(a)), [query.data]);

  const base = useMemo(() => {
    let list = query.data ?? [];
    if (period) list = list.filter((r) => periodOf(r) === period);
    if (dept) list = list.filter((r) => r.department === dept);
    if (onlyMine) list = list.filter((r) => r.picId === me.id || r.designerId === me.id || r.socialId === me.id);
    return search(list, q);
  }, [query.data, period, dept, onlyMine, q, me.id]);

  const shown = useMemo(() => {
    const list = base.filter((r) => matches(r, filter, today, policy));
    return [...list].sort(compare(sort));
  }, [base, filter, sort, today, policy]);

  // Chips with nothing in them only add noise; keep the default and the current one.
  const chipOptions = (isAdmin ? ADMIN_FILTERS : PJ_FILTERS)
    .map((o) => ({ ...o, count: base.filter((r) => matches(r, o.value, today, policy)).length }))
    .filter((o) => query.isPending || o.count > 0 || o.value === fallback || o.value === filter)
    .map((o) => ({ value: o.value, label: o.label, count: query.isPending ? undefined : o.count }));

  const extraFilters = [dept, onlyMine ? "1" : ""].filter(Boolean).length;
  const narrowed = !!(q || period || dept || onlyMine || filter !== fallback);
  const deptNames = [...new Set([...departments.filter((d) => d.active).map((d) => d.name), ...(query.data ?? []).map((r) => r.department)])].filter(Boolean);

  return (
    <div>
      <TopBar title={isAdmin ? "Antrean" : "Request"} subtitle={isAdmin ? "Semua request dari semua divisi" : "Brief dan desain yang kamu ajukan"} />

      <div className="space-y-4">
        {/* One toolbar of white chips: search, period, sort, then the filter button. On a phone the
            pickers drop to their own row, two across. */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={(v) => set({ q: v })} />
          {isAdmin && (
            <span className="relative shrink-0 md:order-last">
              <IconButton label="Saring divisi dan tugas" variant={extraFilters ? "primary" : "white"} size={44} onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontal className="size-5" />
              </IconButton>
              {extraFilters > 0 && (
                <span className="pointer-events-none absolute -top-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-ink font-mono text-label font-medium text-mist ring-2 ring-mist animate-dot-in">
                  {extraFilters}
                </span>
              )}
            </span>
          )}
          <div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto">
          <Dropdown
            label="Periode"
            icon={<CalendarRange className="size-4" />}
            value={period}
            onChange={(v) => set({ period: v })}
            options={[
              { value: "", label: "Semua periode", icon: <CalendarRange className="size-[18px]" /> },
              ...periods.map((y) => ({ value: y, label: `Periode ${y}`, icon: <Calendar className="size-[18px]" /> })),
            ]}
            triggerClassName={PICKER}
          />
          <Dropdown label="Urutkan" icon={<ArrowDownUp className="size-4" />} value={sort} onChange={(v) => set({ sort: v === "new" ? "" : v })} options={SORTS} triggerClassName={PICKER} />
          </div>
        </div>

        {!isAdmin && me.department && (
          <Segmented
            label="Cakupan"
            value={scope}
            onChange={(v) => set({ scope: v === "mine" ? "" : v })}
            options={[
              { value: "mine", label: "Punyaku" },
              { value: "department", label: `Semua ${me.department}` },
            ]}
            className="sm:max-w-md"
          />
        )}

        {(chipOptions.length > 1 || filter !== fallback) && (
          <Chips label="Status" scroll value={filter} onChange={(v) => set({ status: v === fallback ? "" : v })} options={chipOptions} />
        )}

        {(dept || onlyMine) && (
          <div className="flex flex-wrap gap-2">
            {dept && (
              <button type="button" onClick={() => set({ dept: "" })} className="press relative inline-flex h-9 items-center gap-1.5 rounded-full bg-ice px-3 text-meta font-semibold whitespace-nowrap text-orbit-deep after:absolute after:-inset-1 after:content-[''] hover:bg-ice-strong">
                {dept}
                <X className="size-3.5" aria-hidden />
                <span className="sr-only">, hapus filter divisi</span>
              </button>
            )}
            {onlyMine && (
              <button type="button" onClick={() => set({ mine: "" })} className="press relative inline-flex h-9 items-center gap-1.5 rounded-full bg-ice px-3 text-meta font-semibold whitespace-nowrap text-orbit-deep after:absolute after:-inset-1 after:content-[''] hover:bg-ice-strong">
                Tugas saya
                <X className="size-3.5" aria-hidden />
                <span className="sr-only">, hapus filter</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-5">
        {scope === "department" && me.status === "pending" && (
          <Notice tone="amber" title="Menunggu persetujuan admin DCM" className="mb-5">
            Request divisi {me.department} muncul di sini setelah admin DCM menyetujui akunmu. Sementara itu, yang tampil hanya request milikmu.
          </Notice>
        )}
        {query.isPending ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy aria-label="Memuat request">
            {Array.from({ length: 4 }, (_, i) => (
              <RequestCardSkeleton key={i} />
            ))}
          </div>
        ) : query.isError ? (
          <Card>
            <EmptyState
              icon={<ClipboardList className="size-6" />}
              title="Daftar belum bisa dimuat"
              action={
                <Button variant="secondary" onClick={() => query.refetch()} loading={query.isFetching}>
                  Coba lagi
                </Button>
              }
            >
              {(query.error as Error).message}
            </EmptyState>
          </Card>
        ) : shown.length === 0 ? (
          <Card>
            <EmptyState
              icon={<ClipboardList className="size-6" />}
              title={narrowed ? "Tidak ada yang cocok" : isAdmin ? "Antrean masih kosong" : "Belum ada request"}
              action={
                narrowed ? (
                  <Button variant="secondary" onClick={() => set({ q: "", status: "", period: "", dept: "", mine: "" })}>
                    Hapus semua filter
                  </Button>
                ) : !isAdmin ? (
                  <ButtonLink to="/requests/new" icon={<Plus className="size-4" />}>
                    Buat request
                  </ButtonLink>
                ) : undefined
              }
            >
              {narrowed
                ? "Coba kata kunci lain, atau pilih status atau periode yang berbeda."
                : isAdmin
                  ? "Request dari divisi akan muncul di sini begitu dikirim."
                  : "Pilih format, isi jadwal tayang, lalu kirim brief. Statusnya bisa kamu pantau di sini."}
            </EmptyState>
          </Card>
        ) : (
          <>
            <div className={cx("grid grid-cols-1 gap-4 md:grid-cols-2", isAdmin && "lg:hidden")}>
              {shown.map((r) => (
                <RequestCard key={r.id} req={r} today={today} policy={isAdmin ? policy : undefined} showRequester={isAdmin || scope === "department"} />
              ))}
            </div>
            {isAdmin && (
              <Card className="hidden p-2 lg:block">
                <div className="grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_212px] gap-4 px-4 pt-2 pb-2 text-label font-semibold text-muted">
                  <span>Request</span>
                  <span>Divisi</span>
                  <span>Tayang</span>
                  <span>Tim</span>
                  <span className="text-right">Status</span>
                </div>
                <div className="divide-y divide-line">
                  {shown.map((r) => (
                    <RequestRow key={r.id} req={r} today={today} policy={policy} />
                  ))}
                </div>
              </Card>
            )}
            <p className="mt-4 text-center text-meta text-muted">{shown.length} request</p>
          </>
        )}
      </div>

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Saring antrean"
        footer={
          <>
            <Button variant="ghost" onClick={() => set({ dept: "", mine: "" })} disabled={!extraFilters}>
              Atur ulang
            </Button>
            <Button onClick={() => setFiltersOpen(false)}>Lihat {shown.length} request</Button>
          </>
        }
      >
        <div className="space-y-6">
          {isAdmin && (
            <>
              <section>
                <h3 className="mb-2 text-sm font-semibold">Divisi</h3>
                <Chips
                  label="Divisi"
                  value={dept}
                  onChange={(v) => set({ dept: v === dept ? "" : v })}
                  options={[{ value: "", label: "Semua" }, ...deptNames.map((d) => ({ value: d, label: d }))]}
                />
              </section>
              <section className="rounded-tile bg-mist px-4 py-2">
                <Toggle checked={onlyMine} onChange={(v) => set({ mine: v ? "1" : "" })} label="Tugas saya" hint="Hanya request yang kamu pegang sebagai PIC, desainer, atau sosmed." />
              </section>
            </>
          )}
        </div>
      </Sheet>
    </div>
  );
}
