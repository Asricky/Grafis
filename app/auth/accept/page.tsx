"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";
import Link from "next/link";
export default function AcceptInvite() {
  const [message, setMessage] = useState("Memverifikasi undangan…");
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    history.replaceState({}, "", location.pathname);
    if (!access_token || !refresh_token) {
      setMessage(
        "Undangan tidak valid atau sudah kedaluwarsa. Minta undangan baru kepada super admin.",
      );
      return;
    }
    const client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
    void client.auth
      .setSession({ access_token, refresh_token })
      .then(({ error }) => {
        if (error) setMessage("Undangan tidak dapat diverifikasi.");
        else location.replace("/profile");
      });
  }, []);
  return (
    <main className="empty-state">
      <h1>Aktivasi akun GRAFIS</h1>
      <p role="status">{message}</p>
      <Link href="/login">Kembali ke login</Link>
    </main>
  );
}
