import Shell from "@/components/shell";
import { db, requireProfile } from "@/lib/supabase";
export const dynamic = "force-dynamic";
export default async function Workspace({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireProfile();
  const client = await db();
  const { count } = await client
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return (
    <Shell
      profile={profile}
      unread={count ?? 0}
      demo={process.env.GRAFIS_DEMO_SEED === "true"}
    >
      {children}
    </Shell>
  );
}
