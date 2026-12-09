import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
const emails = (process.env.BOOTSTRAP_SUPER_ADMIN_EMAILS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (
  !process.argv.includes("--confirm-bootstrap") ||
  emails.length < 2 ||
  emails.some((e) => !e.includes("@"))
)
  throw Error(
    "Isi BOOTSTRAP_SUPER_ADMIN_EMAILS minimal dua alamat resmi lalu jalankan npm run bootstrap -- --confirm-bootstrap.",
  );
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);
const { data: department, error: deptError } = await admin
  .from("departments")
  .select("id")
  .eq("code", process.env.BOOTSTRAP_DEPARTMENT_CODE ?? "DCM")
  .single();
if (deptError || !department)
  throw Error(
    "Buat departemen resmi berkode DCM (atau BOOTSTRAP_DEPARTMENT_CODE) terlebih dahulu melalui SQL administrator.",
  );
const {
  data: { users },
} = await admin.auth.admin.listUsers({ perPage: 1000 });
for (const email of emails) {
  let id = users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  )?.id;
  if (!id) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/accept`,
    });
    if (error) throw error;
    id = data.user!.id;
  }
  const { error } = await admin
    .from("profiles")
    .upsert({
      id,
      email,
      full_name: email.split("@")[0],
      role: "super_admin",
      department_id: department.id,
      is_active: true,
    });
  if (error) throw error;
  await admin
    .from("audit_logs")
    .insert({
      actor_id: id,
      action: "explicit_bootstrap",
      entity_id: id,
      safe_payload: { trace: randomBytes(8).toString("hex") },
    });
  console.log("Profil super admin disiapkan:", email);
}
