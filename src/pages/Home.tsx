import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ClipboardCheck, FileUp, Plus, Search, TriangleAlert } from "lucide-react";
import { OPEN_STATUSES, STATUS_INFO, formatLabel, type Status } from "../../shared/constants";
import { addDays, todayWIB, weekStart, wibDateOf } from "../../shared/dates";
import { earliestPublishDate, isEscalated, isOverdue, serviceOpen } from "../../shared/policy";
import type { RequestItem } from "../../shared/types";
import { useSession } from "../app/session";
import { fmtDayMonth, fmtWeekday } from "../lib/format";
import { useRequests } from "../lib/hooks";
import { RequestCard, RequestCardSkeleton } from "../components/RequestBits";
import { TopBar } from "../components/TopBar";
import { ArrowLink, Block, FormatBars, MonthlyChart, StageCircles } from "../components/Dashboard";
import { ButtonLink, Card, cx, EmptyState, IconLink, Notice, SectionLink, SectionTitle, Skeleton, StatusPill } from "../components/ui";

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

/** Header actions: the search pill on a laptop, a round search button on a phone. */
function HeaderSearch({ placeholder }: { placeholder: string }) {
  return (
    <>
      <SearchPill placeholder={placeholder} className="hidden w-[min(380px,40vw)] lg:block" />
      <IconLink to="/requests" label="Cari request" className="lg:hidden">
        <Search className="size-5" />
      </IconLink>
    </>
  );
}

/**
 * The thing that needs you now, after the reference's alert card: an amber tile, a condensed
 * title, one sentence, and the round arrow that opens it.
 */
function AlertCard({ title, body, to, linkLabel, extra }: { title: string; body: ReactNode; to: string; linkLabel: string; extra?: ReactNode }) {
  return (
    <section className="card flex items-start gap-4 p-4 sm:p-5 animate-rise-in" aria-label={title}>
      <span aria-hidden className="inline-flex size-14 shrink-0 items-center justify-center rounded-[18px] bg-block-amber text-on-block">
        <TriangleAlert className="size-6" strokeWidth={2.2} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="title-block text-[24px] leading-[24px]">{title}</h2>
        <div className="mt-1.5 text-sm text-ink-soft">{body}</div>
        {extra}
      </div>
      <ArrowLink to={to} label={linkLabel} onBlock={false} />
    </section>
  );
}

/** A mono chip for a figure inside a sentence, as the reference marks its countdown. */
function Mark({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-[6px] bg-amber-soft px-1.5 font-mono text-[0.92em] font-medium text-amber", className)}>{children}</span>;
}

function ListSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-busy aria-label="Memuat request">
      {Array.from({ length: rows }, (_, i) => (
        <RequestCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Publish dates on the sky block: a white date tile, the title, the status. */
function DateList({ items, pending, empty, showDepartment }: { items: RequestItem[]; pending: boolean; empty: string; showDepartment?: boolean }) {
  if (pending) {
    return (
      <div className="mt-4 space-y-2">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (!items.length) return <p className="mt-4 text-sm text-(--block-muted)">{empty}</p>;
  return (
    <ol className="-mx-2 mt-3">
      {items.map((r) => (
        <li key={r.id}>
          <Link to={`/requests/${r.id}`} viewTransition className="press flex items-center gap-3 rounded-[18px] p-2 transition-colors duration-200 hover:bg-white/35">
            <span className="flex w-12 shrink-0 flex-col items-center rounded-[14px] bg-white py-1.5 text-on-block">
              <span className="text-[19px] leading-none font-bold tabular">{Number(r.publishDate.slice(8, 10))}</span>
              <span className="mt-1 font-mono text-[11px] leading-none">{fmtWeekday(r.publishDate)}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{r.title}</span>
              <span className="block truncate text-label text-(--block-muted)">
                {showDepartment ? `${r.department}, ` : ""}
                {formatLabel(r.format)}
              </span>
            </span>
            <span className="shrink-0 rounded-[6px] bg-white/70 px-2 py-0.5 font-mono text-label">{STATUS_INFO[r.status].short}</span>
          </Link>
        </li>
      ))}
    </ol>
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

// ---------------------------------------------------------------------------
// PJ (penanggung jawab from a GenBI department): one thing to do, where things stand, the latest.

function PjHome() {
  const { me, settings } = useSession();
  const today = todayWIB();
  const mine = useRequests("mine");
  const approved = me.status === "active";
  const dept = useRequests("department", !!me.department);
  const policy = settings.policy;
  const earliest = earliestPublishDate(today, policy);

  const items = mine.data ?? [];
  const needsMe = items.filter((r) => r.status === "in_review" || r.status === "needs_brief");
  const running = items.filter((r) => ["submitted", "in_progress", "ready"].includes(r.status));
  const done = items.filter((r) => r.status === "done");
  const recent = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const used = weeklyUsed(dept.data ?? [], me.department, today);
  const upcoming = (dept.data ?? [])
    .filter((r) => r.publishDate && (r.publishEnd || r.publishDate) >= today && r.status !== "cancelled" && r.status !== "rejected")
    .sort((a, b) => a.publishDate.localeCompare(b.publishDate))
    .slice(0, 4);
  const first = needsMe[0];

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-6">
      <div className="min-w-0 space-y-4">
        <TopBar className="mb-2" action={<HeaderSearch placeholder="Cari judul atau kode" />} />

        {!approved && (
          <Notice tone="amber" title="Akunmu menunggu persetujuan admin DCM">
            Kamu sudah bisa mengirim dan memantau request-mu. Request divisi {me.department || "kamu"} dan jadwal divisi lain muncul setelah akunmu disetujui.
          </Notice>
        )}

        {mine.isPending ? (
          <Skeleton className="h-[136px] w-full rounded-card" />
        ) : first ? (
          <AlertCard
            title={first.status === "in_review" ? "Desain siap kamu cek" : "Brief perlu kamu lengkapi"}
            to={`/requests/${first.id}`}
            linkLabel={first.status === "in_review" ? "Buka dan review desain" : "Buka dan lengkapi brief"}
            body={
              <>
                <span className="font-semibold text-ink">{first.title}</span>
                {first.publishDate ? (
                  <>
                    , tayang <Mark>{fmtDayMonth(first.publishDate)}</Mark>
                  </>
                ) : null}
                .
              </>
            }
            extra={
              needsMe.length > 1 && (
                <Link to="/requests?status=action" viewTransition className="mt-1 inline-flex h-11 items-center text-sm font-semibold text-orbit-deep underline underline-offset-4">
                  {needsMe.length - 1} lainnya juga menunggu kamu
                </Link>
              )
            }
          />
        ) : (
          <Block tone="blue" title="Butuh desain?" titleId="home-start">
            <p className="mt-2 max-w-[46ch] text-sm">
              Kirim brief paling lambat {policy.leadWorkdays} hari kerja sebelum tayang. Jadwal paling cepat{" "}
              <span className="rounded-[6px] bg-white/16 px-1.5 font-mono">{fmtDayMonth(earliest)}</span>.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <ButtonLink to="/requests/new" variant="light" icon={<Plus className="size-4" />}>
                Buat request
              </ButtonLink>
              {me.department && approved && policy.weeklyMode !== "off" && (
                <span className="rounded-full bg-white/16 px-3 py-1.5 font-mono text-label">
                  Kuota minggu ini {used}/{policy.weeklyCap}
                </span>
              )}
            </div>
            {!serviceOpen(policy) && <p className="mt-3 text-label">Di luar jam layanan DCM. Brief tetap masuk dan dicek di jam layanan berikutnya.</p>}
          </Block>
        )}

        <Block tone="mint" title="Request kamu" titleId="home-status" action={<ArrowLink to="/requests" label="Lihat semua request kamu" />}>
          <StageCircles
            className="mt-4"
            pending={mine.isPending}
            stages={[
              { label: "Perlu tindakan", value: needsMe.length, to: "/requests?status=action", focus: needsMe.length > 0 },
              { label: "Berjalan", value: running.length, to: "/requests?status=active" },
              { label: "Selesai", value: done.length, to: "/requests?status=done" },
            ]}
          />
        </Block>

        <section className="pt-3" aria-labelledby="home-recent">
          <SectionTitle id="home-recent" title="Terbaru" action={items.length > 4 && <SectionLink to="/requests">Lihat semua</SectionLink>} />
          {mine.isPending ? (
            <ListSkeleton />
          ) : mine.isError ? (
            <Card>
              <EmptyState icon={<ClipboardCheck className="size-6" />} title="Request belum bisa dimuat">
                Tarik ulang halaman atau coba lagi sebentar lagi.
              </EmptyState>
            </Card>
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                icon={<ClipboardCheck className="size-6" />}
                title="Belum ada request"
                action={
                  <ButtonLink to="/requests/new" icon={<Plus className="size-4" />}>
                    Buat request pertama
                  </ButtonLink>
                }
              >
                Pilih format, isi jadwal tayang, lalu tulis brief-nya.
              </EmptyState>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recent.map((r) => (
                <RequestCard key={r.id} req={r} today={today} />
              ))}
            </div>
          )}
        </section>
      </div>

      {me.department && (
        <aside className="mt-4 min-w-0 xl:mt-[76px]">
          <Block tone="sky" title={`Jadwal ${me.department}`} titleId="home-schedule" action={<ArrowLink to="/calendar" label="Buka kalender" />}>
            <DateList items={upcoming} pending={dept.isPending} empty="Belum ada jadwal tayang ke depan." />
          </Block>
        </aside>
      )}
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

function AdminFocus({ items, today, pending }: { items: RequestItem[]; today: string; pending: boolean }) {
  const { settings } = useSession();
  const policy = settings.policy;
  if (pending) return <Skeleton className="h-[136px] w-full rounded-card" />;
  if (items.length === 0) {
    return (
      <Block tone="blue" title="Antrean masih kosong" titleId="home-focus">
        <p className="mt-2 max-w-[46ch] text-sm">Impor request dari Content Matrix supaya antrean dan kalender langsung terisi.</p>
        <div className="mt-5">
          <ButtonLink to="/admin/import" variant="light" icon={<FileUp className="size-4" />}>
            Impor Content Matrix
          </ButtonLink>
        </div>
      </Block>
    );
  }
  const fresh = items.filter((r) => r.status === "submitted").length;
  const escalated = items.filter((r) => isEscalated(r, today, policy)).length;
  if (escalated) {
    return (
      <AlertCard
        title="Menunggu terlalu lama"
        to="/requests?status=attention"
        linkLabel="Buka request yang menunggu terlalu lama"
        body={
          <>
            <Mark>{escalated} request</Mark> lewat H+{policy.escalationDays} tanpa respons. Terima atau kembalikan brief-nya dulu.
          </>
        }
      />
    );
  }
  return (
    <AlertCard
      title={fresh ? "Brief baru masuk" : "Antrean brief bersih"}
      to={fresh ? "/requests?status=submitted" : "/requests"}
      linkLabel="Buka antrean"
      body={
        fresh ? (
          <>
            <Mark>{fresh} brief</Mark> menunggu dicek. Terima yang lengkap, kembalikan yang kurang dengan catatan.
          </>
        ) : (
          "Tidak ada brief baru. Pantau desain yang sedang berjalan."
        )
      }
    />
  );
}

/** A figure on the blue block, after the reference's revenue sub-cards. */
function Figure({ label, value, note, to, pending }: { label: string; value: number; note: string; to: string; pending: boolean }) {
  return (
    <Link to={to} viewTransition className="press flex min-w-0 flex-col rounded-[22px] bg-white/14 p-4 transition-colors duration-200 hover:bg-white/22">
      <span className="truncate font-display text-[20px] leading-6 font-semibold uppercase">{label}</span>
      {pending ? <Skeleton className="mt-3 h-9 w-14" /> : <span className="mt-2 text-[40px] leading-[44px] font-semibold tabular">{value}</span>}
      <span className="mt-1 truncate text-label">{note}</span>
    </Link>
  );
}

function AdminHome() {
  const { me, settings, departments, pendingUsers } = useSession();
  const today = todayWIB();
  const policy = settings.policy;
  const all = useRequests("all");
  const items = useMemo(() => all.data ?? [], [all.data]);

  const count = (s: Status) => items.filter((r) => r.status === s).length;
  const active = items.filter((r) => OPEN_STATUSES.includes(r.status)).length;
  const attention = items.filter((r) => isEscalated(r, today, policy) || isOverdue(r, today));
  const tasks = myTasks(items, me.id);
  const week = items
    .filter((r) => r.publishDate && r.publishDate >= today && r.publishDate <= addDays(today, 7) && OPEN_STATUSES.includes(r.status))
    .sort((a, b) => a.publishDate.localeCompare(b.publishDate));
  const busiest = STAT_STATUSES.reduce((a, s) => (count(s) > count(a) ? s : a), STAT_STATUSES[0]!);

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-6">
      <div className="min-w-0 space-y-4">
        <TopBar className="mb-2" action={<HeaderSearch placeholder="Cari judul atau kode" />} />
        {!!pendingUsers && (
          <Notice tone="amber" title={`${pendingUsers} akun baru menunggu persetujuan`}>
            <p>Sampai disetujui, mereka hanya melihat request miliknya sendiri.</p>
            <Link to="/admin/users" viewTransition className="inline-flex h-11 items-center font-semibold text-ink underline underline-offset-4">
              Buka Pengguna
            </Link>
          </Notice>
        )}
        <div className="xl:hidden">
          <AdminFocus items={items} today={today} pending={all.isPending} />
        </div>

        <Block tone="blue" title="Jadwal tayang" titleId="home-chart" action={<ArrowLink to="/calendar" label="Buka kalender" />}>
          <p className="font-mono text-label">12 bulan terakhir, tanpa yang batal atau ditolak</p>
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end lg:gap-5">
            <MonthlyChart items={items} today={today} pending={all.isPending} />
            <div className="mt-5 grid grid-cols-2 gap-3 lg:mt-0 lg:grid-cols-1">
              <Figure label="Brief baru" value={count("submitted")} note="menunggu dicek" to="/requests?status=submitted" pending={all.isPending} />
              <Figure label="Aktif" value={active} note="di antrean sekarang" to="/requests" pending={all.isPending} />
            </div>
          </div>
        </Block>

        <Block tone="mint" title="Status antrean" titleId="home-status" action={<ArrowLink to="/requests" label="Buka antrean" />}>
          <StageCircles
            className="mt-4"
            pending={all.isPending}
            stages={STAT_STATUSES.map((s) => ({ label: STATUS_INFO[s].short, value: count(s), to: `/requests?status=${s}`, focus: !all.isPending && count(s) > 0 && s === busiest }))}
          />
        </Block>

        {attention.length > 0 && (
          <section className="pt-3" aria-labelledby="home-attention">
            <SectionTitle id="home-attention" title="Perlu perhatian" action={attention.length > 2 && <SectionLink to="/requests?status=attention">Lihat semua</SectionLink>} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {attention.slice(0, 2).map((r) => (
                <RequestCard key={r.id} req={r} today={today} policy={policy} showRequester />
              ))}
            </div>
          </section>
        )}

        <section className="pt-3" aria-labelledby="home-tasks">
          <SectionTitle id="home-tasks" title="Tugas saya" action={tasks.length > 2 && <SectionLink to="/requests?mine=1">Lihat semua</SectionLink>} />
          {all.isPending ? (
            <ListSkeleton />
          ) : tasks.length === 0 ? (
            <p className="rounded-card bg-surface px-5 py-5 text-sm text-muted ring-1 ring-line">
              Belum ada tugas untukmu. Atur peran tim kamu (PIC, desainer, sosmed) di menu Pengguna.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {tasks.slice(0, 2).map((r) => (
                <RequestCard key={r.id} req={r} today={today} policy={policy} showRequester />
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="mt-4 min-w-0 space-y-4 xl:mt-[76px]">
        <div className="hidden xl:block">
          <AdminFocus items={items} today={today} pending={all.isPending} />
        </div>
        <Block tone="sky" title="Tayang 7 hari" titleId="home-week" action={<ArrowLink to="/calendar" label="Buka kalender" />}>
          <DateList items={week.slice(0, 5)} pending={all.isPending} empty="Belum ada jadwal minggu ini." showDepartment />
        </Block>
        <Block tone="mist" title="Format konten" titleId="home-formats">
          <p className="font-mono text-label text-(--block-muted)">12 bulan terakhir</p>
          <FormatBars items={items} today={today} pending={all.isPending} />
        </Block>
        {policy.weeklyMode !== "off" && (
          <Block tone="surface" title="Kuota minggu ini" titleId="home-quota">
            <ul className="mt-4 space-y-3.5">
              {departments
                .filter((d) => d.active)
                .map((d) => {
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
          </Block>
        )}
      </aside>
    </div>
  );
}

export default function Home() {
  const { isAdmin } = useSession();
  return isAdmin ? <AdminHome /> : <PjHome />;
}
