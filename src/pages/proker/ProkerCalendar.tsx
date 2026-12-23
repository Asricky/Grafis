// The tracker's month view: task deadlines (solid) and start dates (outlined) on their own grid,
// in the publication calendar's look but never mixed with publication entries.

import { useMemo, useRef } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths, monthStart, weekStart } from "../../../shared/dates";
import { PROKER_STATUS_INFO, isOverdue, type ProkerTask } from "../../../shared/proker";
import { fmtDateLong, fmtMonth, fmtWeekday } from "../../lib/format";
import { useSwipe } from "../../lib/gestures";
import { Button, Card, cx, EmptyState, IconButton, TONE } from "../../components/ui";
import { TaskCard, type Lookup } from "./bits";

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

interface Mark {
  task: ProkerTask;
  kind: "deadline" | "start";
}

export function ProkerCalendar({
  tasks,
  look,
  today,
  month,
  selected,
  onMonth,
  onDay,
  onOpen,
}: {
  tasks: ProkerTask[];
  look: Lookup;
  today: string;
  month: string;
  selected: string;
  onMonth: (month: string) => void;
  /** Selects a day, and its month when it lies outside the one shown. */
  onDay: (day: string) => void;
  onOpen: (task: ProkerTask) => void;
}) {
  const nav = useRef<{ month: string; slide?: string }>({ month });
  if (nav.current.month !== month) {
    nav.current = { month, slide: month > nav.current.month ? "animate-slide-from-right" : "animate-slide-from-left" };
  }
  const swipe = useSwipe({ onLeft: () => onMonth(addMonths(month, 1)), onRight: () => onMonth(addMonths(month, -1)), threshold: 48 });

  const gridStart = weekStart(month);
  const gridEnd = addDays(weekStart(addDays(addMonths(month, 1), -1)), 6);
  const days = useMemo(() => {
    const out: string[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) out.push(d);
    return out;
  }, [gridStart, gridEnd]);

  const marks = useMemo(() => {
    const map = new Map<string, Mark[]>();
    const add = (day: string, m: Mark) => map.set(day, [...(map.get(day) ?? []), m]);
    for (const t of tasks) {
      if (t.deadline) add(t.deadline, { task: t, kind: "deadline" });
      if (t.startDate && t.startDate !== t.deadline) add(t.startDate, { task: t, kind: "start" });
    }
    return map;
  }, [tasks]);

  const dayMarks = marks.get(selected) ?? [];
  const tone = (m: Mark) => (m.kind === "deadline" && isOverdue(m.task, today) ? TONE.coral : TONE[PROKER_STATUS_INFO[m.task.status].tone]);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
      <Card className="overflow-hidden p-2 shadow-raised sm:p-3">
        <div className="flex items-center gap-1 px-1 pt-1 pb-2">
          <h3 className="min-w-0 flex-1 truncate pl-2 text-title font-bold capitalize" aria-live="polite">
            {fmtMonth(month)}
          </h3>
          {month !== monthStart(today) && (
            <Button variant="soft" size="sm" onClick={() => onMonth(monthStart(today))} className="mr-1 animate-fade-in">
              Hari ini
            </Button>
          )}
          <IconButton label="Bulan sebelumnya" variant="ghost" onClick={() => onMonth(addMonths(month, -1))}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <IconButton label="Bulan berikutnya" variant="ghost" onClick={() => onMonth(addMonths(month, 1))}>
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
        <div key={month} className={cx("grid touch-pan-y grid-cols-7 gap-1", nav.current.slide)} {...swipe}>
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === month.slice(0, 7);
            const list = marks.get(d) ?? [];
            const deadlines = list.filter((m) => m.kind === "deadline").length;
            const isSel = d === selected;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onDay(d)}
                aria-pressed={isSel}
                aria-label={`${fmtDateLong(d)}, ${deadlines} deadline, ${list.length - deadlines} mulai`}
                className={cx(
                  "press flex min-h-[52px] min-w-0 flex-col items-center gap-1 rounded-tile p-1 text-sm transition-colors duration-200 sm:min-h-[88px] sm:items-stretch sm:p-1.5",
                  isSel ? "bg-accent text-on-accent" : "hover:bg-surface-hover",
                )}
              >
                <span
                  className={cx(
                    "inline-flex size-7 items-center justify-center self-center rounded-full text-meta tabular sm:self-start",
                    inMonth ? "font-bold" : "font-medium",
                    isSel ? "text-on-accent" : d === today ? "bg-ice text-orbit-deep" : inMonth ? "text-ink" : "text-muted",
                  )}
                >
                  {Number(d.slice(8, 10))}
                </span>
                <span className="flex flex-wrap justify-center gap-0.5 sm:hidden" aria-hidden>
                  {list.slice(0, 4).map((m) => (
                    <span
                      key={m.task.id + m.kind}
                      className={cx("size-1.5 rounded-full", isSel ? (m.kind === "deadline" ? "bg-on-accent" : "ring-1 ring-on-accent") : m.kind === "deadline" ? tone(m).dot : "ring-1 ring-muted")}
                    />
                  ))}
                </span>
                <span className="hidden min-w-0 space-y-0.5 sm:block" aria-hidden>
                  {list.slice(0, 2).map((m) => (
                    <span
                      key={m.task.id + m.kind}
                      className={cx(
                        "block truncate rounded-[6px] px-1.5 py-0.5 text-left text-label font-semibold",
                        isSel ? "bg-on-accent/20 text-on-accent" : m.kind === "deadline" ? tone(m).pill : "text-ink-soft ring-1 ring-line-strong ring-inset",
                      )}
                    >
                      {m.task.title}
                    </span>
                  ))}
                  {list.length > 2 && <span className={cx("block px-1.5 text-left text-label font-semibold", isSel ? "text-on-accent" : "text-muted")}>+{list.length - 2} lagi</span>}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 px-2 pt-3 pb-1 text-label text-muted" aria-label="Arti tanda">
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-orbit" aria-hidden />
            Deadline
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full ring-1 ring-muted" aria-hidden />
            Mulai
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-coral" aria-hidden />
            Terlambat
          </li>
        </ul>
      </Card>

      <section className="mt-8 lg:mt-0" aria-labelledby="proker-day-title">
        <h3 id="proker-day-title" className="mb-4 flex items-end gap-3" aria-label={fmtDateLong(selected)}>
          <span aria-hidden className="font-display text-[56px] leading-[46px] font-semibold tabular">
            {Number(selected.slice(8, 10))}
          </span>
          <span aria-hidden className="flex flex-col pb-0.5">
            <span className="font-display text-[20px] leading-5 font-semibold uppercase">{fmtMonth(selected)}</span>
            <span className="mt-1 font-mono text-label text-muted">{fmtWeekday(selected)}</span>
          </span>
        </h3>
        {dayMarks.length === 0 ? (
          <Card>
            <EmptyState icon={<CalendarDays className="size-6" />} title="Tidak ada task">
              Tidak ada deadline atau task yang mulai di tanggal ini.
            </EmptyState>
          </Card>
        ) : (
          <ul key={selected} className="space-y-3 animate-fade-in">
            {dayMarks.map((m) => (
              <li key={m.task.id + m.kind}>
                <TaskCard task={m.task} look={look} today={today} onOpen={() => onOpen(m.task)} note={m.kind === "deadline" ? "Deadline" : "Mulai"} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
