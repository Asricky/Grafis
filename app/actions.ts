"use server";
import { db, identity, requireProfile } from "@/lib/supabase";
import { briefSchema } from "@/lib/domain";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cleanupDraft } from "@/lib/cleanup";

export async function login(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const client = await db();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error)
    return { error: "Email atau kata sandi salah, atau akun belum diundang." };
  const profile = await identity();
  if (!profile) {
    await client.auth.signOut();
    return { error: "Akun belum diizinkan atau sedang nonaktif." };
  }
  redirect(
    profile.role === "requester"
      ? "/requests"
      : profile.role === "super_admin"
        ? "/admin/overview"
        : "/dcm/dashboard",
  );
}
export async function logout() {
  const client = await db();
  await client.auth.signOut();
  redirect("/login");
}
export async function command(
  action: string,
  payload: Record<string, unknown>,
) {
  await requireProfile();
  if (["save", "submit"].includes(action)) {
    const parsed = briefSchema.safeParse(payload.brief);
    if (!parsed.success)
      return { error: parsed.error.issues.map((x) => x.message).join(" ") };
    payload = { ...payload, brief: parsed.data };
  }
  const client = await db();
  const { data, error } = await client.rpc("grafis_command", {
    action,
    payload,
  });
  if (error) return { error: error.message };
  const cleanupOk =
    action !== "delete_draft" || (await cleanupDraft(String(data.id)));
  revalidatePath("/", "layout");
  return {
    data,
    warning: cleanupOk
      ? undefined
      : "Draft dihapus. Pembersihan file tertunda dan dapat dicoba ulang oleh super admin.",
  };
}
export async function adminCommand(
  action: string,
  payload: Record<string, unknown>,
) {
  const p = await requireProfile();
  if (p.role !== "super_admin") return { error: "Akses ditolak." };
  const client = await db();
  const { error } = await client.rpc("admin_command", { action, payload });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
export async function markNotifications() {
  await requireProfile();
  const client = await db();
  await client.rpc("read_notifications");
  revalidatePath("/notifications");
}
export async function retryDraftCleanup(requestId: string) {
  const p = await requireProfile();
  if (p.role !== "super_admin") return { error: "Akses ditolak." };
  const ok = await cleanupDraft(requestId);
  revalidatePath("/admin/settings");
  return ok
    ? { ok: true }
    : { error: "Pembersihan belum berhasil; pekerjaan tetap tersimpan." };
}
export async function previewPolicy(requestId: string, brief: unknown) {
  await requireProfile();
  const parsed = briefSchema.safeParse(brief);
  if (!parsed.success)
    return { error: "Lengkapi format brief sebelum preview." };
  const client = await db();
  const { data, error } = await client.rpc("policy_issues", {
    rid: requestId,
    b: parsed.data,
    phase: "submit",
  });
  return error ? { error: error.message } : { data };
}
export async function eskalasiAdmin(
  action: string,
  payload: Record<string, unknown>,
) {
  const p = await requireProfile();
  if (p.role !== "super_admin") return { error: "Akses ditolak." };
  const client = await db();
  const { data, error } = await client.rpc("eskalasi_admin", {
    action,
    payload,
  });
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { data };
}
export async function passwordChange(form: FormData) {
  await requireProfile();
  const password = String(form.get("password"));
  if (password.length < 12) return { error: "Gunakan minimal 12 karakter." };
  const client = await db();
  const { error } = await client.auth.updateUser({ password });
  return error ? { error: error.message } : { ok: true };
}
