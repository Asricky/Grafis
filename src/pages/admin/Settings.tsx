import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CalendarPlus, Database, Plus, Save, Trash2, X } from "lucide-react";
import { FORMATS } from "../../../shared/constants";
import { DEFAULT_POLICY, type Policy, type RuleMode } from "../../../shared/policy";
import type { Department, Program } from "../../../shared/types";
import { useSession } from "../../app/session";
import { ApiError } from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { useSaveDepartments, useSavePrograms, useSaveSettings } from "../../lib/hooks";
import { CopyField } from "../../components/CopyField";
import { PageHeader } from "../../components/PageHeader";
import { useToast } from "../../components/Toast";
import { useConfirm } from "../../components/Confirm";
import { Button, Card, cx, inputClass, Notice, Segmented, SectionTitle, Select, Switch, TextField, Toggle } from "../../components/ui";
import { AdminOnly } from "./AdminOnly";

const MODES: Array<{ value: RuleMode; label: string }> = [
  { value: "off", label: "Mati" },
  { value: "warn", label: "Ingatkan" },
  { value: "block", label: "Blokir" },
];

function NumberInput({ label, value, onChange, suffix, min = 0, max = 60 }: { label: string; value: number; onChange: (v: number) => void; suffix: string; min?: number; max?: number }) {
  // Hold the typed text while the field has focus, so clearing it and typing a new number works.
  // In-range values apply as they are typed; anything else is clamped (or reverted) on blur.
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (raw: string) => (raw.trim() === "" ? NaN : Math.round(Number(raw)));
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? String(value)}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parse(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={(e) => {
          const n = parse(e.target.value);
          if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
          setDraft(null);
        }}
        className={inputClass(false, "h-11 w-20 text-center tabular")}
      />
      <span className="whitespace-nowrap text-muted">{suffix}</span>
    </label>
  );
}

function Rule({ title, body, children, mode, onMode }: { title: string; body: string; children?: ReactNode; mode?: RuleMode; onMode?: (m: RuleMode) => void }) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="text-meta text-muted">{body}</p>
        {children && <div className="mt-2 flex flex-wrap items-center gap-3">{children}</div>}
      </div>
      {mode && onMode && <Segmented label={`Mode ${title}`} size="sm" value={mode} onChange={onMode} options={MODES} className="w-full shrink-0 sm:w-[250px]" />}
    </div>
  );
}

function PolicyCard() {
  const { settings } = useSession();
  const save = useSaveSettings();
  const toast = useToast();
  const [p, setP] = useState<Policy>(settings.policy);
  const [holiday, setHoliday] = useState("");
  const set = (patch: Partial<Policy>) => setP((v) => ({ ...v, ...patch }));
  const dirty = JSON.stringify(p) !== JSON.stringify(settings.policy);

  return (
    <Card className="p-5">
      <SectionTitle
        title="Aturan request"
        action={
          <Button variant="ghost" size="sm" onClick={() => setP(DEFAULT_POLICY)}>
            Kembalikan bawaan
          </Button>
        }
      />
      <p className="text-sm text-muted">
        Diambil dari sheet &quot;Rules Request Content&quot;. Ingatkan: PJ melihat catatan dan tetap bisa mengirim. Blokir: request tidak bisa dikirim. Admin selalu bisa melewati aturan.
      </p>
      <div className="mt-2 divide-y divide-line">
        <Rule title="Waktu pengerjaan" body="Jarak minimal dari pengajuan ke tanggal tayang." mode={p.leadMode} onMode={(m) => set({ leadMode: m })}>
          <NumberInput label="Hari kerja" value={p.leadWorkdays} onChange={(v) => set({ leadWorkdays: v })} suffix="hari kerja" min={0} max={30} />
        </Rule>
        <Rule title="Jumlah slide feed" body="Termasuk cover." mode={p.slideMode} onMode={(m) => set({ slideMode: m })}>
          <NumberInput label="Slide" value={p.feedSlideCap} onChange={(v) => set({ feedSlideCap: v })} suffix="slide" min={1} max={20} />
        </Rule>
        <Rule title="Jatah revisi" body="Dihitung terpisah untuk desain dan copywriting." mode={p.revisionMode} onMode={(m) => set({ revisionMode: m })}>
          <NumberInput label="Revisi desain" value={p.designRevisionCap} onChange={(v) => set({ designRevisionCap: v })} suffix="desain" max={10} />
          <NumberInput label="Revisi copywriting" value={p.copyRevisionCap} onChange={(v) => set({ copyRevisionCap: v })} suffix="copywriting" max={10} />
        </Rule>
        <Rule title="Batas waktu revisi" body="Revisi terakhir sebelum tanggal tayang." mode={p.cutoffMode} onMode={(m) => set({ cutoffMode: m })}>
          <span className="text-sm text-muted">H-</span>
          <NumberInput label="Hari" value={p.revisionCutoffDays} onChange={(v) => set({ revisionCutoffDays: v })} suffix="hari" max={14} />
        </Rule>
        <Rule title="Pemberitahuan live report" body="Live report dikabari sebelum acara." mode={p.liveMode} onMode={(m) => set({ liveMode: m })}>
          <span className="text-sm text-muted">H-</span>
          <NumberInput label="Hari" value={p.liveNoticeDays} onChange={(v) => set({ liveNoticeDays: v })} suffix="hari" max={30} />
        </Rule>
        <Rule title="Kuota mingguan" body="Request konten per divisi, dihitung dari minggu pengajuan." mode={p.weeklyMode} onMode={(m) => set({ weeklyMode: m })}>
          <NumberInput label="Request" value={p.weeklyCap} onChange={(v) => set({ weeklyCap: v })} suffix="request per minggu" min={1} max={30} />
        </Rule>
        <Rule title="Eskalasi" body="Brief yang belum dicek setelah sekian hari ditandai merah di antrean.">
          <span className="text-sm text-muted">H+</span>
          <NumberInput label="Hari" value={p.escalationDays} onChange={(v) => set({ escalationDays: v })} suffix="hari" min={1} max={14} />
        </Rule>
        <div className="py-4">
          <Toggle checked={p.saturdayWorkday} onChange={(v) => set({ saturdayWorkday: v })} label="Sabtu dihitung hari kerja" hint="Mempengaruhi hitungan waktu pengerjaan." />
        </div>
        <Rule title="Jam layanan" body="Ditampilkan di beranda. Tidak memblokir request.">
          <div className="grid grid-cols-1 w-full max-w-md gap-3">
            {(
              [
                ["weekday", "Senin sampai Jumat", "hari kerja"],
                ["saturday", "Sabtu", "Sabtu"],
              ] as const
            ).map(([key, label, aria]) => (
              <div key={key} className="min-w-0">
                <p className="mb-1.5 text-meta font-semibold">{label}</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    aria-label={`Jam buka ${aria}`}
                    value={p.serviceHours[key][0]}
                    onChange={(e) => set({ serviceHours: { ...p.serviceHours, [key]: [e.target.value, p.serviceHours[key][1]] } })}
                    className={inputClass(false, "h-11 min-w-0")}
                  />
                  <input
                    type="time"
                    aria-label={`Jam tutup ${aria}`}
                    value={p.serviceHours[key][1]}
                    onChange={(e) => set({ serviceHours: { ...p.serviceHours, [key]: [p.serviceHours[key][0], e.target.value] } })}
                    className={inputClass(false, "h-11 min-w-0")}
                  />
                </div>
              </div>
            ))}
          </div>
        </Rule>
        <div className="py-4">
          <p className="font-semibold">Hari libur</p>
          <p className="text-meta text-muted">Tidak dihitung sebagai hari kerja.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {p.holidays.map((h) => (
              <span key={h} className="inline-flex h-9 items-center gap-1 rounded-full bg-mist pr-1 pl-3 text-sm font-semibold ring-1 ring-line">
                {fmtDate(h)}
                <button type="button" aria-label={`Hapus ${fmtDate(h)}`} onClick={() => set({ holidays: p.holidays.filter((x) => x !== h) })} className="press rounded-full p-1.5 text-muted hover:bg-surface hover:text-coral">
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input type="date" aria-label="Tanggal libur" value={holiday} onChange={(e) => setHoliday(e.target.value)} className={inputClass(false, "h-11 w-44")} />
            <Button
              variant="secondary"
              size="sm"
              icon={<CalendarPlus className="size-4" />}
              disabled={!holiday || p.holidays.includes(holiday)}
              onClick={() => {
                set({ holidays: [...p.holidays, holiday].sort() });
                setHoliday("");
              }}
            >
              Tambah
            </Button>
          </div>
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        <Button
          icon={<Save className="size-4" />}
          disabled={!dirty}
          loading={save.isPending}
          onClick={async () => {
            try {
              await save.mutateAsync({ policy: p });
              toast("Aturan tersimpan");
            } catch (e) {
              toast(e instanceof ApiError ? e.message : "Belum tersimpan.", "error");
            }
          }}
        >
          Simpan aturan
        </Button>
      </div>
    </Card>
  );
}

function OrgCard() {
  const { settings } = useSession();
  const save = useSaveSettings();
  const toast = useToast();
  const [org, setOrg] = useState(settings.org);
  const [error, setError] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(org) !== JSON.stringify(settings.org);
  return (
    <Card className="p-5">
      <SectionTitle title="Organisasi" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="Nama organisasi" value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} error={error.name} />
        <TextField label="Kabinet" value={org.cabinet} onChange={(e) => setOrg({ ...org, cabinet: e.target.value })} error={error.cabinet} />
        <TextField
          label="Link grup WhatsApp DCM"
          optional
          type="url"
          value={org.waGroupUrl}
          onChange={(e) => setOrg({ ...org, waGroupUrl: e.target.value })}
          error={error.waGroupUrl}
          hint="Muncul untuk PJ setelah mengirim request."
        />
        <TextField
          label="Link template brief"
          optional
          type="url"
          value={org.briefTemplateUrl}
          onChange={(e) => setOrg({ ...org, briefTemplateUrl: e.target.value })}
          error={error.briefTemplateUrl}
          hint="Muncul di langkah Brief saat PJ membuat request. Link Google Docs dibuka sebagai salinan milik PJ, jadi template-nya tidak ikut terisi."
        />
        <TextField
          label="Link Content Matrix"
          optional
          type="url"
          value={org.sheetUrl}
          onChange={(e) => setOrg({ ...org, sheetUrl: e.target.value })}
          error={error.sheetUrl}
          hint="Hanya terlihat oleh admin. Dipakai untuk sinkron di halaman Impor."
        />
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          icon={<Save className="size-4" />}
          disabled={!dirty}
          loading={save.isPending}
          onClick={async () => {
            try {
              await save.mutateAsync({ org });
              setError({});
              toast("Data organisasi tersimpan");
            } catch (e) {
              if (e instanceof ApiError) setError(e.data.fields ?? {});
              toast(e instanceof ApiError ? e.message : "Belum tersimpan.", "error");
            }
          }}
        >
          Simpan
        </Button>
      </div>
    </Card>
  );
}

type DeptDraft = Omit<Department, "sort" | "aliases"> & { aliases: string; key: string };

function DepartmentsCard() {
  const { departments } = useSession();
  const save = useSaveDepartments();
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<DeptDraft[]>(() => departments.map((d) => ({ ...d, aliases: d.aliases.join(", "), key: d.id })));
  const update = (i: number, patch: Partial<DeptDraft>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const next = [...r];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x!);
      return next;
    });

  return (
    <Card className="p-5">
      <SectionTitle title="Divisi" />
      <p className="mb-4 text-sm text-muted">Nama lain dipakai saat impor, misalnya &quot;Humas&quot; untuk Exconn. Nonaktifkan divisi yang sudah tidak ada; data lamanya tetap aman.</p>
      <ul className="space-y-2.5">
        {rows.map((d, i) => (
          <li key={d.key} className="grid grid-cols-1 gap-2 rounded-tile bg-mist p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:items-center">
            <input aria-label="Nama divisi" value={d.name} onChange={(e) => update(i, { name: e.target.value })} className={inputClass(false, "h-11")} />
            <input aria-label="Nama lain" value={d.aliases} onChange={(e) => update(i, { aliases: e.target.value })} placeholder="Nama lain, pisahkan koma" className={inputClass(false, "h-11")} />
            <div className="flex items-center justify-end gap-0.5">
              <Switch checked={d.active} onChange={(v) => update(i, { active: v })} label="Aktif" className="mr-auto pr-2 sm:mr-1" />
              <button type="button" aria-label="Naikkan" disabled={i === 0} onClick={() => move(i, -1)} className="press grid size-11 place-items-center rounded-full text-muted hover:bg-surface disabled:opacity-30">
                <ArrowUp className="size-4" />
              </button>
              <button type="button" aria-label="Turunkan" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="press grid size-11 place-items-center rounded-full text-muted hover:bg-surface disabled:opacity-30">
                <ArrowDown className="size-4" />
              </button>
              {!d.id && (
                <button type="button" aria-label="Hapus" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} className="press grid size-11 place-items-center rounded-full text-muted hover:bg-coral-soft hover:text-coral">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => setRows((r) => [...r, { id: "", key: crypto.randomUUID(), name: "", aliases: "", active: true }])}>
          Tambah divisi
        </Button>
        <Button
          icon={<Save className="size-4" />}
          loading={save.isPending}
          onClick={async () => {
            const kept = new Set(rows.filter((d) => d.name.trim()).map((d) => d.id));
            const removed = departments.filter((d) => !kept.has(d.id));
            if (removed.length) {
              const ok = await confirm({
                title: `Hapus ${removed.length} divisi?`,
                body: `${removed.map((d) => d.name).join(", ")} hilang dari pilihan divisi. Request lamanya tetap ada. Kalau hanya ingin menyembunyikan, matikan saja tombol aktifnya.`,
                confirmLabel: "Ya, hapus dan simpan",
                tone: "danger",
              });
              if (!ok) return;
            }
            try {
              await save.mutateAsync(
                rows
                  .filter((d) => d.name.trim())
                  .map((d) => ({
                    id: d.id || undefined,
                    name: d.name.trim(),
                    aliases: d.aliases
                      .split(",")
                      .map((a) => a.trim())
                      .filter(Boolean),
                    active: d.active,
                  })),
              );
              toast("Divisi tersimpan");
            } catch (e) {
              toast(e instanceof ApiError ? e.message : "Belum tersimpan.", "error");
            }
          }}
        >
          Simpan divisi
        </Button>
      </div>
    </Card>
  );
}

type ProgramDraft = Program & { key: string };

function ProgramsCard() {
  const { programs, departments } = useSession();
  const save = useSavePrograms();
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<ProgramDraft[]>(() => programs.map((p) => ({ ...p, key: p.id })));
  const [filter, setFilter] = useState("");
  const update = (key: string, patch: Partial<ProgramDraft>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const shown = rows.filter((r) => !filter || r.department === filter);

  return (
    <Card className="p-5">
      <SectionTitle title="Program kerja" />
      <p className="mb-4 text-sm text-muted">Muncul sebagai saran saat PJ mengisi proker. Impor dari tab LIST PROGRAM supaya cepat.</p>
      <div className="mb-3 sm:w-60">
        <Select
          label="Filter divisi"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "", label: `Semua divisi (${rows.length})` },
            ...departments.map((d) => ({ value: d.name, label: `${d.name} (${rows.filter((r) => r.department === d.name).length})` })),
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <p className="rounded-tile bg-mist px-4 py-5 text-sm text-muted">Belum ada proker.</p>
      ) : (
        <ul className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
          {shown.map((p) => (
            <li key={p.key} className="grid grid-cols-1 gap-2 rounded-tile bg-mist p-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] sm:items-center">
              <input aria-label="Nama proker" value={p.name} onChange={(e) => update(p.key, { name: e.target.value })} className={inputClass(false, "h-11")} />
              <Select
                label="Divisi"
                value={p.department}
                onChange={(v) => update(p.key, { department: v })}
                options={[{ value: "", label: "Tanpa divisi" }, ...departments.map((d) => ({ value: d.name, label: d.name }))]}
              />
              <Select
                label="Jenis"
                value={p.kind}
                onChange={(v) => update(p.key, { kind: v as Program["kind"] })}
                options={[
                  { value: "routine", label: "Rutin" },
                  { value: "event", label: "Tidak rutin" },
                ]}
              />
              <div className="flex items-center justify-end gap-0.5">
                <Switch checked={p.active} onChange={(v) => update(p.key, { active: v })} label="Aktif" className="mr-auto pr-2 sm:mr-1" />
                <button type="button" aria-label="Hapus proker" onClick={() => setRows((r) => r.filter((x) => x.key !== p.key))} className="press grid size-11 place-items-center rounded-full text-muted hover:bg-coral-soft hover:text-coral">
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<Plus className="size-4" />}
          onClick={() => setRows((r) => [{ id: "", key: crypto.randomUUID(), name: "", department: filter, kind: "routine", formats: "", active: true, notes: "" }, ...r])}
        >
          Tambah proker
        </Button>
        <Button
          icon={<Save className="size-4" />}
          loading={save.isPending}
          onClick={async () => {
            const kept = new Set(rows.filter((p) => p.name.trim()).map((p) => p.id));
            const removed = programs.filter((p) => !kept.has(p.id));
            if (removed.length) {
              const ok = await confirm({
                title: `Hapus ${removed.length} proker?`,
                body: "Proker yang dihapus hilang dari pilihan di form request. Request lamanya tetap ada.",
                confirmLabel: "Ya, hapus dan simpan",
                tone: "danger",
              });
              if (!ok) return;
            }
            try {
              await save.mutateAsync(rows.filter((p) => p.name.trim()).map(({ key: _key, id, ...p }) => ({ ...p, id: id || undefined, name: p.name.trim() })));
              toast("Proker tersimpan");
            } catch (e) {
              toast(e instanceof ApiError ? e.message : "Belum tersimpan.", "error");
            }
          }}
        >
          Simpan proker
        </Button>
      </div>
    </Card>
  );
}

function StoreCard() {
  const { store, serviceAccountEmail } = useSession();
  const label = store === "sheets" ? "Google Sheets" : store === "kv" ? "Penyimpanan lokal (wrangler)" : "Memori sementara";
  return (
    <Card className="p-5">
      <SectionTitle title="Database" />
      <div className="flex items-start gap-3">
        <span className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-tile", store === "sheets" ? "bg-mint-soft text-mint" : "bg-amber-soft text-amber")}>
          <Database className="size-5" />
        </span>
        <div className="text-sm">
          <p className="font-semibold">{label}</p>
          <p className="mt-1 text-muted">
            {store === "sheets"
              ? "Semua data tersimpan di spreadsheet database yang dibagikan ke service account. Jangan ubah judul kolom di baris pertama."
              : "Mode pengembangan. Data hanya ada di komputer ini. Isi SHEET_ID dan GOOGLE_SERVICE_ACCOUNT untuk memakai Google Sheets."}
          </p>
        </div>
      </div>
      {serviceAccountEmail && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-muted">E-mail service account. Bagikan spreadsheet database ke e-mail ini sebagai Editor, dan spreadsheet yang mau diimpor sebagai Viewer.</p>
          <CopyField value={serviceAccountEmail} copied="E-mail service account disalin" />
        </div>
      )}
      {store !== "sheets" && (
        <Notice tone="amber" className="mt-4">
          Jangan deploy dalam mode ini. Server menolak request di domain publik selama database belum tersambung.
        </Notice>
      )}
      <p className="mt-4 text-label text-muted">Format yang dikenali: {FORMATS.map((f) => f.label).join(", ")}.</p>
    </Card>
  );
}

function SettingsPage() {
  return (
    <div>
      <PageHeader back="/profile" title="Pengaturan" subtitle="Aturan request, divisi, dan proker" />
      {/* One column: these are long forms, and side-by-side cards squeeze the row editors. */}
      <div className="max-w-[860px] space-y-5">
        <PolicyCard />
        <OrgCard />
        <DepartmentsCard />
        <ProgramsCard />
        <StoreCard />
      </div>
    </div>
  );
}

export default function Settings() {
  return (
    <AdminOnly>
      <SettingsPage />
    </AdminOnly>
  );
}
