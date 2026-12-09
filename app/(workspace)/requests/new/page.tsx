import { db, requireProfile } from "@/lib/supabase";
import { redirect } from "next/navigation";
export default async function NewRequest({
  searchParams,
}: {
  searchParams: Promise<{ previous?: string }>;
}) {
  await requireProfile();
  const { previous } = await searchParams;
  return (
    <div className="form-width">
      <span className="eyebrow">CONTENT REQUEST</span>
      <h1>Mulai request baru</h1>
      <p className="muted">
        Siapkan copywriting, referensi, dan jadwal desain yang kamu butuhkan.
      </p>
      <form
        action={async () => {
          "use server";
          await requireProfile();
          const client = await db();
          const { data, error } = await client.rpc("grafis_command", {
            action: "create",
            payload: { previous_request_id: previous ?? null },
          });
          if (error) throw Error(error.message);
          redirect(`/requests/${data.id}/edit`);
        }}
      >
        <button className="primary">Buat draft</button>
      </form>
    </div>
  );
}
