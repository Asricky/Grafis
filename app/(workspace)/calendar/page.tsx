import Link from "next/link";
import { db, requireProfile } from "@/lib/supabase";
import { dateLabel, toWib } from "@/lib/domain";
const labels: Record<string, string> = {
  design_due: "Deadline desain",
  planned_publication: "Rencana posting / print",
  actual_publication: "Publikasi aktual · manual",
};
export default async function Calendar({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; kind?: string; program?: string }>;
}) {
  await requireProfile();
  const q = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(q.month ?? "")
    ? q.month!
    : toWib(new Date().toISOString()).slice(0, 7);
  const start = new Date(`${month}-01T00:00:00+07:00`);
  if (!Number.isFinite(+start)) throw Error("Bulan tidak valid.");
  const [year, monthNo] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, monthNo, 1) - 7 * 3600000);
  const client = await db();
  const { data: programs } = await client
    .from("work_programs")
    .select("id,name");
  const { data, error } = await client.rpc("calendar_events", {
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    filters: q.program ? { program: q.program } : {},
  });
  if (error) throw Error(error.message);
  const events = (data ?? []) as {
    request_id: string;
    title: string;
    code: string;
    kind: string;
    at: string;
  }[];
  const shown = events
    .filter((e) => !q.kind || e.kind === q.kind)
    .sort(
      (a, b) =>
        a.at.localeCompare(b.at) ||
        a.request_id.localeCompare(b.request_id) ||
        a.kind.localeCompare(b.kind),
    );
  const dates = Array.from(
    { length: Math.round((+end - +start) / 86400000) },
    (_, i) => new Date(+start + i * 86400000),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Kalender</h1>
          <p className="muted">Jadwal desain dan publikasi · WIB</p>
        </div>
      </div>
      <form className="list-filters">
        <label>
          Bulan
          <input name="month" type="month" defaultValue={month} />
        </label>
        <label>
          Jenis tanggal
          <select name="kind" defaultValue={q.kind ?? ""}>
            <option value="">Semua</option>
            {Object.entries(labels).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Program Kerja
          <select name="program" defaultValue={q.program ?? ""}>
            <option value="">Semua proker</option>
            {programs?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button>Terapkan</button>
      </form>
      <div className="calendar-month" aria-label="Ringkasan bulan">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
          <strong className="calendar-weekday" key={d}>
            {d}
          </strong>
        ))}
        {Array.from(
          { length: (new Date(+start + 7 * 3600000).getUTCDay() + 6) % 7 },
          (_, i) => (
            <div aria-hidden="true" key={"blank" + i} />
          ),
        )}
        {dates.map((d) => {
          const day = toWib(d.toISOString()).slice(0, 10);
          const matches = shown.filter((e) => toWib(e.at).startsWith(day));
          return (
            <div className="calendar-day" key={day}>
              <strong>{day.slice(-2)}</strong>
              {matches.map((e, i) => (
                <Link
                  key={i}
                  href={`/requests/${e.request_id}`}
                  className={`calendar-event event-${e.kind}`}
                >
                  <small>{labels[e.kind]}</small>
                  {e.title}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      <section className="calendar-agenda">
        <h2>Agenda · {shown.length} tanggal</h2>
        {shown.length ? (
          shown.map((e, i) => (
            <Link
              className="agenda-row"
              key={i}
              href={`/requests/${e.request_id}`}
            >
              <time>{dateLabel(e.at)} WIB</time>
              <div>
                <strong>{e.title}</strong>
                <small>
                  {labels[e.kind]} · {e.code}
                </small>
              </div>
            </Link>
          ))
        ) : (
          <p className="empty-state">Tidak ada jadwal pada filter ini.</p>
        )}
      </section>
    </>
  );
}
