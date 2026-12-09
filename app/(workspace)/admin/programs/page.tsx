import { notFound } from "next/navigation";
import { db, requireProfile } from "@/lib/supabase";
import { ProgramEditor } from "@/components/eskalasi-settings";
import type { Program } from "@/lib/eskalasi";
export default async function Programs() {
  if ((await requireProfile()).role !== "super_admin") notFound();
  const client = await db();
  const [{ data: programs }, { data: departments }] = await Promise.all([
    client.from("work_programs").select("*").order("name"),
    client.from("departments").select("id,name"),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Program Kerja</h1>
          <p className="muted">
            Katalog per departemen; tidak membuat request atau jadwal otomatis.
          </p>
        </div>
      </div>
      <details>
        <summary>Tambah proker</summary>
        <ProgramEditor departments={departments ?? []} />
      </details>
      {programs?.map((p) => (
        <details className="admin-row" key={p.id}>
          <summary>
            {p.name} · {p.is_active ? "Aktif" : "Nonaktif"}
          </summary>
          <ProgramEditor
            program={p as Program}
            departments={departments ?? []}
          />
        </details>
      ))}
      {!programs?.length && (
        <p className="empty-state">
          Belum ada proker. Tambahkan hanya katalog yang telah disetujui.
        </p>
      )}
    </>
  );
}
