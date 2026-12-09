import { db } from "@/lib/supabase";
export default async function OperationalSummary() {
  const client = await db();
  const { data, error } = await client.rpc("operational_workload");
  if (error) throw Error(error.message);
  const rows = (data ?? []) as {
    member_id: string;
    name: string;
    coordinator: number;
    publisher: number;
    published: number | null;
  }[];
  return (
    <section className="form-section">
      <h2>Tanggung jawab operasional</h2>
      <p className="muted">
        Snapshot saat ini. PJ Content/Sosmed terpisah dari kredit KPI desain.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Anggota</th>
              <th>PJ Content aktif</th>
              <th>Publikasi menunggu</th>
              <th>Catatan publikasi manual</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.member_id}>
                <td>{r.name}</td>
                <td>{r.coordinator}</td>
                <td>{r.publisher}</td>
                <td>{r.published ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
