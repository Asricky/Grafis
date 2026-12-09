import { db, identity, configured } from "@/lib/supabase";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!configured() || !(await identity()))
    return new Response("Akses ditolak", { status: 401 });
  const { id } = await params;
  const client = await db();
  const { data: a } = await client
    .from("assets")
    .select("*")
    .eq("id", id)
    .eq("ready", true)
    .single();
  if (!a) return new Response("File tidak ditemukan", { status: 404 });
  if (a.drive_url) return Response.redirect(a.drive_url, 303);
  const { data, error } = await client.storage
    .from("grafis-private")
    .createSignedUrl(
      a.private_object_path,
      60,
      a.mime_type === "application/pdf" ? { download: a.filename } : undefined,
    );
  if (error || !data)
    return new Response("Preview tidak tersedia", { status: 404 });
  return new Response(null, {
    status: 303,
    headers: { Location: data.signedUrl, "Cache-Control": "private, no-store" },
  });
}
