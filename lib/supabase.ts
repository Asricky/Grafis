import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Profile } from "./domain";
export const configured = () =>
  !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
export async function db() {
  if (!configured())
    throw Error("Supabase belum dikonfigurasi. Ikuti docs/SETUP.md.");
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (items) => {
          try {
            items.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            /* RSC cookie refresh is handled by proxy. */
          }
        },
      },
    },
  );
}
export async function identity() {
  const client = await db();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user?.email_confirmed_at) return null;
  const { data } = await client
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .eq("is_active", true)
    .single();
  return data as Profile | null;
}
export async function requireProfile() {
  if (!configured()) redirect("/login");
  const profile = await identity();
  if (!profile) redirect("/login");
  return profile;
}
