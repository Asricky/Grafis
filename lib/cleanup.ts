import "server-only";
import { createClient } from "@supabase/supabase-js";
export async function cleanupDraft(requestId: string) {
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!key) return false;
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false },
  });
  const { data: jobs, error } = await client
    .from("asset_cleanup_jobs")
    .select("*")
    .eq("request_id", requestId)
    .neq("status", "done");
  if (error) return false;
  let ok = true;
  for (const j of jobs ?? []) {
    const { data: historic, error: historyError } = await client
      .from("brief_revision_assets")
      .select("asset_id")
      .eq("asset_id", j.asset_id)
      .limit(1);
    const { data: versions, error: versionsError } = await client
      .from("version_assets")
      .select("asset_id")
      .eq("asset_id", j.asset_id)
      .limit(1);
    const { data: r, error: requestError } = await client
      .from("requests")
      .select("deleted_at")
      .eq("id", requestId)
      .single();
    if (
      historyError ||
      versionsError ||
      requestError ||
      !r?.deleted_at ||
      historic?.length ||
      versions?.length ||
      !j.object_path.startsWith(requestId + "/")
    ) {
      ok = false;
      continue;
    }
    const { error: removeError } = await client.storage
      .from("grafis-private")
      .remove([j.object_path]);
    const { error: updateError } = await client
      .from("asset_cleanup_jobs")
      .update({
        status: removeError ? "failed" : "done",
        attempts: j.attempts + 1,
        last_error: removeError
          ? "Storage cleanup failed; retry required"
          : null,
      })
      .eq("id", j.id);
    if (removeError || updateError) ok = false;
  }
  return ok;
}
