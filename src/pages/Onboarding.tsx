import { useState } from "react";
import { ArrowRight, LogOut } from "lucide-react";
import { fieldErrors, passwordChangeSchema, profileSchema } from "../../shared/schemas";
import type { Bootstrap } from "../../shared/types";
import { ApiError } from "../lib/api";
import { useChangePassword, useUpdateProfile } from "../lib/hooks";
import { useSignOut } from "../components/SignOut";
import { useNightTheme } from "../lib/theme";
import { Avatar, Button, Notice, PasswordField, SelectField, TextField } from "../components/ui";
import "../components/home.css";

/**
 * Shown once to an account that is missing its name, its division or a password: everyone who
 * signs up with Google, and older accounts. A Google account sets a password here too, so it can
 * also sign in with its name.
 */
export default function Onboarding({ boot }: { boot: Bootstrap }) {
  useNightTheme();
  const { me, departments } = boot;
  const isAdmin = me.role === "admin";
  // Held when the screen opens, so the field stays put while the two saves land one by one.
  const [askPassword] = useState(boot.needsPassword);
  const [password, setPassword] = useState("");
  const [name, setName] = useState(me.name);
  const [department, setDepartment] = useState(me.department);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useUpdateProfile();
  const setPw = useChangePassword();
  const { signOut } = useSignOut();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileSchema.safeParse({ name, department: department || (isAdmin ? "DCM" : ""), phone: me.phone });
    const pw = askPassword ? passwordChangeSchema.safeParse({ next: password }) : null;
    const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    if (pw && !pw.success) errs.password = fieldErrors(pw.error).next ?? "Minimal 8 karakter.";
    setErrors(errs);
    if (!parsed.success || Object.keys(errs).length) return;
    try {
      await save.mutateAsync(parsed.data);
      if (askPassword && boot.needsPassword) await setPw.mutateAsync({ next: password });
      // The shell replaces this screen in place; start it at the top.
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ApiError) {
        const { next, ...fields } = err.data.fields ?? {};
        setErrors({ ...fields, ...(next ? { password: next } : {}), _form: err.message });
      }
    }
  };

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      {/* Home's colour field behind the top, as on the sign-in screen. */}
      <div aria-hidden className="hero-field inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+420px)]">
        <span />
        <span />
        <span />
      </div>
      <form
        onSubmit={submit}
        noValidate
        className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+24px)] sm:px-0 lg:pt-10"
      >
        <div className="flex min-h-12 items-center gap-3">
          <Avatar name={me.name || me.email} src={me.avatarUrl} size={44} />
          <div className="min-w-0">
            <p className="font-mono text-label text-muted">{isAdmin ? "Admin DCM" : "PJ divisi"}</p>
            <p className="truncate text-sm font-semibold">{me.email || me.name}</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <h1 className="title-page text-center animate-rise-in">Lengkapi akun</h1>
          <p className="mx-auto mt-2 max-w-[40ch] text-center text-body text-ink-soft animate-fade-in">
            {isAdmin
              ? "Nama ini muncul di riwayat request dan di daftar tim DCM."
              : "Tulis nama kamu dan pilih divisi. Divisi menentukan request mana yang bisa kamu lihat dan kirim."}
            {askPassword && " Buat juga kata sandi, supaya kamu bisa masuk dengan nama tanpa Google."}
          </p>

          <div className="mt-6 space-y-5 rounded-card bg-raised p-4 shadow-raised ring-1 ring-line animate-rise-in [animation-delay:80ms] sm:p-5">
            <TextField
              label="Nama"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              hint={me.email && me.name ? "Diambil dari akun Google kamu. Ubah kalau perlu." : undefined}
            />
            <SelectField
              label="Divisi"
              optional={isAdmin}
              required={!isAdmin}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Pilih divisi"
              options={departments.filter((d) => d.active).map((d) => ({ value: d.name, label: d.name }))}
              error={errors.department}
            />
            {askPassword && (
              <PasswordField
                label="Kata sandi"
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
                error={errors.password}
                hint="Minimal 8 karakter. Kamu masuk dengan nama di atas dan kata sandi ini."
              />
            )}
            {errors._form && <Notice tone="coral">{errors._form}</Notice>}
            <Button type="submit" size="lg" block loading={save.isPending || setPw.isPending} iconRight={<ArrowRight className="size-4" />}>
              Simpan dan lanjut
            </Button>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="press mx-auto mt-4 flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted hover:bg-surface hover:text-ink"
          >
            <LogOut className="size-4" aria-hidden />
            Keluar dan ganti akun
          </button>
        </div>
      </form>
    </div>
  );
}
