import { createClient } from "@supabase/supabase-js";
import { db, identity, configured } from "@/lib/supabase";
import { z } from "zod";
import { sameOrigin } from "@/lib/security";
export async function POST(request: Request) {
  if (!configured() || (await identity())?.role !== "super_admin")
    return Response.json({ error: "Akses ditolak." }, { status: 403 });
  if (!sameOrigin(request))
    return Response.json({ error: "Origin ditolak." }, { status: 403 });
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!key)
    return Response.json(
      { error: "Kunci undangan belum dikonfigurasi." },
      { status: 503 },
    );
  const form = await request.formData();
  const parsed = z
    .object({
      email: z.email(),
      full_name: z.string().trim().min(1).max(100),
      role: z.enum(["requester", "dcm_admin", "super_admin"]),
      department_id: z.uuid(),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return Response.json(
      { error: "Data undangan tidak valid." },
      { status: 400 },
    );
  const input = parsed.data;
  const client = await db();
  const { data: dept } = await client
    .from("departments")
    .select("id")
    .eq("id", input.department_id)
    .eq("is_active", true)
    .single();
  if (!dept)
    return Response.json({ error: "Departemen tidak aktif." }, { status: 400 });
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.auth.admin.inviteUserByEmail(
    input.email,
    { redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/accept` },
  );
  if (error || !data.user)
    return Response.json(
      {
        error:
          "Undangan gagal. Periksa konfigurasi email atau akun yang sudah terdaftar.",
      },
      { status: 400 },
    );
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: data.user.id, ...input, is_active: true });
  if (profileError)
    return Response.json(
      {
        error:
          "Profil belum terbentuk. Akun tidak memperoleh akses; periksa log administrator.",
      },
      { status: 500 },
    );
  await admin.from("audit_logs").insert({
    actor_id: (await identity())!.id,
    action: "invite",
    entity_id: data.user.id,
    safe_payload: { role: input.role, department_id: input.department_id },
  });
  return Response.json({ ok: true });
}
