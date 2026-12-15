import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { BellRing, Send } from "lucide-react";
import type { User } from "../../shared/types";
import { ApiError, api } from "../lib/api";
import { useConfig } from "../lib/hooks";
import { usePwa } from "../lib/pwa";
import { disablePush, enablePush, syncPush, usePushState } from "../lib/push";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { Button, Card, SectionTitle, Switch } from "./ui";

/** What this account will hear about, in the words the prompt and Akun use. */
function whatYouGet(me: User): string[] {
  if (me.status === "pending") return ["Akunmu disetujui admin DCM."];
  if (me.role === "admin") {
    return [
      "Request baru dari divisi yang kamu pegang.",
      "Kamu ditugaskan ke sebuah request.",
      "PJ minta revisi atau menulis komentar.",
      "Pengingat pagi: konten yang tayang besok dan desain yang belum dikirim.",
    ];
  }
  return [
    "Brief kamu diterima, dikembalikan, atau ditolak.",
    "Hasil desain siap kamu cek, atau jadwal tayangnya berubah.",
    "Komentar baru dari tim DCM.",
    "Pengingat pagi kalau ada yang menunggu kamu.",
  ];
}

const askedKey = (id: string) => `dcm:push-asked:${id}`;
const ASK_AGAIN_MS = 7 * 24 * 3600_000;

function askedRecently(id: string): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(askedKey(id)) ?? 0) < ASK_AGAIN_MS;
  } catch {
    return false;
  }
}

function rememberAsked(id: string) {
  try {
    localStorage.setItem(askedKey(id), String(Date.now()));
  } catch {
    /* private mode: it may ask again next time */
  }
}

/**
 * Runs on every signed-in screen: keeps this device's notifications on the current account, routes
 * a tapped notification inside the open app, and asks once the app is installed.
 */
export function PushHost({ me }: { me: User }) {
  const key = useConfig().data?.pushKey ?? "";
  const navigate = useNavigate();
  const pwa = usePwa();

  useEffect(() => {
    if (key) void syncPush(key);
  }, [key, me.id]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const url = (e.data as { type?: string; url?: unknown } | null)?.type === "open" ? (e.data as { url: unknown }).url : null;
      // Same-origin paths only: "/requests/x", never "//elsewhere".
      if (typeof url === "string" && /^\/(?!\/)/.test(url)) navigate(url, { viewTransition: true });
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  return key && pwa.installed ? <PushPrompt me={me} pushKey={key} /> : null;
}

/** Asks once the app runs from the home screen, and again a week after "Nanti saja". */
function PushPrompt({ me, pushKey }: { me: User; pushKey: string }) {
  const { state, refresh } = usePushState(pushKey);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  useEffect(() => {
    if (state !== "off" || Notification.permission !== "default" || askedRecently(me.id)) return;
    // Let the tour or any other dialog finish first.
    let timer = window.setTimeout(function check() {
      if (document.querySelector("dialog[open]")) timer = window.setTimeout(check, 1500);
      else setOpen(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [state, me.id]);

  const later = () => {
    rememberAsked(me.id);
    setOpen(false);
  };

  const turnOn = async () => {
    setBusy(true);
    setError("");
    try {
      await enablePush(pushKey);
      rememberAsked(me.id);
      setOpen(false);
      toast("Notifikasi sudah aktif");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Notifikasi gagal dinyalakan. Coba lagi dari Akun.");
      if (Notification.permission === "denied") rememberAsked(me.id);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={later}
      title="Nyalakan notifikasi?"
      description="Biar kamu nggak perlu buka aplikasi terus untuk tahu kabar terbaru."
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={later} disabled={busy}>
            Nanti saja
          </Button>
          <Button className="flex-[2]" icon={<BellRing className="size-4" />} loading={busy} onClick={() => void turnOn()}>
            Nyalakan notifikasi
          </Button>
        </div>
      }
    >
      <p className="text-sm font-semibold">Kamu dapat kabar saat:</p>
      <ul className="mt-2 space-y-2">
        {whatYouGet(me).map((line) => (
          <li key={line} className="flex gap-2.5 text-sm text-ink-soft">
            <BellRing className="mt-0.5 size-4 shrink-0 text-orbit-deep" aria-hidden />
            {line}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-4 text-meta font-medium text-coral animate-fade-in">
          {error}
        </p>
      )}
    </Sheet>
  );
}

/** The switch in Akun, with what to do when this device can't turn notifications on. */
export function NotificationsCard({ me }: { me: User }) {
  const key = useConfig().data?.pushKey ?? "";
  const { state, refresh } = usePushState(key);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const toast = useToast();
  if (!key || state === "loading") return null;

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) await enablePush(key);
      else await disablePush();
      toast(on ? "Notifikasi sudah aktif" : "Notifikasi dimatikan di perangkat ini");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Notifikasi gagal diubah. Coba lagi.", "error");
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (!sub) throw new ApiError(0, "Nyalakan notifikasinya dulu.");
      await api("/push/test", { body: { endpoint: sub.endpoint } });
      toast("Notifikasi uji terkirim");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Notifikasi uji gagal dikirim.", "error");
      void refresh();
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="p-5">
      <SectionTitle title="Notifikasi" className="mb-2" />
      {state === "needs-install" ? (
        <p className="text-sm text-muted">Di iPhone, notifikasi hanya jalan dari aplikasi yang terpasang. Pasang dulu lewat tombol Bagikan lalu &quot;Tambah ke Layar Utama&quot;, buka dari sana, lalu nyalakan di sini.</p>
      ) : state === "unsupported" ? (
        <p className="text-sm text-muted">Browser ini belum bisa menerima notifikasi. Coba buka DCM Workspace dari Chrome, Edge, atau Safari terbaru.</p>
      ) : state === "denied" ? (
        <p className="text-sm text-muted">Izin notifikasi untuk DCM Workspace diblokir di perangkat ini. Izinkan dari pengaturan browser atau HP, lalu kembali ke sini.</p>
      ) : (
        <>
          <Switch checked={state === "on"} onChange={(v) => void toggle(v)} disabled={busy} label="Notifikasi di perangkat ini" className="-ml-1" />
          <ul className="mt-2 space-y-1 text-meta text-muted">
            {whatYouGet(me).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {state === "on" && (
            <Button variant="secondary" size="sm" className="mt-4" icon={<Send className="size-3.5" />} loading={testing} onClick={() => void test()}>
              Kirim notifikasi uji
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
