import { Hourglass, LogOut, RefreshCw } from "lucide-react";
import type { Bootstrap } from "../../shared/types";
import { useBootstrap } from "../lib/hooks";
import { useSignOut } from "../components/SignOut";
import { useNightTheme } from "../lib/theme";
import { Avatar, Button, Pill } from "../components/ui";
import { PushHost } from "../components/PushPrompt";
import "../components/home.css";

/** How often the screen asks again whether an admin has approved the account. */
const POLL_MS = 30_000;

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

/**
 * What a PJ sees between sign-up and an admin's approval, in place of the app. The API refuses
 * them the request routes until then (`approved` in server/app.ts). The screen checks again on
 * its own, so approval opens the app without a reload.
 */
export default function AwaitingApproval({ boot }: { boot: Bootstrap }) {
  useNightTheme();
  const { me } = boot;
  const check = useBootstrap(true, POLL_MS);
  const { signOut } = useSignOut();

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      <div aria-hidden className="hero-field inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+420px)]">
        <span />
        <span />
        <span />
      </div>
      <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+24px)] sm:px-0 lg:pt-10">
        <div className="flex min-h-12 items-center gap-3">
          <Avatar name={me.name || me.email} src={me.avatarUrl} size={44} />
          <div className="min-w-0">
            <p className="font-mono text-label text-muted">PJ divisi</p>
            <p className="truncate text-sm font-semibold">{me.name || me.email}</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <span className="mx-auto inline-flex size-16 items-center justify-center rounded-[22px] bg-block-amber text-on-block animate-rise-in" aria-hidden>
            <Hourglass className="size-7" />
          </span>
          <h1 className="title-page mt-5 text-center animate-rise-in">Menunggu persetujuan</h1>
          <p className="mx-auto mt-2 max-w-[38ch] text-center text-body text-ink-soft animate-fade-in">
            Akun kamu sudah terdaftar. Setelah admin DCM menyetujuinya, kamu bisa membuat request dan melihat jadwal divisi.
          </p>

          <div className="mt-6 rounded-card bg-raised p-4 shadow-raised ring-1 ring-line animate-rise-in [animation-delay:80ms] sm:p-5">
            <dl className="divide-y divide-line">
              <div className="flex items-center justify-between gap-4 pb-3">
                <dt className="text-meta text-muted">Nama</dt>
                <dd className="min-w-0 truncate text-sm font-semibold">{me.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-meta text-muted">Divisi</dt>
                <dd className="min-w-0 truncate text-sm font-semibold">{me.department || "Belum dipilih"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 pt-3">
                <dt className="text-meta text-muted">Status</dt>
                <dd>
                  <Pill tone="amber">Menunggu persetujuan</Pill>
                </dd>
              </div>
            </dl>
            <Button
              variant="secondary"
              block
              className="mt-5"
              loading={check.isFetching}
              icon={<RefreshCw className="size-4" />}
              onClick={() => void check.refetch()}
            >
              Cek lagi
            </Button>
            <p className="mt-3 text-center text-label text-muted" aria-live="polite">
              {check.dataUpdatedAt ? `Terakhir dicek ${timeOf(check.dataUpdatedAt)}. ` : ""}Halaman ini terbuka sendiri begitu akunmu disetujui.
            </p>
          </div>
          <p className="mx-auto mt-4 max-w-[36ch] text-center text-meta text-muted">Sudah lebih dari sehari? Kabari admin DCM.</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="press mx-auto mt-2 flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted hover:bg-surface hover:text-ink"
          >
            <LogOut className="size-4" aria-hidden />
            Keluar dan ganti akun
          </button>
        </div>
      </main>
      <PushHost me={me} />
    </div>
  );
}
