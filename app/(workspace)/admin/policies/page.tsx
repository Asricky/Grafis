import Link from "next/link";
import { notFound } from "next/navigation";
import { db, requireProfile } from "@/lib/supabase";
import { PolicyEditor } from "@/components/eskalasi-settings";
import type { PolicyConfig } from "@/lib/eskalasi";
export default async function Policies({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  if ((await requireProfile()).role !== "super_admin") notFound();
  const q = await searchParams;
  const client = await db();
  const { data } = await client
    .from("request_policy_versions")
    .select("*")
    .order("version_no", { ascending: false });
  const selected = data?.find((p) => p.id === q.id) ?? data?.[0];
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Kebijakan Request</h1>
          <p className="muted">
            Versi historis, peringatan dan aktivasi aturan yang terkonfirmasi.
          </p>
        </div>
      </div>
      <div className="inline-actions">
        {data?.map((p) => (
          <Link
            key={p.id}
            className="button"
            href={`/admin/policies?id=${p.id}`}
          >
            V{p.version_no} · {p.published_at ? "Terbit" : "Draft"}
          </Link>
        ))}
      </div>
      {selected && (
        <PolicyEditor
          key={selected.id}
          policy={{ ...selected, config: selected.config as PolicyConfig }}
        />
      )}
    </>
  );
}
