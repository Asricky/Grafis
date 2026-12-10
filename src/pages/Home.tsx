import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { CalendarDays, Check, ClipboardCheck, FileUp, Inbox, LayoutGrid, Plus, Search, Settings2, TriangleAlert, Users } from "lucide-react";
import { FORMATS, OPEN_STATUSES, STATUS_INFO, type Status } from "../../shared/constants";
import { addDays, todayWIB, weekStart, wibDateOf } from "../../shared/dates";
import { earliestPublishDate, isEscalated, isOverdue, serviceOpen, type Policy } from "../../shared/policy";
import type { Department, RequestItem } from "../../shared/types";
import { useSession } from "../app/session";
import { fmtDayMonth } from "../lib/format";
import { useRequests } from "../lib/hooks";
import { divisionCounts } from "../lib/divisions";
import { TopBar } from "../components/TopBar";
import { DivisionTable, FormatBars, MonthlyChart } from "../components/Dashboard";
import {
  HeroPill,
  HomeHero,
  MorphPanel,
  NextUp,
  PanelHeader,
  PanelRows,
  ScheduleCards,
  StatusCard,
  StatTiles,
  useMorphPanel,
  type PillTone,
} from "../components/HomeKit";
import { Button, buttonClass, ButtonLink, cx, IconButton, Notice, SectionLink, SectionTitle, Skeleton, Tabs } from "../components/ui";
import { Dropdown, type DropdownOption } from "../components/Dropdown";
import { FormatIcon } from "../components/RequestBits";
import { SearchDialog } from "../components/SearchDialog";

/** Every format, the content ones first and the rest after a divider. */
const FORMAT_OPTIONS: DropdownOption[] = FORMATS.map((f, i) => ({
  value: f.code,
  label: f.label,
  icon: <FormatIcon format={f.code} className="size-[18px]" />,
  separated: f.kind === "non_content" && FORMATS[i - 1]?.kind === "content",
}));

/** "Mau bikin apa?" as one button: picking a format opens the request form with it filled in. */
function FormatPicker({ labelledBy }: { labelledBy: string }) {
  const navigate = useNavigate();
  return (
    <Dropdown
      value=""
      onChange={(code) => navigate(`/requests/new?format=${code}`, { viewTransition: true })}
      options={FORMAT_OPTIONS}
      placeholder="Pilih format desain"
      labelledBy={labelledBy}
      icon={
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-block-mint text-on-block">
          <Plus className="size-5" />
        </span>
      }
      triggerClassName="press h-14 w-full rounded-full bg-surface pr-5 pl-2 text-body font-semibold text-ink ring-1 ring-line transition-colors duration-200 hover:bg-surface-hover"
    />
  );
}

interface Shortcut {
  to: string;
  label: string;
  icon: ReactNode;
  count?: number;
}

/** The admin's shortcuts as one button, with the counts that wait behind them inside the menu. */
function ShortcutPicker({ items, labelledBy }: { items: Shortcut[]; labelledBy: string }) {
  const navigate = useNavigate();
  return (
    <Dropdown
      value=""
      onChange={(to) => navigate(to, { viewTransition: true })}
      options={items.map((i) => ({ value: i.to, label: i.label, icon: i.icon, count: i.count }))}
      placeholder="Pilih pintasan"
      labelledBy={labelledBy}
      icon={
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-block-sky text-on-block">
          <LayoutGrid className="size-5" />
        </span>
      }
      triggerClassName="press h-14 w-full rounded-full bg-surface pr-5 pl-2 text-body font-semibold text-ink ring-1 ring-line transition-colors duration-200 hover:bg-surface-hover"
    />
  );
}

/** The white search pill from the reference's header. */
function SearchPill({ placeholder, className }: { placeholder: string; className?: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        navigate(q.trim() ? `/requests?q=${encodeURIComponent(q.trim())}` : "/requests", { viewTransition: true });
      }}
    >
      <label className="flex h-12 min-w-0 items-center gap-3 rounded-full bg-chip px-4 text-on-chip ring-1 ring-black/5 transition-shadow duration-200 focus-within:ring-2 focus-within:ring-brand-blue">
        <Search className="size-5 shrink-0" aria-hidden />
        <span className="sr-only">Cari request</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-on-chip/65"
          enterKeyHint="search"
        />
      </label>
    </form>
  );
}

/** Header actions: the search pill on a laptop, a round button on a phone that opens the search popup. */
function HeaderSearch({ placeholder }: { placeholder: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SearchPill placeholder={placeholder} className="hidden w-[min(380px,40vw)] lg:block" />
      <IconButton label="Cari" aria-haspopup="dialog" className="lg:hidden" onClick={() => setOpen(true)}>
        <Search className="size-5" />
      </IconButton>
      <SearchDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function weeklyUsed(items: RequestItem[], department: string, today: string): number {
  const week = weekStart(today);
  return items.filter(
    (r) =>
      r.kind === "content" &&
      r.department === department &&
      r.status !== "cancelled" &&
      r.status !== "rejected" &&
      r.submittedAt &&
      weekStart(wibDateOf(r.submittedAt)) === week,
  ).length;
}

const byPublishDate = (a: RequestItem, b: RequestItem) => (a.publishDate || "9999").localeCompare(b.publishDate || "9999");

/** The buttons at the foot of a dark panel: the light pill first, a quiet one beside it. */
const PANEL_QUIET = "press inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white ring-1 ring-white/25 transition-colors duration-200 hover:bg-white/10";

// ---------------------------------------------------------------------------
// PJ (penanggung jawab from a GenBI department): what needs them, what to make, what goes live.

function PjHome() {
  const { me, settings } = useSession();
  const today = todayWIB();
  const mine = useRequests("mine");
  const approved = me.status === "active";
  const dept = useRequests("department", !!me.department);
  const policy = settings.policy;
  const earliest = earliestPublishDate(today, policy);
  const panel = useMorphPanel<"mine">();
  const front = useRef<HTMLElement>(null);
  const panelTitle = useId();

  const items = mine.data ?? [];
  const needsMe = items.filter((r) => r.status === "in_review" || r.status === "needs_brief").sort(byPublishDate);
  const running = items.filter((r) => ["submitted", "in_progress", "ready"].includes(r.status)).sort(byPublishDate);
  const done = items.filter((r) => r.status === "done").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const ordered = [...needsMe, ...running, ...done].slice(0, 8);
  const active = needsMe.length + running.length;
  const used = weeklyUsed(dept.data ?? [], me.department, today);
  const showQuota = !!me.department && approved && policy.weeklyMode !== "off";
  const upcoming = (dept.data ?? [])
    .filter((r) => r.publishDate && (r.publishEnd || r.publishDate) >= today && r.status !== "cancelled" && r.status !== "rejected")
    .sort(byPublishDate)
    .slice(0, 6);
  const first = needsMe[0];

  let pill: { tone: PillTone; badge: ReactNode; to: string; text: string };
  if (first && needsMe.length === 1) {
    pill = {
      tone: "amber",
      badge: 1,
      to: `/requests/${first.id}`,
      text: first.status === "in_review" ? `Desain "${first.title}" siap kamu cek` : `Brief "${first.title}" perlu kamu lengkapi`,
    };
  } else if (needsMe.length) {
    pill = { tone: "amber", badge: needsMe.length, to: "/requests?status=action", text: `${needsMe.length} request menunggu kamu cek` };
  } else if (running.length) {
    pill = { tone: "mint", badge: running.length, to: "/requests?status=active", text: `${running.length} request sedang dikerjakan DCM` };
  } else {
    pill = { tone: "accent", badge: <Plus className="size-5" />, to: "/requests/new", text: "Butuh desain? Buat request baru" };
  }

  return (
    <div className="space-y-6">
      <TopBar tight bare action={<HeaderSearch placeholder="Cari judul atau kode" />} />

      <HomeHero name={me.name || me.email} sub={me.department || undefined}>
        {mine.isPending ? (
          <Skeleton className="mx-auto h-14 w-full max-w-[440px] rounded-full" />
        ) : (
          <HeroPill to={pill.to} tone={pill.tone} badge={pill.badge}>
            <span className="line-clamp-2">{pill.text}</span>
          </HeroPill>
        )}
      </HomeHero>

      {!approved && (
        <Notice tone="amber" title="Akunmu menunggu persetujuan admin DCM">
          Kamu sudah bisa mengirim dan memantau request-mu. Request divisi {me.department || "kamu"} dan jadwal divisi lain muncul setelah akunmu disetujui.
        </Notice>
      )}

      <div className="space-y-9 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-8 xl:space-y-0">
        <div className="min-w-0 space-y-9">
          <StatusCard ref={front} hidden={panel.openKey === "mine"} labelledBy="home-status" data-tour="status">
            <h2 id="home-status" className="text-h2 font-semibold text-ink">
              {mine.isPending ? "Request kamu" : items.length ? `${active} request berjalan` : "Belum ada request"}
            </h2>
            {items.length || mine.isPending ? (
              <NextUp items={[...needsMe, ...running]} today={today} empty="Belum ada jadwal tayang ke depan" />
            ) : (
              <p className="mt-1.5 text-meta text-muted">
                Kirim brief paling lambat {policy.leadWorkdays} hari kerja sebelum tayang. Jadwal paling cepat {fmtDayMonth(earliest)}.
              </p>
            )}
            <StatTiles
              className="mt-5"
              pending={mine.isPending}
              stats={[
                { label: "Perlu tindakan", value: needsMe.length, to: "/requests?status=action", focus: needsMe.length > 0 },
                { label: "Berjalan", value: running.length, to: "/requests?status=active" },
                { label: "Selesai", value: done.length, to: "/requests?status=done" },
              ]}
            />
            {mine.isError && <p className="mt-3 text-sm text-coral">Request belum bisa dimuat. Tarik ulang halaman atau coba lagi sebentar lagi.</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {showQuota ? (
                <p className="font-mono text-label text-muted">
                  Kuota minggu ini {used}/{policy.weeklyCap}
                </p>
              ) : (
                <span />
              )}
              {items.length ? (
                <Button aria-haspopup="dialog" className="ml-auto" onClick={() => front.current && panel.open("mine", front.current, "morph-mine")}>
                  Lihat request
                </Button>
              ) : (
                <ButtonLink to="/requests/new" className="ml-auto" icon={<Plus className="size-4" />}>
                  Buat request
                </ButtonLink>
              )}
            </div>
            {!serviceOpen(policy) && <p className="mt-3 text-label text-muted">Di luar jam layanan DCM. Brief tetap masuk dan dicek di jam layanan berikutnya.</p>}
          </StatusCard>

          <section aria-labelledby="home-make">
            <SectionTitle id="home-make" title="Mau bikin apa?" />
            <FormatPicker labelledBy="home-make" />
          </section>
        </div>

        {me.department && (
          <section aria-labelledby="home-schedule" className="min-w-0">
            <SectionTitle id="home-schedule" title={`Jadwal ${me.department}`} action={<SectionLink to="/calendar">Kalender</SectionLink>} />
            <ScheduleCards items={upcoming} pending={dept.isPending} today={today} empty="Belum ada jadwal tayang ke depan." />
          </section>
        )}
      </div>

      <MorphPanel open={panel.openKey === "mine"} name="morph-mine" onClose={panel.close} labelledBy={panelTitle}>
        <PanelHeader id={panelTitle} title="Request kamu">
          {needsMe.length ? "Yang menunggu kamu ada di paling atas." : "Diurutkan dari jadwal tayang terdekat."}
        </PanelHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-2">
          <PanelRows items={ordered} today={today} />
        </div>
        <footer className="flex shrink-0 gap-2 px-5 pt-3 pb-5">
          <Link to="/requests" viewTransition className={buttonClass("light", "md", false, "flex-1")}>
            Buka semua request
          </Link>
          <Link to="/requests/new" viewTransition className={PANEL_QUIET}>
            <Plus className="size-4" aria-hidden />
            Buat
          </Link>
        </footer>
      </MorphPanel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin DCM

const STAT_STATUSES: Status[] = ["submitted", "in_progress", "in_review", "ready"];

function myTasks(items: RequestItem[], meId: string): RequestItem[] {
  return items.filter(
    (r) =>
      (r.designerId === meId && r.status === "in_progress") ||
      (r.socialId === meId && r.status === "ready") ||
      (r.picId === meId && (r.status === "submitted" || r.status === "in_review")),
  );
}

function QuotaList({ items, departments, today, policy }: { items: RequestItem[]; departments: Department[]; today: string; policy: Policy }) {
  const active = departments.filter((d) => d.active);
  if (!active.length) return <p className="text-sm text-muted">Belum ada divisi aktif.</p>;
  return (
    <ul className="space-y-3.5">
      {active.map((d) => {
        const used = weeklyUsed(items, d.name, today);
        const full = used >= policy.weeklyCap;
        return (
          <li key={d.id}>
            <div className="flex items-baseline justify-between gap-3 text-meta">
              <span className="truncate font-medium text-ink-soft">{d.name}</span>
              <span className={cx("font-mono font-medium tabular", full ? "text-amber" : "text-ink")}>
                {used}/{policy.weeklyCap}
              </span>
            </div>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-gray-soft" aria-hidden>
              <span
                className={cx("block h-full origin-left rounded-full animate-grow-x", full ? "bg-block-amber" : "bg-brand-x")}
                style={{ transform: `scaleX(${Math.min(1, used / Math.max(policy.weeklyCap, 1))})` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type StatTab = "bulan" | "format" | "divisi" | "kuota";

/** The figures that used to fill four blocks, in one card with a tab per view. The tab lives in the URL. */
function Insights({ items, today, pending }: { items: RequestItem[]; today: string; pending: boolean }) {
  const { settings, departments } = useSession();
  const policy = settings.policy;
  const [params, setParams] = useSearchParams();
  const tabs: { value: StatTab; label: string }[] = [
    { value: "bulan", label: "Bulan" },
    { value: "format", label: "Format" },
    { value: "divisi", label: "Divisi" },
    ...(policy.weeklyMode !== "off" ? [{ value: "kuota" as const, label: "Kuota" }] : []),
  ];
  const raw = params.get("stat");
  const tab: StatTab = tabs.find((t) => t.value === raw)?.value ?? "bulan";
  const divisions = useMemo(() => divisionCounts(items, departments), [items, departments]);
  const setTab = (v: StatTab) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (v === "bulan") next.delete("stat");
        else next.set("stat", v);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const note: Record<StatTab, string> = {
    bulan: "Jadwal tayang 12 bulan terakhir, tanpa yang batal atau ditolak",
    format: "Format konten, 12 bulan terakhir",
    divisi: "Request per divisi, semua periode dan status",
    kuota: "Request konten yang masuk minggu ini",
  };

  return (
    <section aria-labelledby="home-stats">
      <SectionTitle id="home-stats" title="Statistik" />
      <div className="card p-4 [--block-chip:var(--color-gray-soft)] [--block-muted:var(--color-muted)] sm:p-5">
        <Tabs options={tabs} value={tab} onChange={setTab} label="Pilih statistik" idBase="home-stat" />
        <div id="home-stat-panel" role="tabpanel" aria-labelledby={`home-stat-tab-${tab}`} className="mt-4 animate-fade-in" key={tab}>
          <p className="font-mono text-label text-muted">{note[tab]}</p>
          {tab === "bulan" && <MonthlyChart items={items} today={today} pending={pending} onSurface />}
          {tab === "format" && <FormatBars items={items} today={today} pending={pending} />}
          {tab === "divisi" && <DivisionTable rows={divisions} pending={pending} />}
          {tab === "kuota" && (
            <div className="mt-4">
              <QuotaList items={items} departments={departments} today={today} policy={policy} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AdminHome() {
  const { me, settings, pendingUsers } = useSession();
  const today = todayWIB();
  const policy = settings.policy;
  const all = useRequests("all");
  const items = useMemo(() => all.data ?? [], [all.data]);
  const panel = useMorphPanel<"tasks">();
  const front = useRef<HTMLElement>(null);
  const panelTitle = useId();

  const count = (s: Status) => items.filter((r) => r.status === s).length;
  const open = items.filter((r) => OPEN_STATUSES.includes(r.status));
  const attention = items.filter((r) => isEscalated(r, today, policy) || isOverdue(r, today)).sort(byPublishDate);
  const tasks = myTasks(items, me.id).sort(byPublishDate);
  const attentionOnly = attention.filter((r) => !tasks.includes(r));
  const week = items
    .filter((r) => r.publishDate && r.publishDate >= today && r.publishDate <= addDays(today, 7) && OPEN_STATUSES.includes(r.status))
    .sort(byPublishDate);
  const fresh = count("submitted");
  const escalated = items.filter((r) => isEscalated(r, today, policy)).length;

  let pill: { tone: PillTone; badge: ReactNode; to: string; text: string };
  if (!all.isPending && items.length === 0) {
    pill = { tone: "accent", badge: <FileUp className="size-5" />, to: "/admin/import", text: "Antrean masih kosong. Impor dari Content Matrix" };
  } else if (escalated) {
    pill = { tone: "amber", badge: escalated, to: "/requests?status=attention", text: `${escalated} request lewat H+${policy.escalationDays} tanpa respons` };
  } else if (fresh) {
    pill = { tone: "amber", badge: fresh, to: "/requests?status=submitted", text: `${fresh} brief baru menunggu dicek` };
  } else {
    pill = { tone: "mint", badge: <Check className="size-5" />, to: "/requests", text: "Antrean brief bersih. Pantau desain yang berjalan" };
  }

  const shortcuts: Shortcut[] = [
    { to: "/requests?status=submitted", label: "Brief baru", icon: <Inbox className="size-[18px]" />, count: fresh },
    { to: "/requests?status=attention", label: "Perlu perhatian", icon: <TriangleAlert className="size-[18px]" />, count: attention.length },
    { to: "/requests?mine=1", label: "Tugas saya", icon: <ClipboardCheck className="size-[18px]" />, count: tasks.length },
    { to: "/calendar", label: "Kalender", icon: <CalendarDays className="size-[18px]" /> },
    { to: "/requests/new", label: "Buat request", icon: <Plus className="size-[18px]" /> },
    { to: "/admin/import", label: "Impor Content Matrix", icon: <FileUp className="size-[18px]" /> },
    { to: "/admin/users", label: "Pengguna", icon: <Users className="size-[18px]" />, count: pendingUsers || undefined },
    { to: "/admin/settings", label: "Pengaturan", icon: <Settings2 className="size-[18px]" /> },
  ];

  return (
    <div className="space-y-6">
      <TopBar tight bare action={<HeaderSearch placeholder="Cari judul atau kode" />} />

      <HomeHero name={me.name || me.email} sub="Admin DCM">
        {all.isPending ? (
          <Skeleton className="mx-auto h-14 w-full max-w-[440px] rounded-full" />
        ) : (
          <HeroPill to={pill.to} tone={pill.tone} badge={pill.badge}>
            <span className="line-clamp-2">{pill.text}</span>
          </HeroPill>
        )}
      </HomeHero>

      {!!pendingUsers && (
        <Notice tone="amber" title={`${pendingUsers} akun baru menunggu persetujuan`}>
          <p>Sampai disetujui, mereka hanya melihat layar tunggu.</p>
          <Link to="/admin/users" viewTransition className="inline-flex h-11 items-center font-semibold text-ink underline underline-offset-4">
            Buka Pengguna
          </Link>
        </Notice>
      )}

      <div className="space-y-9 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-8 xl:space-y-0">
        <div className="min-w-0 space-y-9">
          <StatusCard ref={front} hidden={panel.openKey === "tasks"} labelledBy="home-status" data-tour="status">
            <h2 id="home-status" className="text-h2 font-semibold text-ink">
              {all.isPending ? "Antrean" : `${open.length} request aktif`}
            </h2>
            <NextUp items={open} today={today} empty="Belum ada jadwal tayang ke depan" />
            <StatTiles
              className="mt-5"
              pending={all.isPending}
              stats={STAT_STATUSES.map((s) => ({ label: STATUS_INFO[s].short, value: count(s), to: `/requests?status=${s}`, focus: s === "submitted" && fresh > 0 }))}
            />
            {all.isError && <p className="mt-3 text-sm text-coral">Antrean belum bisa dimuat. Tarik ulang halaman atau coba lagi sebentar lagi.</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-label text-muted">
                Tugas saya {tasks.length}
                {attention.length ? `, perlu perhatian ${attention.length}` : ""}
              </p>
              <Button aria-haspopup="dialog" className="ml-auto" disabled={all.isPending} onClick={() => front.current && panel.open("tasks", front.current, "morph-tasks")}>
                Lihat tugas
              </Button>
            </div>
          </StatusCard>

          <section aria-labelledby="home-shortcuts">
            <SectionTitle id="home-shortcuts" title="Pintasan" />
            <ShortcutPicker labelledBy="home-shortcuts" items={shortcuts} />
          </section>

          <Insights items={items} today={today} pending={all.isPending} />
        </div>

        <section aria-labelledby="home-week" className="min-w-0">
          <SectionTitle id="home-week" title="Tayang 7 hari" action={<SectionLink to="/calendar">Kalender</SectionLink>} />
          <ScheduleCards items={week.slice(0, 6)} pending={all.isPending} today={today} empty="Belum ada jadwal minggu ini." showDepartment />
        </section>
      </div>

      <MorphPanel open={panel.openKey === "tasks"} name="morph-tasks" onClose={panel.close} labelledBy={panelTitle}>
        <PanelHeader id={panelTitle} title="Tugas saya">
          {tasks.length ? "Sebagai PIC, desainer, atau sosmed, diurutkan dari tayang terdekat." : "Belum ada tugas untukmu."}
        </PanelHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-2">
          {tasks.length ? (
            <PanelRows items={tasks.slice(0, 6)} today={today} showDepartment />
          ) : (
            <p className="rounded-[20px] bg-(--block-chip) px-4 py-4 text-sm text-(--block-muted)">Atur peran tim kamu (PIC, desainer, sosmed) di menu Pengguna.</p>
          )}
          {attentionOnly.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 px-2 text-sm font-semibold">Perlu perhatian</h3>
              <PanelRows items={attentionOnly.slice(0, 4)} today={today} showDepartment />
            </>
          )}
        </div>
        <footer className="flex shrink-0 gap-2 px-5 pt-3 pb-5">
          <Link to="/requests" viewTransition className={buttonClass("light", "md", false, "flex-1")}>
            Buka antrean
          </Link>
          <Link to="/requests?mine=1" viewTransition className={PANEL_QUIET}>
            Semua tugas
          </Link>
        </footer>
      </MorphPanel>
    </div>
  );
}

export default function Home() {
  const { isAdmin } = useSession();
  return isAdmin ? <AdminHome /> : <PjHome />;
}
