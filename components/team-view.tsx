import type { Profile, RequestRow } from "@/lib/domain";
import type { Member, Assignment } from "@/lib/queries";
import { db } from "@/lib/supabase";
import OperationalSummary from './operational-summary';
export default async function TeamView({
  profile,
  rows,
  members,
  assignments,
  query,
}: {
  profile: Profile;
  rows: RequestRow[];
  members: Member[];
  assignments: Assignment[];
  query: Record<string, string | undefined>;
}) {
  const client = await db();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(query.start ?? "")
    ? new Date(query.start + "T00:00:00+07:00")
    : new Date(Date.now() - 30 * 86400000);
  const end = /^\d{4}-\d{2}-\d{2}$/.test(query.end ?? "")
    ? new Date(new Date(query.end + "T00:00:00+07:00").getTime() + 86400000)
    : new Date(Date.now() + 1000);
  const named = profile.role === "super_admin";
  const kpis = named
    ? await Promise.all(
        members.map(async (m) => {
          const { data } = await client.rpc("get_kpi", {
            member_id: m.id,
            period_start: start.toISOString(),
            period_end: end.toISOString(),
          });
          return { id: m.id, data };
        }),
      )
    : [];
  const active = rows.filter((r) =>
    ["QUEUED", "IN_PROGRESS", "IN_REVIEW", "REVISION_REQUESTED"].includes(
      r.status,
    ),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PEOPLE & CAPACITY</span>
          <h1>{named ? "Tim & KPI" : "Beban kerja tim"}</h1>
          <p className="muted">
            {members.filter((m) => m.is_active).length} anggota aktif · beban
            kerja saat ini dihitung per request.
          </p>
        </div>
        {named && (
          <a className="button" href="/api/export">
            Export CSV
          </a>
        )}
      </div>
      {named && (
        <form className="list-filters">
          <label>
            Dari (WIB)
            <input type="date" name="start" defaultValue={query.start} />
          </label>
          <label>
            Sampai (WIB)
            <input type="date" name="end" defaultValue={query.end} />
          </label>
          <button>Terapkan periode</button>
          <small>
            Default: 30 hari terakhir. KPI berdasarkan tanggal publikasi pertama
            / persetujuan.
          </small>
        </form>
      )}
      <div className="list-surface table-scroll">
        <table>
          <thead>
            <tr>
              <th>Anggota</th>
              <th>PIC aktif</th>
              <th>Kontributor</th>
              <th>Review</th>
              <th>Overdue</th>
              {named && (
                <>
                  <th>Selesai PIC</th>
                  <th>Partisipasi</th>
                  <th>Pengiriman pertama tepat waktu</th>
                  <th>Selesai tepat waktu</th>
                  <th>Median pertama (jam)</th>
                  <th>Revisi</th>
                  <th>Menunggu review (jam)</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const assigned = active.filter((r) =>
                assignments.some(
                  (a) => a.request_id === r.id && a.member_id === m.id,
                ),
              );
              const k = kpis.find((x) => x.id === m.id)?.data;
              return (
                <tr key={m.id}>
                  <td>
                    <strong>{m.full_name}</strong>
                    <small className="block muted">
                      {m.is_active ? "Aktif" : "Nonaktif"}
                    </small>
                  </td>
                  <td>
                    {
                      assigned.filter((r) =>
                        assignments.some(
                          (a) =>
                            a.request_id === r.id &&
                            a.member_id === m.id &&
                            a.assignment_role === "pic",
                        ),
                      ).length
                    }
                  </td>
                  <td>
                    {
                      assigned.filter((r) =>
                        assignments.some(
                          (a) =>
                            a.request_id === r.id &&
                            a.member_id === m.id &&
                            a.assignment_role === "contributor",
                        ),
                      ).length
                    }
                  </td>
                  <td>
                    {assigned.filter((r) => r.status === "IN_REVIEW").length}
                  </td>
                  <td>
                    {
                      assigned.filter(
                        (r) =>
                          r.agreed_due_at &&
                          Date.parse(r.agreed_due_at) < Date.now(),
                      ).length
                    }
                  </td>
                  {named && (
                    <>
                      <td>{k?.completed_pic ?? "—"}</td>
                      <td>{k?.participation ?? "—"}</td>
                      <td>
                        {k?.first_sample
                          ? `${k.first_on_time}/${k.first_sample}`
                          : "—"}
                      </td>
                      <td>
                        {k?.final_sample
                          ? `${k.final_on_time}/${k.final_sample}`
                          : "—"}
                      </td>
                      <td>{k?.median_hours?.toFixed(1) ?? "—"}</td>
                      <td>{k?.revision_rounds ?? "—"}</td>
                      <td>{k?.review_wait_hours?.toFixed(1) ?? "—"}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <OperationalSummary/>
      <p className="muted report-note">
        Beban kerja adalah snapshot saat ini. Jumlah partisipasi tiap anggota
        tidak dijumlahkan sebagai total organisasi. Revisi adalah konteks
        kolaborasi, tanpa skor penilaian.
      </p>
    </>
  );
}
