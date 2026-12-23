import { useMemo, useState } from "react";
import { Ban, Copy, KeyRound, Search, Trash2, UserCheck, UserPlus, Users as UsersIcon } from "lucide-react";
import { ROLE_LABEL, TEAM_ROLE_LABEL, type Role, type TeamRole } from "../../../shared/constants";
import { fieldErrors, inviteSchema } from "../../../shared/schemas";
import type { User } from "../../../shared/types";
import { useSession } from "../../app/session";
import { ApiError } from "../../lib/api";
import { timeAgo } from "../../lib/format";
import { useDeleteUser, useInviteUser, useResetPassword, useUpdateUser, useUsers } from "../../lib/hooks";
import { useConfirm } from "../../components/Confirm";
import { PageHeader } from "../../components/PageHeader";
import { Sheet } from "../../components/Sheet";
import { useToast } from "../../components/Toast";
import { Avatar, Button, Card, Chips, EmptyState, FieldShell, MultiChips, Notice, Pill, Segmented, SelectField, Skeleton, TextField, Toggle } from "../../components/ui";
import { AdminOnly } from "./AdminOnly";

const TEAM_OPTIONS = (Object.keys(TEAM_ROLE_LABEL) as TeamRole[]).map((r) => ({ value: r, label: TEAM_ROLE_LABEL[r] }));

type ListedUser = User & { hasPassword: boolean };

/**
 * For someone who forgot their password: a new temporary one, shown here once. The admin
 * passes it on, and the person changes it in Akun.
 */
function PasswordReset({ user }: { user: ListedUser }) {
  const reset = useResetPassword();
  const confirm = useConfirm();
  const toast = useToast();
  const [temp, setTemp] = useState("");
  const [error, setError] = useState("");
  const who = user.name || user.email;

  const run = async () => {
    const ok = await confirm({
      title: "Atur ulang kata sandi?",
      body: (
        <>
          Kata sandi lama <span className="font-semibold text-ink">{who}</span> berhenti berlaku dan akunnya keluar dari semua perangkat. Kamu mendapat kata sandi sementara untuk diberikan ke orangnya.
        </>
      ),
      confirmLabel: "Ya, atur ulang",
      tone: "danger",
    });
    if (!ok) return;
    setError("");
    try {
      setTemp((await reset.mutateAsync(user.id)).password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Belum bisa diatur ulang.");
    }
  };

  return (
    <div className="rounded-tile bg-gray-soft p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound className="size-4 text-muted" aria-hidden />
        Kata sandi
      </p>
      {temp ? (
        <>
          <p className="mt-1 text-meta text-muted">Berikan ke {who}. Kata sandi ini hanya tampil sekali, lalu bisa diganti di Akun.</p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-[12px] bg-surface px-3 py-2.5 font-mono text-body tracking-wider ring-1 ring-line">{temp}</code>
            <Button
              type="button"
              variant="secondary"
              icon={<Copy className="size-4" />}
              onClick={() => {
                void navigator.clipboard?.writeText(temp).then(
                  () => toast("Kata sandi disalin"),
                  () => toast("Belum bisa menyalin. Salin manual.", "error"),
                );
              }}
            >
              Salin
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-meta text-muted">{user.hasPassword ? "Akun ini masuk dengan nama dan kata sandi." : "Akun ini belum punya kata sandi."}</p>
          <Button type="button" variant="secondary" className="mt-3" loading={reset.isPending} onClick={() => void run()}>
            {user.hasPassword ? "Atur ulang kata sandi" : "Buat kata sandi sementara"}
          </Button>
        </>
      )}
      {error && (
        <Notice tone="coral" className="mt-3">
          {error}
        </Notice>
      )}
    </div>
  );
}

function UserEditor({ user, onDone }: { user: ListedUser; onDone: () => void }) {
  const { me, departments } = useSession();
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const toast = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<Role>(user.role);
  const [teamRoles, setTeamRoles] = useState<TeamRole[]>(user.teamRoles);
  const [picDepartments, setPicDepartments] = useState<string[]>(user.picDepartments);
  const [department, setDepartment] = useState(user.department);
  const [phone, setPhone] = useState(user.phone);
  const [blocked, setBlocked] = useState(user.status === "blocked");
  const [error, setError] = useState("");
  const [approveError, setApproveError] = useState("");
  const self = user.id === me.id;
  /** Someone who came in with Google may not have picked a division yet: the admin picks it above the approve button. */
  const needsDivision = user.status === "pending" && !user.department;
  const divisionField = (
    <SelectField
      label="Divisi"
      value={department}
      onChange={(e) => {
        setDepartment(e.target.value);
        setApproveError("");
      }}
      options={departments.map((d) => ({ value: d.name, label: d.name }))}
      placeholder={needsDivision ? "Pilih divisi" : "Belum diatur"}
    />
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const who = <span className="font-semibold text-ink">{name || user.email}</span>;
    const blocking = blocked && user.status !== "blocked";
    if (blocking || role !== user.role) {
      const ok = await confirm(
        blocking
          ? { title: "Blokir akun ini?", body: <>{who} langsung keluar dari semua perangkat dan tidak bisa masuk atau mengirim request sampai blokirnya dibuka.</>, confirmLabel: "Ya, blokir akun", tone: "danger" }
          : role === "admin"
            ? { title: "Jadikan Admin DCM?", body: <>{who} bisa melihat dan mengubah semua request, pengguna, dan pengaturan.</>, confirmLabel: "Ya, jadikan admin", tone: "danger" }
            : { title: "Jadikan PJ?", body: <>{who} hanya bisa melihat request divisinya sendiri.</>, confirmLabel: "Ya, jadikan PJ" },
      );
      if (!ok) return;
    }
    try {
      await update.mutateAsync({
        id: user.id,
        version: user.version,
        name,
        role,
        teamRoles: role === "admin" ? teamRoles : [],
        picDepartments: role === "admin" && teamRoles.includes("pic") ? picDepartments : [],
        department,
        phone,
        // Saving edits leaves a pending account pending; approving is its own button.
        status: blocked ? "blocked" : user.status === "blocked" ? "active" : undefined,
      });
      toast("Pengguna diperbarui");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Belum tersimpan.");
    }
  };

  const approve = async () => {
    const division = user.department || department;
    if (!division) return setApproveError("Akun ini belum punya divisi. Pilih divisinya dulu, lalu setujui.");
    const ok = await confirm({
      title: "Setujui akun ini?",
      body: (
        <>
          <span className="font-semibold text-ink">{user.name || user.email}</span> bisa melihat request divisi {division} dan jadwal semua divisi di kalender.
        </>
      ),
      confirmLabel: "Ya, setujui",
    });
    if (!ok) return;
    setApproveError("");
    try {
      await update.mutateAsync({ id: user.id, version: user.version, status: "active", ...(user.department ? {} : { department: division }) });
      toast("Akun disetujui");
      onDone();
    } catch (err) {
      setApproveError(err instanceof ApiError ? err.message : "Belum tersimpan.");
    }
  };

  const destroy = async () => {
    const ok = await confirm({
      title: "Hapus akun ini?",
      body: (
        <>
          <span className="font-semibold text-ink">{user.name || user.email}</span> keluar dari semua perangkat dan hilang dari daftar pengguna. Request yang pernah dibuatnya tetap tersimpan. Akun yang sudah dihapus tidak bisa dikembalikan.
        </>
      ),
      confirmLabel: "Ya, hapus akun",
      tone: "danger",
    });
    if (!ok) return;
    setError("");
    try {
      await remove.mutateAsync({ id: user.id, version: user.version });
      toast("Akun dihapus");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Belum bisa dihapus.");
    }
  };

  return (
    <form onSubmit={save} className="space-y-5">
      {user.status === "pending" && (
        <Notice tone="amber" title="Akun baru, menunggu persetujuan">
          <p>Sampai disetujui, akun ini hanya melihat layar tunggu. Setujui kalau kamu kenal orangnya dan divisinya benar.</p>
          {needsDivision && <div className="mt-3">{divisionField}</div>}
          {approveError && (
            <p role="alert" className="mt-3 font-semibold">
              {approveError}
            </p>
          )}
          <Button type="button" className="mt-3" icon={<UserCheck className="size-4" />} loading={update.isPending} onClick={() => void approve()}>
            Setujui akun
          </Button>
        </Notice>
      )}
      <TextField label="Nama" value={name} onChange={(e) => setName(e.target.value)} />
      <FieldShell id="role" label="Peran">
        <Segmented
          label="Peran"
          value={role}
          onChange={setRole}
          options={[
            { value: "requester", label: ROLE_LABEL.requester },
            { value: "admin", label: ROLE_LABEL.admin },
          ]}
        />
      </FieldShell>
      {role === "admin" && (
        <FieldShell id="team" label="Tugas di tim DCM" hint="Menentukan siapa yang muncul sebagai pilihan PIC, desainer, dan sosmed.">
          <MultiChips label="Tugas" value={teamRoles} onChange={setTeamRoles} options={TEAM_OPTIONS} />
        </FieldShell>
      )}
      {role === "admin" && teamRoles.includes("pic") && (
        <FieldShell id="picdept" label="PIC untuk divisi" hint="Request baru dari divisi ini otomatis diberikan ke orang ini.">
          <MultiChips label="Divisi PIC" value={picDepartments} onChange={setPicDepartments} options={departments.map((d) => ({ value: d.name, label: d.name }))} />
        </FieldShell>
      )}
      {!needsDivision && divisionField}
      <TextField label="Nomor WhatsApp" type="tel" inputMode="tel" optional value={phone} onChange={(e) => setPhone(e.target.value)} />
      <PasswordReset user={user} />
      {!self && <Toggle checked={blocked} onChange={setBlocked} label="Blokir akun" hint="Akun yang diblokir tidak bisa masuk atau mengirim request." />}
      {!self && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Hapus akun</p>
            <p className="text-meta text-muted">Request yang pernah dibuat tetap tersimpan.</p>
          </div>
          <Button type="button" variant="secondary" icon={<Trash2 className="size-4" />} loading={remove.isPending} onClick={() => void destroy()}>
            Hapus akun
          </Button>
        </div>
      )}
      {error && <Notice tone="coral">{error}</Notice>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" loading={update.isPending}>
          Simpan
        </Button>
      </div>
    </form>
  );
}

function InviteForm({ onDone }: { onDone: () => void }) {
  const { departments } = useSession();
  const invite = useInviteUser();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("admin");
  const [department, setDepartment] = useState("DCM");
  const [teamRoles, setTeamRoles] = useState<TeamRole[]>([]);
  const [picDepartments, setPicDepartments] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = inviteSchema.safeParse({ email, name, role, department, teamRoles, picDepartments });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    try {
      await invite.mutateAsync(parsed.data);
      toast("Pengguna ditambahkan");
      onDone();
    } catch (err) {
      setErrors({ _form: err instanceof ApiError ? err.message : "Belum tersimpan." });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <TextField label="E-mail Google" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} hint="Orang ini masuk dengan akun Google memakai e-mail ini." />
      <TextField label="Nama" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
      <FieldShell id="role" label="Peran">
        <Segmented
          label="Peran"
          value={role}
          onChange={setRole}
          options={[
            { value: "admin", label: ROLE_LABEL.admin },
            { value: "requester", label: ROLE_LABEL.requester },
          ]}
        />
      </FieldShell>
      {role === "admin" && (
        <FieldShell id="team" label="Tugas di tim DCM" optional>
          <MultiChips label="Tugas" value={teamRoles} onChange={setTeamRoles} options={TEAM_OPTIONS} />
        </FieldShell>
      )}
      {role === "admin" && teamRoles.includes("pic") && (
        <FieldShell id="picdept" label="PIC untuk divisi">
          <MultiChips label="Divisi PIC" value={picDepartments} onChange={setPicDepartments} options={departments.map((d) => ({ value: d.name, label: d.name }))} />
        </FieldShell>
      )}
      <SelectField label="Divisi" value={department} onChange={(e) => setDepartment(e.target.value)} options={departments.map((d) => ({ value: d.name, label: d.name }))} error={errors.department} />
      {errors._form && <Notice tone="coral">{errors._form}</Notice>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" loading={invite.isPending} icon={<UserPlus className="size-4" />}>
          Tambahkan
        </Button>
      </div>
    </form>
  );
}

type RoleFilter = "all" | "pending" | "admin" | "requester" | "blocked";

const matches = (u: ListedUser, f: RoleFilter) => (f === "all" ? true : f === "pending" || f === "blocked" ? u.status === f : u.role === f);

function UsersPage() {
  const users = useUsers();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<RoleFilter>("all");
  const [editing, setEditing] = useState<ListedUser | null>(null);
  const [inviting, setInviting] = useState(false);

  const list = useMemo(() => {
    const terms = q.toLowerCase().trim();
    return (users.data ?? [])
      .filter((u) => matches(u, filter) && (!terms || `${u.name} ${u.email} ${u.department}`.toLowerCase().includes(terms)))
      // Accounts waiting for approval come first.
      .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  }, [users.data, q, filter]);

  const count = (f: RoleFilter) => (users.data ?? []).filter((u) => matches(u, f)).length;

  return (
    <div>
      <PageHeader
        back="/profile"
        title="Pengguna"
        subtitle="Peran dan tugas tim"
        actions={
          <Button icon={<UserPlus className="size-4" />} onClick={() => setInviting(true)}>
            <span className="hidden sm:inline">Tambah pengguna</span>
            <span className="sm:hidden">Tambah</span>
          </Button>
        }
      />
      <Notice tone="cobalt" className="mb-5">
        PJ mendaftar sendiri dengan nama dan kata sandi atau dengan Google. Akun baru hanya melihat layar tunggu sampai kamu menyetujuinya di sini. Untuk anggota tim, ubah perannya ke Admin DCM lalu atur tugasnya sebagai PIC, desainer, atau sosmed.
      </Notice>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex h-12 w-full min-w-0 shrink-0 items-center gap-3 rounded-full bg-surface px-4 ring-1 ring-line transition-shadow duration-200 focus-within:ring-2 focus-within:ring-orbit sm:flex-1">
          <Search className="size-5 shrink-0 text-muted" aria-hidden />
          <span className="sr-only">Cari pengguna</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, e-mail, divisi" className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted" />
        </label>
      </div>
      <Chips
        label="Filter peran"
        scroll
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "Semua", count: count("all") },
          { value: "pending", label: "Menunggu", count: count("pending") },
          { value: "admin", label: "Admin DCM", count: count("admin") },
          { value: "requester", label: "PJ", count: count("requester") },
          { value: "blocked", label: "Diblokir", count: count("blocked") },
        ]}
        className="mb-4"
      />

      {users.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[104px] w-full rounded-card" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={<UsersIcon className="size-6" />} title="Tidak ada pengguna">
            Pengguna muncul di sini setelah masuk pertama kali, atau setelah kamu menambahkannya.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => setEditing(u)} className="card press-card flex w-full items-center gap-3 p-4 text-left">
                <Avatar name={u.name || u.email} src={u.avatarUrl} size={46} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-bold">{u.name || "Tanpa nama"}</span>
                    {u.status === "blocked" && <Ban className="size-4 shrink-0 text-coral" aria-label="Diblokir" />}
                  </span>
                  <span className="block truncate text-meta text-muted">{u.email || (u.hasPassword ? "Masuk dengan nama dan kata sandi" : "Belum punya kata sandi")}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {u.status === "pending" && <Pill tone="amber">Menunggu persetujuan</Pill>}
                    <Pill tone={u.role === "admin" ? "cobalt" : "slate"}>{ROLE_LABEL[u.role]}</Pill>
                    {u.teamRoles.map((r) => (
                      <Pill key={r} tone="teal">
                        {TEAM_ROLE_LABEL[r]}
                      </Pill>
                    ))}
                    {u.department && <Pill tone="gray">{u.department}</Pill>}
                  </span>
                </span>
                <span className="hidden shrink-0 text-right text-label text-muted sm:block">{u.lastLoginAt ? `Masuk ${timeAgo(u.lastLoginAt)}` : "Belum pernah masuk"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.name || editing?.email || "Pengguna"} description={editing?.email || editing?.department}>
        {editing && <UserEditor key={editing.id} user={editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet open={inviting} onClose={() => setInviting(false)} title="Tambah pengguna" description="Biasanya untuk anggota DCM. PJ bisa langsung masuk sendiri.">
        {inviting && <InviteForm onDone={() => setInviting(false)} />}
      </Sheet>
    </div>
  );
}

export default function Users() {
  return (
    <AdminOnly>
      <UsersPage />
    </AdminOnly>
  );
}
