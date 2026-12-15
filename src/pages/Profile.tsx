import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronRight, Download, ExternalLink, FileUp, KeyRound, LogOut, MessageCircle, Moon, RotateCcw, Settings, Share, Smartphone, Sparkles, Sun, Users } from "lucide-react";
import { ROLE_LABEL, TEAM_ROLE_LABEL } from "../../shared/constants";
import { fieldErrors, passwordChangeSchema, profileSchema } from "../../shared/schemas";
import { useSession } from "../app/session";
import { ApiError } from "../lib/api";
import { useChangePassword, useHasPassword, useUpdateProfile } from "../lib/hooks";
import { promptInstall, usePwa } from "../lib/pwa";
import { setTheme, useTheme } from "../lib/theme";
import { startTour } from "../lib/tour";
import { useSignOut } from "../components/SignOut";
import { TopBar } from "../components/TopBar";
import { useToast } from "../components/Toast";
import { NotificationsCard } from "../components/PushPrompt";
import { Avatar, Button, Card, Pill, SectionTitle, Segmented, SelectField, Skeleton, TextField } from "../components/ui";

const ROW = "press flex min-h-14 items-center gap-3 rounded-tile px-3 text-body font-semibold transition-colors duration-200 hover:bg-surface-hover";

function InstallCard() {
  const pwa = usePwa();
  if (pwa.installed) {
    return (
      <Card className="flex items-center gap-3 p-5">
        <Smartphone className="size-5 text-mint" aria-hidden />
        <p className="text-sm font-semibold">Aplikasi sudah terpasang di perangkat ini.</p>
      </Card>
    );
  }
  return (
    <Card className="p-5">
      <SectionTitle title="Pasang aplikasi" className="mb-2" />
      <p className="text-sm text-muted">Buka DCM Workspace dari layar utama atau taskbar seperti aplikasi biasa, tanpa mengetik alamat.</p>
      {pwa.canInstall ? (
        <Button className="mt-4" icon={<Download className="size-4" />} onClick={() => void promptInstall()}>
          Pasang aplikasi
        </Button>
      ) : pwa.isIos ? (
        <ol className="mt-4 space-y-2 text-sm text-ink-soft">
          <li className="flex items-center gap-2">
            <span className="inline-flex size-6 items-center justify-center rounded-tag bg-ice text-label font-bold text-orbit-deep">1</span>
            Ketuk tombol <Share className="inline size-4" aria-label="Bagikan" /> di Safari.
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-flex size-6 items-center justify-center rounded-tag bg-ice text-label font-bold text-orbit-deep">2</span>
            Pilih &quot;Tambah ke Layar Utama&quot;.
          </li>
        </ol>
      ) : (
        <p className="mt-3 text-meta text-muted">Buka menu browser lalu pilih &quot;Instal aplikasi&quot; atau &quot;Tambahkan ke layar utama&quot;.</p>
      )}
    </Card>
  );
}

/** Night is the default; the light theme stays for anyone who reads better on it. */
function ThemeCard() {
  const theme = useTheme();
  return (
    <Card className="p-5">
      <SectionTitle title="Tampilan" className="mb-1" />
      <p className="mb-4 text-sm text-muted">Berlaku di perangkat ini saja.</p>
      <Segmented
        label="Tema"
        value={theme}
        onChange={setTheme}
        options={[
          { value: "night", label: "Gelap", icon: <Moon className="size-4" aria-hidden /> },
          { value: "day", label: "Terang", icon: <Sun className="size-4" aria-hidden /> },
        ]}
      />
    </Card>
  );
}

/** PJ only: plays the onboarding tour again, on Beranda where its controls are. */
function TourCard() {
  const navigate = useNavigate();
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-block-mint text-on-block" aria-hidden>
          <Sparkles className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 className="title-block text-[22px] leading-6">Tur aplikasi</h2>
          <p className="mt-0.5 text-meta text-muted">Enam langkah singkat: buat request, pantau status, jadwal, notifikasi, dan akun.</p>
        </div>
      </div>
      <Button
        variant="secondary"
        icon={<RotateCcw className="size-4" aria-hidden />}
        onClick={() => {
          startTour();
          void navigate("/", { viewTransition: true });
        }}
      >
        Putar tur lagi
      </Button>
    </Card>
  );
}

/** Set or change the password used to sign in with your name. */
function PasswordCard() {
  const has = useHasPassword();
  const change = useChangePassword();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const hasPassword = has.data?.hasPassword ?? false;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = passwordChangeSchema.safeParse({ current: hasPassword ? current : undefined, next });
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    if (hasPassword && !current) errs.current = "Tulis kata sandi lama.";
    setErrors(errs);
    if (!parsed.success || Object.keys(errs).length) return;
    try {
      await change.mutateAsync(parsed.data);
      toast(hasPassword ? "Kata sandi diganti. Perangkat lain otomatis keluar." : "Kata sandi dibuat");
      setOpen(false);
      setCurrent("");
      setNext("");
    } catch (err) {
      if (err instanceof ApiError) setErrors({ ...(err.data.fields ?? {}), ...(err.data.fields ? {} : { _form: err.message }) });
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-block-sky text-on-block" aria-hidden>
          <KeyRound className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="title-block text-[22px] leading-6">Kata sandi</h2>
          {has.isPending ? (
            <Skeleton className="mt-1 h-4 w-40" />
          ) : (
            <p className="mt-0.5 text-meta text-muted">{hasPassword ? "Kamu masuk dengan nama dan kata sandi ini." : "Buat kata sandi supaya bisa masuk dengan nama kamu."}</p>
          )}
        </div>
      </div>
      {open ? (
        <form onSubmit={submit} noValidate className="mt-4 space-y-4">
          {hasPassword && (
            <TextField label="Kata sandi lama" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} />
          )}
          <TextField label="Kata sandi baru" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} hint="Minimal 8 karakter." />
          {errors._form && <p className="text-sm font-medium text-coral animate-fade-in">{errors._form}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={change.isPending}>
              Simpan kata sandi
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
          </div>
        </form>
      ) : (
        <Button className="mt-4" variant="secondary" disabled={has.isPending} onClick={() => setOpen(true)}>
          {hasPassword ? "Ganti kata sandi" : "Buat kata sandi"}
        </Button>
      )}
    </Card>
  );
}

export default function Profile() {
  const { me, isAdmin, departments, settings, pendingUsers } = useSession();
  const save = useUpdateProfile();
  // A PJ picks a division once; after that only an admin moves them, since it decides what they can read.
  const divisionLocked = !isAdmin && !!me.department;
  const { signOut, pending: signingOut } = useSignOut();
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [department, setDepartment] = useState(me.department);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = name !== me.name || department !== me.department;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ name, department: department || (isAdmin ? "DCM" : ""), phone: me.phone });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    try {
      await save.mutateAsync(parsed.data);
      toast("Profil tersimpan");
    } catch (err) {
      if (err instanceof ApiError) setErrors({ ...(err.data.fields ?? {}), _form: err.message });
    }
  };

  return (
    <div>
      {/* Akun opens on you, the way Home opens on its greeting: your photo and name large on the colour field. */}
      <TopBar
        hideAvatar
        title={me.name || "Tanpa nama"}
        subtitle={<span className="font-mono">{me.email || me.department}</span>}
        lead={<Avatar name={me.name || me.email} src={me.avatarUrl} size={88} className="shadow-raised" />}
      >
        <Pill tone={isAdmin ? "cobalt" : "slate"}>{ROLE_LABEL[me.role]}</Pill>
        {me.department && me.email && <Pill tone="gray">{me.department}</Pill>}
        {me.status === "pending" && <Pill tone="amber">Menunggu persetujuan</Pill>}
        {me.teamRoles.map((r) => (
          <Pill key={r} tone="teal">
            {TEAM_ROLE_LABEL[r]}
          </Pill>
        ))}
      </TopBar>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <SectionTitle title="Data diri" />
            <form onSubmit={submit} className="space-y-5" noValidate>
              <TextField label="Nama" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" hint="Nama ini juga kamu pakai untuk masuk." />
              <SelectField
                label="Divisi"
                optional={isAdmin}
                required={!isAdmin}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Pilih divisi"
                options={departments.filter((d) => d.active || d.name === me.department).map((d) => ({ value: d.name, label: d.name }))}
                error={errors.department}
                disabled={divisionLocked}
                hint={divisionLocked ? "Pindah divisi? Minta admin DCM mengubahnya." : undefined}
              />
              {errors._form && <p className="text-sm font-medium text-coral animate-fade-in">{errors._form}</p>}
              <Button type="submit" disabled={!dirty} loading={save.isPending}>
                Simpan profil
              </Button>
            </form>
          </Card>
          <PasswordCard />
        </div>

        <div className="min-w-0 space-y-5">
          {isAdmin && (
            <Card className="p-2">
              <h2 className="px-3 pt-2 pb-1 text-label font-semibold text-muted">Kelola DCM Workspace</h2>
              {[
                { to: "/admin/users", label: "Pengguna dan peran", icon: Users, tint: "bg-block-sky", badge: pendingUsers ? `${pendingUsers} menunggu` : "" },
                { to: "/admin/settings", label: "Pengaturan dan aturan", icon: Settings, tint: "bg-block-mint", badge: "" },
                { to: "/admin/import", label: "Impor Content Matrix", icon: FileUp, tint: "bg-block-amber", badge: "" },
              ].map((l) => (
                <Link key={l.to} to={l.to} viewTransition className={ROW}>
                  <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-on-block ${l.tint}`}>
                    <l.icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{l.label}</span>
                  {l.badge && <Pill tone="amber">{l.badge}</Pill>}
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              ))}
            </Card>
          )}

          {me.role === "requester" && <TourCard />}
          <ThemeCard />
          <InstallCard />
          <NotificationsCard me={me} />

          {(settings.org.waGroupUrl || (isAdmin && settings.org.sheetUrl)) && (
            <Card className="p-2">
              {settings.org.waGroupUrl && (
                <a href={settings.org.waGroupUrl} target="_blank" rel="noopener noreferrer" className={ROW}>
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-block-mint text-on-block">
                    <MessageCircle className="size-[18px]" />
                  </span>
                  <span className="flex-1">Grup WhatsApp DCM</span>
                  <ExternalLink className="size-4 text-muted" aria-hidden />
                </a>
              )}
              {isAdmin && settings.org.sheetUrl && (
                <a href={settings.org.sheetUrl} target="_blank" rel="noopener noreferrer" className={ROW}>
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-block-sky text-on-block">
                    <FileUp className="size-[18px]" />
                  </span>
                  <span className="flex-1">Content Matrix</span>
                  <ExternalLink className="size-4 text-muted" aria-hidden />
                </a>
              )}
            </Card>
          )}

          <Button variant="danger" block size="lg" icon={<LogOut className="size-4" />} loading={signingOut} onClick={() => void signOut()}>
            Keluar
          </Button>
          <p className="text-center text-label text-muted">
            DCM Workspace, {settings.org.name}, kabinet {settings.org.cabinet}
          </p>
        </div>
      </div>
    </div>
  );
}
