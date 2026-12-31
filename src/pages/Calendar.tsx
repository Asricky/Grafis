import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { STATUS_INFO, formatLabel } from "../../shared/constants";
import { addDays, addMonths, isDate, monthStart, todayWIB, weekStart } from "../../shared/dates";
import type { CalendarItem } from "../../shared/types";
import { useSession } from "../app/session";
import { fmtDateLong, fmtMonth, fmtWeekday } from "../lib/format";
import { useSwipe } from "../lib/gestures";
import { useCalendar } from "../lib/hooks";
import { FormatTile } from "../components/RequestBits";
import { TopBar } from "../components/TopBar";
import { Button, Card, Chips, cx, EmptyState, IconButton, Skeleton, StatusPill, Tabs, TONE } from "../components/ui";

// Admins only, and loaded only when opened: requesters never download the tracker's code.
const ProkerTracker = lazy(() => import("./proker/ProkerTracker"));
const DesignerTracker = lazy(() => import("./designer/DesignerTracker"));

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function covers(item: CalendarItem, day: string): boolean {
  return item.publishDate <= day && (item.publishEnd || item.publishDate) >= day;
}

/** One publish on the chosen day, in Home's row language. Your division's rows open the request. */
function DayRow({ item }: { item: CalendarItem }) {
  const body = (
    <>
      <FormatTile format={item.format} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{item.title}</span>
        <span className="mt-1 flex min-w-0 items-center gap-2">
          <StatusPill status={item.status} />
          <span className="min-w-0 truncate text-label text-muted">
            {item.department}, {formatLabel(item.format)}
            {item.publishTime ? `, ${item.publishTime.replace(":", ".")}` : ""}
          </span>
        </span>
      </span>
      {item.mine && <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />}
    </>
  );
  const box = "flex items-center gap-3 rounded-card bg-raised p-3 shadow-raised ring-1 ring-line";
  return item.mine ? (
    <Link to={`/requests/${item.id}`} viewTransition className={cx(box, "press-card")}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** The chosen day, set like the date posters on Home: the day large, the month and weekday beside it. */
function DayTitle({ day }: { day: string }) {
  return (
    <h2 id="day-title" className="mb-4 flex items-end gap-3" aria-label={fmtDateLong(day)}>
      <span aria-hidden className="font-display text-[56px] leading-[46px] font-semibold tabular">
        {Number(day.slice(8, 10))}
      </span>
      <span aria-hidden className="flex flex-col pb-0.5">
        <span className="font-display text-[20px] leading-5 font-semibold uppercase">{fmtMonth(day)}</span>
        <span className="mt-1 font-mono text-label text-muted">{fmtWeekday(day)}</span>
      </span>
    </h2>
  );
}

/** The publication calendar ("Kalender Tayang"): what every account sees, unchanged. */
function PublishedCalendar() {
  const { me, isAdmin, departments, settings } = useSession();
  const today = todayWIB();
  const [params, setParams] = useSearchParams();
  const month = isDate(`${params.get("m") ?? ""}-01`) ? `${params.get("m")}-01` : monthStart(today);
  const dayParam = params.get("d") ?? "";
  const selected = isDate(dayParam) && dayParam.slice(0, 7) === month.slice(0, 7) ? dayParam : today.slice(0, 7) === month.slice(0, 7) ? today : month;
  const deptParam = params.get("dept");
  const dept = isAdmin ? (deptParam ?? "") : deptParam === "all" ? "" : "mine";
  // The slide direction changes only with the month, so a re-render never restarts the animation.
  const nav = useRef<{ month: string; slide?: string }>({ month });
  if (nav.current.month !== month) {
    nav.current = {
      month,
      slide: month > nav.current.month ? "animate-slide-from-right" : "animate-slide-from-left",
    };
  }
  const slide = nav.current.slide;

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const go = (delta: number) => {
    const m = addMonths(month, delta);
    update({
      m: m.slice(0, 7) === today.slice(0, 7) ? "" : m.slice(0, 7),
      d: "",
    });
  };
  const swipe = useSwipe({
    onLeft: () => go(1),
    onRight: () => go(-1),
    threshold: 48,
  });

  const gridStart = weekStart(month);
  const gridEnd = addDays(weekStart(addDays(addMonths(month, 1), -1)), 6);
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) out.push(d);
    return out;
  }, [gridStart, gridEnd]);

  const query = useCalendar(gridStart, gridEnd);
  const items = useMemo(() => {
    const list = query.data ?? [];
    if (dept === "mine") return list.filter((i) => i.department === me.department);
    if (dept) return list.filter((i) => i.department === dept);
    return list;
  }, [query.data, dept, me.department]);

  const dayItems = items.filter((i) => covers(i, selected));
  const holidays = new Set(settings.policy.holidays);

  const deptOptions = isAdmin
    ? [{ value: "", label: "Semua" }, ...departments.filter((d) => d.active).map((d) => ({ value: d.name, label: d.name }))]
    : [
        { value: "mine", label: me.department || "Divisiku" },
        { value: "", label: "Semua divisi" },
      ];
  const setDept = (v: string) => update({ dept: isAdmin ? v : v === "mine" ? "" : "all", d: "" });

  return (
    <>
      <div className="mb-5">
        <Chips label="Divisi" scroll value={dept} onChange={setDept} options={deptOptions} />
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
          <Card className="overflow-hidden p-2 shadow-raised sm:p-3">
            <div className="flex items-center gap-1 px-1 pt-1 pb-2">
              <h2 className="min-w-0 flex-1 truncate pl-2 text-title font-bold capitalize" aria-live="polite">
                {fmtMonth(month)}
              </h2>
              {month !== monthStart(today) && (
                <Button variant="soft" size="sm" onClick={() => update({ m: "", d: "" })} className="mr-1 animate-fade-in">
                  Hari ini
                </Button>
              )}
              <IconButton label="Bulan sebelumnya" variant="ghost" onClick={() => go(-1)}>
                <ChevronLeft className="size-5" />
              </IconButton>
              <IconButton label="Bulan berikutnya" variant="ghost" onClick={() => go(1)}>
                <ChevronRight className="size-5" />
              </IconButton>
            </div>

            <div className="grid grid-cols-7 pb-1 text-center text-label font-semibold text-muted" aria-hidden>
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1.5">
                  {w}
                </span>
              ))}
            </div>

            <div key={month} className={cx("grid touch-pan-y grid-cols-7 gap-1 transition-opacity duration-200", slide, query.isFetching && "opacity-70")} {...swipe}>
              {days.map((d) => {
                const inMonth = d.slice(0, 7) === month.slice(0, 7);
                const list = items.filter((i) => covers(i, d));
                const isToday = d === today;
                const isSel = d === selected;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => (inMonth ? update({ d: d === today ? "" : d }) : update({ m: d.slice(0, 7), d }))}
                    aria-pressed={isSel}
                    aria-label={`${fmtDateLong(d)}, ${list.length} jadwal`}
                    className={cx(
                      "press flex min-h-[52px] min-w-0 flex-col items-center gap-1 rounded-tile p-1 text-sm transition-colors duration-200 sm:min-h-[88px] sm:items-stretch sm:p-1.5",
                      isSel ? "bg-accent text-on-accent" : "hover:bg-surface-hover",
                    )}
                  >
                    <span
                      className={cx(
                        "inline-flex size-7 items-center justify-center self-center rounded-full text-meta tabular sm:self-start",
                        inMonth ? "font-bold" : "font-medium",
                        isSel ? "text-on-accent" : isToday ? "bg-ice text-orbit-deep" : holidays.has(d) ? "text-coral" : inMonth ? "text-ink" : "text-muted",
                      )}
                    >
                      {Number(d.slice(8, 10))}
                    </span>
                    {/* Phones: one mark per request, coloured by status. Wider screens: titles. */}
                    <span className="flex flex-wrap justify-center gap-0.5 sm:hidden" aria-hidden>
                      {list.slice(0, 4).map((i) => (
                        <span key={i.id} className={cx("size-1.5 rounded-full", isSel ? "bg-on-accent" : TONE[STATUS_INFO[i.status].tone].dot)} />
                      ))}
                    </span>
                    <span className="hidden min-w-0 space-y-0.5 sm:block" aria-hidden>
                      {list.slice(0, 2).map((i) => (
                        <span
                          key={i.id}
                          className={cx(
                            "block truncate rounded-[6px] px-1.5 py-0.5 text-left text-label font-semibold",
                            isSel ? "bg-on-accent/20 text-on-accent" : TONE[STATUS_INFO[i.status].tone].pill,
                          )}
                        >
                          {i.title}
                        </span>
                      ))}
                      {list.length > 2 && <span className={cx("block px-1.5 text-left text-label font-semibold", isSel ? "text-on-accent" : "text-muted")}>+{list.length - 2} lagi</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="px-2 pt-3 pb-1 text-label text-muted sm:hidden">Geser kalender ke kiri atau kanan untuk pindah bulan.</p>
          </Card>

        <section className="mt-8 lg:mt-5" aria-labelledby="day-title">
          <DayTitle day={selected} />
          <div aria-live="polite">
            {query.isPending ? (
              <div className="space-y-3" aria-busy aria-label="Memuat jadwal">
                <Skeleton className="h-[68px] w-full rounded-card" />
                <Skeleton className="h-[68px] w-full rounded-card" />
              </div>
            ) : query.isError ? (
              <Card>
                <EmptyState
                  icon={<CalendarDays className="size-6" />}
                  title="Jadwal belum bisa dimuat"
                  action={
                    <Button variant="secondary" onClick={() => query.refetch()} loading={query.isFetching}>
                      Coba lagi
                    </Button>
                  }
                >
                  Periksa koneksi kamu, lalu coba lagi.
                </EmptyState>
              </Card>
            ) : dayItems.length === 0 ? (
              <Card>
                <EmptyState icon={<CalendarDays className="size-6" />} title="Belum ada jadwal">
                  {holidays.has(selected) ? "Hari libur DCM." : "Tanggal ini masih kosong."}
                </EmptyState>
              </Card>
            ) : (
              <ul key={selected} className="space-y-3 animate-fade-in">
                {dayItems.map((i) => (
                  <li key={i.id}>
                    <DayRow item={i} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-label text-muted" aria-label="Arti warna">
            {(["submitted", "in_progress", "in_review", "ready", "done"] as const).map((s) => (
              <li key={s} className="inline-flex items-center gap-1.5">
                <span className={cx("size-2 rounded-full", TONE[STATUS_INFO[s].tone].dot)} aria-hidden />
                {STATUS_INFO[s].short}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

type CalendarView = "tayang" | "proker" | "designer";

const SUBTITLE: Record<CalendarView, string> = {
  tayang: "Jadwal tayang semua divisi",
  proker: "Task dan deadline proker DCM",
  designer: "Di mana tiap desainer sedang bertugas",
};

/**
 * Kalender. Everyone gets the publication calendar. Admins also get Tracker Proker
 * (`?view=proker`), DCM's own task list, and Tracker Designer (`?view=designer`), who is working
 * on what. For anyone else those links fall back to the publication calendar and neither tracker
 * is loaded or fetched; the API refuses the proker tracker to them as well.
 */
export default function CalendarPage() {
  const { isAdmin } = useSession();
  const [params, setParams] = useSearchParams();
  const wanted = params.get("view");
  const asked = wanted === "proker" || wanted === "designer";
  const view: CalendarView = isAdmin && asked ? wanted : "tayang";

  useEffect(() => {
    if (isAdmin || !asked) return;
    const next = new URLSearchParams(params);
    next.delete("view");
    setParams(next, { replace: true, preventScrollReset: true });
  }, [isAdmin, asked, params, setParams]);

  const setView = (v: CalendarView) => {
    const next = new URLSearchParams(params);
    if (v === "tayang") next.delete("view");
    else next.set("view", v);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <div>
      <TopBar title="Kalender" subtitle={SUBTITLE[view]} />
      {isAdmin && (
        <Tabs
          label="Tampilan kalender"
          idBase="calendar-view"
          value={view}
          onChange={setView}
          options={[
            { value: "tayang", label: "Kalender Tayang", short: "Tayang" },
            { value: "proker", label: "Tracker Proker", short: "Proker" },
            { value: "designer", label: "Tracker Designer", short: "Designer" },
          ]}
          className="mb-5 sm:max-w-xl"
        />
      )}
      <div id="calendar-view-panel" role={isAdmin ? "tabpanel" : undefined} aria-labelledby={isAdmin ? `calendar-view-tab-${view}` : undefined}>
        {view !== "tayang" ? (
          <Suspense
            fallback={
              <div className="space-y-3" aria-busy aria-label="Memuat tracker">
                <Skeleton className="h-24 w-full rounded-card" />
                <Skeleton className="h-[68px] w-full rounded-card" />
                <Skeleton className="h-[68px] w-full rounded-card" />
              </div>
            }
          >
            {view === "proker" ? <ProkerTracker /> : <DesignerTracker />}
          </Suspense>
        ) : (
          <PublishedCalendar />
        )}
      </div>
    </div>
  );
}
