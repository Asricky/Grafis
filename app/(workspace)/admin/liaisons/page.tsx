import { notFound } from "next/navigation";
import { db, requireProfile } from "@/lib/supabase";
import { teamData } from "@/lib/queries";
import { LiaisonEditor } from "@/components/eskalasi-settings";
export default async function Liaisons() {
  if ((await requireProfile()).role !== "super_admin") notFound();
  const client = await db();
  const [{ data: departments }, { data: liaisons }, team] = await Promise.all([
    client.from("departments").select("id,name"),
    client.from("department_liaisons").select("*").is("effective_to", null),
    teamData(),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Liaison Departemen</h1>
          <p className="muted">
            Koordinator default untuk pengajuan baru; tanpa tambahan hak
            produksi.
          </p>
        </div>
      </div>
      <div className="metadata-grid">
        {liaisons?.map((l) => (
          <div key={l.id}>
            <strong>
              {departments?.find((d) => d.id === l.department_id)?.name}
            </strong>
            <p>{team.members.find((m) => m.id === l.member_id)?.full_name}</p>
          </div>
        ))}
      </div>
      <section className="form-section">
        <LiaisonEditor departments={departments ?? []} members={team.members} />
      </section>
    </>
  );
}
