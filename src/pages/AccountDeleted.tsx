import { LogIn, UserX } from "lucide-react";
import { useLogout } from "../lib/hooks";
import { useNightTheme } from "../lib/theme";
import { BrandMark } from "../components/AuthChrome";
import { Button } from "../components/ui";
import "../components/home.css";

/**
 * Shown instead of the sign-in screen when this device still holds a session for an account an
 * admin has deleted (the API answers 401 `account_deleted`). It stays on every visit until the
 * person moves on, which clears the old cookie.
 */
export default function AccountDeleted() {
  useNightTheme();
  const logout = useLogout();

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      <div aria-hidden className="hero-field inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+420px)]">
        <span />
        <span />
        <span />
      </div>
      <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+24px)] sm:px-0 lg:pt-10">
        <div className="flex min-h-12 items-center gap-3">
          <BrandMark size={44} />
          <p className="text-sm font-semibold">DCM Workspace</p>
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <span className="mx-auto inline-flex size-16 items-center justify-center rounded-[22px] bg-coral text-on-block animate-rise-in" aria-hidden>
            <UserX className="size-7" />
          </span>
          <h1 className="title-page mt-5 text-center animate-rise-in">Akun kamu sudah dihapus</h1>
          <p className="mx-auto mt-2 max-w-[38ch] text-center text-body text-ink-soft animate-fade-in">
            Admin DCM menghapus akun ini, jadi kamu tidak bisa lagi membuat request atau melihat jadwal divisi.
          </p>

          <div className="mt-6 rounded-card bg-raised p-4 shadow-raised ring-1 ring-line animate-rise-in [animation-delay:80ms] sm:p-5">
            <p className="text-sm text-ink-soft">Request yang pernah kamu kirim tetap tersimpan di tim DCM. Kalau menurutmu ini keliru, hubungi admin DCM.</p>
            <Button block className="mt-5" loading={logout.isPending} icon={<LogIn className="size-4" />} onClick={() => logout.mutate()}>
              Kembali ke halaman masuk
            </Button>
          </div>
          <p className="mx-auto mt-4 max-w-[36ch] text-center text-meta text-muted">Kamu bisa daftar lagi dengan akun baru, lalu menunggu persetujuan admin.</p>
        </div>
      </main>
    </div>
  );
}
