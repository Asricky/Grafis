import { useEffect, useEffectEvent, useRef, useState, type ComponentType } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ClipboardList, FlaskConical, Palette, ScanEye, Send } from "lucide-react";
import { DEFAULT_ORG } from "../../shared/constants";
import { fieldErrors, signInSchema, signUpSchema } from "../../shared/schemas";
import { api, ApiError } from "../lib/api";
import { keys, useConfig } from "../lib/hooks";
import { rememberSignedIn, useNightTheme } from "../lib/theme";
import { BrandMark } from "../components/AuthChrome";
import { AuthMotion } from "../components/AuthMotion";
import "../components/home.css";
import { useMediaQuery } from "../lib/media";
import { Button, cx, Notice, PasswordField, Segmented, SelectField, Spinner, TextField } from "../components/ui";

interface GoogleId {
  initialize(opts: Record<string, unknown>): void;
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
  disableAutoSelect(): void;
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gisPromise: Promise<GoogleId> | null = null;
function loadGis(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error("gis")));
    s.onerror = () => {
      gisPromise = null;
      reject(new Error("gis"));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** After a successful sign-in: forget anything cached for a previous account, then load the session. */
async function enterApp(qc: ReturnType<typeof useQueryClient>) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "config" && q.queryKey[0] !== "bootstrap" });
  await qc.resetQueries({ queryKey: keys.bootstrap });
}

/**
 * Google's own button: a second way in for everyone. A new Google account becomes a PJ and
 * then picks its name and division on the next screen (Onboarding). Google Identity Services
 * only hands out an ID token through its rendered button, so it is used as it is.
 */
function GoogleButton({ clientId, text, onError }: { clientId: string; text: string; onError: (m: string) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const [gis, setGis] = useState<GoogleId | null>(null);
  const [signing, setSigning] = useState(false);

  const signIn = useEffectEvent(async (credential: string) => {
    setSigning(true);
    try {
      await api("/auth/google", { body: { credential } });
      await enterApp(qc);
    } catch (e) {
      setSigning(false);
      onError(e instanceof ApiError ? e.message : "Login gagal. Coba lagi.");
    }
  });
  const failed = useEffectEvent(() => onError("Tombol Google gagal dimuat. Periksa koneksi lalu muat ulang halaman."));

  useEffect(() => {
    let alive = true;
    loadGis()
      .then((g) => {
        if (!alive) return;
        g.initialize({
          client_id: clientId,
          ux_mode: "popup",
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: (res: { credential?: string }) => {
            if (res.credential) void signIn(res.credential);
          },
        });
        setGis(g);
      })
      .catch(() => alive && failed());
    return () => {
      alive = false;
    };
  }, [clientId]);

  // Re-render Google's button when the wording changes between "Masuk" and "Daftar".
  useEffect(() => {
    const el = slot.current;
    if (!gis || !el) return;
    el.replaceChildren();
    const width = Math.round(Math.min(340, (el.parentElement?.clientWidth ?? 328) - 8));
    gis.renderButton(el, { theme: "outline", size: "large", shape: "pill", text, logo_alignment: "left", width, locale: "id" });
  }, [gis, text]);

  const waiting = !gis || signing;
  return (
    <div className="relative flex h-[48px] w-full max-w-[352px] items-center justify-center">
      {/* Google's frame is a light page. Under the night theme's dark color-scheme Chrome would paint it opaque white; matching its scheme keeps it transparent. */}
      <div ref={slot} className={cx("flex justify-center transition-opacity duration-200 [color-scheme:light]", waiting && "pointer-events-none opacity-0")} />
      {waiting && (
        <span className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-semibold text-ink-soft" role="status">
          <Spinner className="size-4" />
          {signing ? "Memeriksa akun Google" : "Menyiapkan tombol Google"}
        </span>
      )}
    </div>
  );
}

function DevLogin({ onError }: { onError: (m: string) => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"requester" | "admin">("requester");
  const [busy, setBusy] = useState<"form" | "demo" | "new" | null>(null);
  const signIn = async (body: Record<string, string>, which: "form" | "demo" | "new") => {
    setBusy(which);
    try {
      await api("/auth/dev", { body });
      await enterApp(qc);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Login gagal.");
      setBusy(null);
    }
  };
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button variant="secondary" block loading={busy === "demo"} disabled={!!busy} onClick={() => void signIn({ demo: "pj" }, "demo")}>
            Masuk sebagai PJ contoh
          </Button>
          <Button
            variant="secondary"
            block
            loading={busy === "new"}
            disabled={!!busy}
            onClick={() => void signIn({ email: `pj.baru.${Date.now().toString(36)}@dcm.test`, role: "requester" }, "new")}
          >
            Coba sebagai PJ baru
          </Button>
        </div>
        <p className="text-label text-muted">PJ contoh sudah punya divisi dan enam request. PJ baru mulai dari isi profil, lalu tur aplikasi.</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn({ email, name, role }, "form");
        }}
      >
        <Segmented
          label="Peran"
          value={role}
          onChange={setRole}
          options={[
            { value: "requester", label: "PJ" },
            { value: "admin", label: "Admin DCM" },
          ]}
        />
        <TextField label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@contoh.com" />
        <TextField label="Nama" optional value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama tampilan" />
        <Button type="submit" variant="secondary" block loading={busy === "form"} disabled={!!busy && busy !== "form"}>
          Masuk mode lokal
        </Button>
      </form>
    </div>
  );
}

type Mode = "masuk" | "daftar";

const COPY: Record<Mode, { title: string; lead: string; submit: string }> = {
  masuk: {
    title: "Masuk",
    lead: "Kirim brief desain ke tim DCM dan pantau statusnya dari sini.",
    submit: "Masuk",
  },
  daftar: {
    title: "Daftar",
    lead: "Isi nama, divisi, dan kata sandi, atau daftar dengan Google. Kamu bisa langsung kirim request. Request divisimu terbuka setelah admin DCM menyetujui akunmu.",
    submit: "Buat akun",
  },
};

/** Sign in with a name and password, or sign up with a name, a division and a password. */
function AccountForm({ mode, departments, onModeChange }: { mode: Mode; departments: string[]; onModeChange: (m: Mode) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = mode === "daftar" ? { name, department, password } : { name, password };
    const parsed = (mode === "daftar" ? signUpSchema : signInSchema).safeParse(input);
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    setErrors(errs);
    if (!parsed.success) return;
    setBusy(true);
    try {
      await api(mode === "daftar" ? "/auth/signup" : "/auth/password", { body: parsed.data });
      await enterApp(qc);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) setErrors({ ...(err.data.fields ?? {}), ...(err.data.fields ? {} : { _form: err.message }) });
      else setErrors({ _form: "Belum bisa terhubung. Periksa koneksi lalu coba lagi." });
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Segmented
        label="Masuk atau daftar"
        value={mode}
        onChange={(m) => {
          setErrors({});
          onModeChange(m);
        }}
        options={[
          { value: "masuk", label: "Masuk" },
          { value: "daftar", label: "Daftar" },
        ]}
      />
      <TextField
        label="Nama"
        autoComplete="username"
        autoCapitalize="words"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={errors.name}
        hint={mode === "daftar" ? "Nama ini kamu pakai untuk masuk nanti." : undefined}
      />
      {mode === "daftar" && (
        <SelectField
          required
          label="Divisi"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          options={departments.map((d) => ({ value: d, label: d }))}
          placeholder={departments.length ? "Pilih divisi" : "Daftar divisi belum bisa dimuat"}
          error={errors.department}
        />
      )}
      <PasswordField
        label="Kata sandi"
        value={password}
        onChange={setPassword}
        error={errors.password}
        hint={mode === "daftar" ? "Minimal 8 karakter." : undefined}
        autoComplete={mode === "daftar" ? "new-password" : "current-password"}
      />
      {errors._form && (
        <Notice tone="coral" title={mode === "daftar" ? "Akun belum dibuat" : "Belum bisa masuk"}>
          {errors._form}
        </Notice>
      )}
      <Button type="submit" size="lg" block loading={busy} iconRight={<ArrowRight className="size-4" aria-hidden />}>
        {copy.submit}
      </Button>
      {mode === "masuk" && <p className="text-center text-meta text-muted">Lupa kata sandi? Minta admin DCM mengatur ulang di menu Pengguna.</p>}
    </form>
  );
}

/** The real path of every request. Shown beside the form on wide screens. */
const STAGES: Array<{ name: string; body: string; icon: ComponentType<{ className?: string }>; tint: string }> = [
  { name: "Brief", body: "Kamu isi jenis konten, jadwal, dan isi desain, lalu kirim.", icon: ClipboardList, tint: "bg-block-mint" },
  { name: "Desain", body: "PIC konten mengecek brief, lalu desainer DCM mengerjakan.", icon: Palette, tint: "bg-block-sky" },
  { name: "Review", body: "Kamu cek hasilnya, lalu setujui atau minta revisi.", icon: ScanEye, tint: "bg-block-amber" },
  { name: "Tayang", body: "Tim sosmed mengunggah konten sesuai jadwal.", icon: Send, tint: "bg-block-mint" },
];

/** Home's colour field: mint and blue glows that drift behind the top of the screen. */
function Field({ className }: { className: string }) {
  return (
    <div aria-hidden className={cx("hero-field", className)}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** Wide screens: a rounded panel on the colour field with the loop and the four stages it acts out. */
function FlowPanel() {
  return (
    <aside aria-labelledby="alur-title" className="sticky top-3 h-[calc(100dvh-24px)] min-h-[640px]">
      <div className="relative isolate flex h-full flex-col justify-center overflow-hidden rounded-sheet bg-surface px-10 py-10 ring-1 ring-line xl:px-14">
        <Field className="inset-0" />
        <div className="mx-auto flex w-full max-w-[540px] flex-col items-center text-center">
          <h2 id="alur-title" className="title-page animate-rise-in">
            Alur setiap request
          </h2>
          <p className="mt-2 max-w-[44ch] text-body text-ink-soft animate-rise-in [animation-delay:60ms]">Kamu dan tim DCM melihat status yang sama, dari brief sampai tayang.</p>
          <AuthMotion className="mt-7 w-full max-w-[min(360px,40dvh)] animate-rise-in [animation-delay:120ms]" />
          <ol className="mt-7 grid w-full grid-cols-2 gap-2.5 text-left">
            {STAGES.map((s, i) => {
              const Icon = s.icon;
              return (
                <li
                  key={s.name}
                  className="flex gap-3 rounded-tile bg-raised/70 p-3 ring-1 ring-line backdrop-blur animate-rise-in"
                  style={{ animationDelay: `${180 + i * 60}ms` }}
                >
                  <span className={cx("inline-flex size-10 shrink-0 items-center justify-center rounded-full text-on-block", s.tint)} aria-hidden>
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[18px] leading-5 font-semibold uppercase">
                      <span className="font-mono text-label font-medium text-muted">{i + 1}</span> {s.name}
                    </span>
                    <span className="mt-1 block text-meta leading-[18px] text-ink-soft">{s.body}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </aside>
  );
}

export default function Login() {
  useNightTheme();
  const config = useConfig();
  const [mode, setMode] = useState<Mode>("masuk");
  // The config is cached for the whole visit; if the division list came back empty (the database
  // was busy), ask again when someone opens Daftar instead of leaving the dropdown empty.
  const noDivisions = !!config.data && config.data.storeReady && config.data.departments.length === 0;
  const refetchConfig = config.refetch;
  useEffect(() => {
    if (mode === "daftar" && noDivisions) void refetchConfig();
  }, [mode, noDivisions, refetchConfig]);
  const [googleError, setGoogleError] = useState("");
  const c = config.data;
  const copy = COPY[mode];
  // One video element: beside the form from lg up, above the title on a phone.
  const wide = useMediaQuery("(min-width: 1024px)");

  useEffect(() => rememberSignedIn(false), []);

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-3 lg:p-3">
      <section className="relative flex min-h-dvh flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+24px)] sm:px-8 lg:min-h-[calc(100dvh-24px)] lg:px-6 lg:pt-5 lg:pb-6">
        {/* On a phone the colour field sits behind the top, as on every page inside the app. */}
        <Field className="inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+440px)] lg:hidden" />
        <header className="flex items-center gap-2.5">
          <BrandMark size={44} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">DCM Workspace</span>
            <span className="block truncate text-label text-ink-soft">{DEFAULT_ORG.name}</span>
          </span>
        </header>

        <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-8">
          {!wide && <AuthMotion className="mx-auto mb-6 w-[min(200px,28dvh)] animate-rise-in" />}
          <h1 key={mode} className="title-page text-center animate-rise-in">
            {copy.title}
          </h1>
          <p key={`${mode}-lead`} className="mx-auto mt-2 max-w-[40ch] text-center text-body text-ink-soft animate-fade-in">
            {copy.lead}
          </p>

          <div className="mt-6 rounded-card bg-raised p-4 shadow-raised ring-1 ring-line animate-rise-in [animation-delay:80ms] sm:p-5">
            {config.isPending ? (
              <div className="flex h-[200px] items-center justify-center" role="status">
                <Spinner />
              </div>
            ) : (
              <AccountForm mode={mode} onModeChange={setMode} departments={c?.departments ?? []} />
            )}

            {c?.googleClientId && (
              <div className="mt-5 animate-fade-in [animation-delay:120ms]">
                <div className="mb-4 flex items-center gap-3 text-meta text-muted" aria-hidden>
                  <span className="h-px flex-1 bg-line" />
                  atau
                  <span className="h-px flex-1 bg-line" />
                </div>
                <div className="flex flex-col items-center gap-3">
                  <GoogleButton clientId={c.googleClientId} text={mode === "daftar" ? "signup_with" : "signin_with"} onError={setGoogleError} />
                  {mode === "daftar" && <p className="text-center text-meta text-muted">Setelah itu kamu mengisi nama dan memilih divisi.</p>}
                  {googleError && (
                    <Notice tone="coral" title={mode === "daftar" ? "Akun belum dibuat" : "Belum bisa masuk"} className="w-full text-left">
                      {googleError}
                    </Notice>
                  )}
                </div>
              </div>
            )}
          </div>

          {c?.devLogin && (
            <details className="group mt-3 rounded-card bg-surface ring-1 ring-line">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-card px-4 text-sm font-semibold text-ink-soft">
                <FlaskConical className="size-4 text-orbit" aria-hidden />
                Login lokal untuk pengujian
              </summary>
              <div className="px-4 pb-4">
                <p className="mb-4 text-meta text-muted">Hanya muncul di localhost. Server menolak login ini di domain lain.</p>
                <DevLogin onError={setGoogleError} />
              </div>
            </details>
          )}
        </main>
      </section>
      {wide && <FlowPanel />}
    </div>
  );
}
