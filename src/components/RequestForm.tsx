// Sections of the request form. The wizard (new request) shows them one step at a time;
// the edit page shows them stacked.

import { useId, useLayoutEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy, ImagePlus, Link2, LoaderCircle, Plus, Trash2, TriangleAlert, Upload, Wand2, X } from "lucide-react";
import { countLabel, FORMATS, FORMAT_BY_CODE, KIND_LABEL, MAX_COUNT, UNIT_LABEL, unitCount, type Kind, type Service } from "../../shared/constants";
import { addDays, todayWIB } from "../../shared/dates";
import { templateCopyUrl } from "../../shared/links";
import { PHOTOS_PER_SLIDE, type SlidePhoto } from "../../shared/photos";
import { checkSubmission, earliestPublishDate, type Policy, type PolicyIssue } from "../../shared/policy";
import { briefRules, fieldErrors, requestFields, type RequestInput } from "../../shared/schemas";
import type { Department, Program, RequestItem, Slide, User } from "../../shared/types";
import { ApiError } from "../lib/api";
import { fmtDate, fmtDateLong } from "../lib/format";
import { uploadPhoto } from "../lib/photos";
import { FormatIcon, PhotoThumb } from "./RequestBits";
import { Button, buttonClass, Card, Chips, cx, FieldShell, inputClass, Notice, TextAreaField, TextField, Toggle } from "./ui";

export type FormState = Omit<RequestInput, "acknowledge">;
export type Errors = Record<string, string>;
export type SetForm = (patch: Partial<FormState>) => void;

type FormSlide = FormState["slides"][number];
const emptySlide = (): FormSlide => ({ copy: "", notes: "", ref: "", photos: [] });

export function emptyForm(me: User, format?: string): FormState {
  const f = format ? FORMAT_BY_CODE[format] : undefined;
  return {
    kind: f?.kind ?? "content",
    service: "design",
    format: f?.code ?? "",
    title: "",
    program: "",
    department: me.role === "admin" ? "" : me.department,
    publishDate: "",
    publishEnd: "",
    publishTime: "",
    scheduleNote: "",
    slidesCount: null,
    briefUrl: "",
    briefText: "",
    slides: [emptySlide()],
    caption: "",
    assetsUrl: "",
    references: [],
    notes: "",
  };
}

export function formFromRequest(r: RequestItem): FormState {
  return {
    kind: r.kind,
    service: r.service,
    format: r.format,
    title: r.title,
    program: r.program,
    department: r.department,
    publishDate: r.publishDate,
    publishEnd: r.publishEnd,
    publishTime: r.publishTime,
    scheduleNote: r.scheduleNote,
    slidesCount: r.slidesCount,
    briefUrl: r.briefUrl,
    briefText: r.briefText,
    slides: r.slides.length ? r.slides.map((s) => ({ ...s, photos: s.photos ?? [] })) : r.service === "upload_only" ? [] : [emptySlide()],
    caption: r.caption,
    assetsUrl: r.assetsUrl,
    references: r.references,
    notes: r.notes,
  };
}

export const STEP_FIELDS: string[][] = [
  ["kind", "service", "format"],
  ["title", "program", "department", "publishDate", "publishEnd", "publishTime", "scheduleNote", "slidesCount"],
  ["briefUrl", "briefText", "slides", "caption", "assetsUrl", "references", "notes"],
];

export function validate(form: FormState): Errors {
  const parsed = requestFields.superRefine(briefRules).safeParse({ ...form, slidesCount: effectiveSlides(form) });
  return parsed.success ? {} : fieldErrors(parsed.error);
}

export function errorsForStep(errors: Errors, step: number): Errors {
  const fields = STEP_FIELDS[step] ?? [];
  return Object.fromEntries(Object.entries(errors).filter(([k]) => fields.includes(k.split(".")[0]!)));
}

export function firstStepWithError(errors: Errors): number {
  const i = STEP_FIELDS.findIndex((fields) => Object.keys(errors).some((k) => fields.includes(k.split(".")[0]!)));
  return i < 0 ? 0 : i;
}

export function effectiveSlides(form: FormState): number | null {
  const written = form.slides.filter((s) => s.copy.trim() || s.notes.trim() || s.ref.trim() || s.photos?.length).length;
  return unitCount(form.format, written, form.slidesCount);
}

export function livePolicy(form: FormState, ctx: { policy: Policy; existing: RequestItem[]; excludeId?: string }): PolicyIssue[] {
  if (!form.format) return [];
  return checkSubmission(
    {
      kind: form.kind,
      service: form.service,
      format: form.format,
      department: form.department,
      publishDate: form.publishDate,
      slidesCount: effectiveSlides(form),
    },
    { today: todayWIB(), policy: ctx.policy, existing: ctx.existing, excludeId: ctx.excludeId },
  );
}

export function PolicyIssues({ issues, isAdmin }: { issues: PolicyIssue[]; isAdmin: boolean }) {
  if (!issues.length) return null;
  return (
    <div className="space-y-2">
      {issues.map((i) => (
        <Notice
          key={i.rule}
          tone={i.mode === "block" && !isAdmin ? "coral" : "amber"}
          icon={i.mode === "block" ? <CircleAlert className="size-4" /> : <TriangleAlert className="size-4" />}
          title={i.mode === "block" ? (isAdmin ? "Melanggar aturan (admin boleh lanjut)" : "Belum bisa dikirim") : "Perlu diperhatikan"}
        >
          {i.message}
        </Notice>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 1: what kind of design

function OptionCard({
  selected,
  onClick,
  title,
  body,
  icon,
  tint,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  body: string;
  icon: React.ReactNode;
  /** The kind's colour, as on Home's chips: mint for content, sky for everything else. */
  tint: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cx(
        "press relative flex w-full items-start gap-3 rounded-card p-4 text-left transition-[box-shadow,background-color] duration-200",
        selected ? "bg-raised shadow-raised ring-2 ring-accent" : "bg-surface ring-1 ring-line hover:bg-surface-hover",
      )}
    >
      <span className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-full text-on-block", tint)}>{icon}</span>
      <span className="min-w-0 flex-1 pr-6">
        <span className="block text-body font-bold">{title}</span>
        <span className="mt-0.5 block text-meta text-muted">{body}</span>
      </span>
      {selected && (
        <span className="absolute top-3 right-3 inline-flex size-5 items-center justify-center rounded-full bg-accent text-on-accent animate-pop-in">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

export function KindSection({ form, set, errors, policy }: { form: FormState; set: SetForm; errors: Errors; policy: Policy }) {
  const formats = FORMATS.filter((f) => f.kind === form.kind);
  const chooseKind = (kind: Kind) => {
    if (kind === form.kind) return;
    set({ kind, format: "", service: kind === "non_content" ? "design" : form.service });
  };
  const chooseService = (service: Service) => set({ service, slides: service === "upload_only" ? [] : form.slides.length ? form.slides : [emptySlide()] });
  return (
    <div className="space-y-7">
      <section>
        <h3 className="title-block mb-3">Jenis request</h3>
        <div role="radiogroup" aria-label="Jenis request" aria-invalid={errors.kind ? true : undefined} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <OptionCard
            selected={form.kind === "content"}
            onClick={() => chooseKind("content")}
            title={KIND_LABEL.content}
            body="Feed, story, reels, TikTok, dan live report untuk akun GenBI."
            icon={<FormatIcon format="ig_feed" />}
            tint="bg-block-mint"
          />
          <OptionCard
            selected={form.kind === "non_content"}
            onClick={() => chooseKind("non_content")}
            title={KIND_LABEL.non_content}
            body="Poster, banner, sertifikat, virtual background, dan desain acara lain."
            icon={<FormatIcon format="poster" />}
            tint="bg-block-sky"
          />
        </div>
      </section>

      <section>
        <h3 className="title-block mb-3">Format</h3>
        <div role="radiogroup" aria-label="Format" aria-invalid={errors.format ? true : undefined} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {formats.map((f) => {
            const on = form.format === f.code;
            return (
              <button
                key={f.code}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set({ format: f.code, slides: f.code === "ig_single" ? form.slides.slice(0, 1) : form.slides })}
                className={cx(
                  "press relative flex min-h-[96px] min-w-0 flex-col items-start gap-2.5 rounded-tile p-3 text-left text-ink transition-[box-shadow,background-color] duration-200",
                  on ? "bg-raised shadow-raised ring-2 ring-accent" : "bg-surface ring-1 ring-line hover:bg-surface-hover",
                )}
              >
                {/* Tinted like the format chips on Home: mint for content, sky for the rest. */}
                <span aria-hidden className={cx("inline-flex size-9 items-center justify-center rounded-full text-on-block", f.kind === "content" ? "bg-block-mint" : "bg-block-sky")}>
                  <FormatIcon format={f.code} className="size-[18px]" />
                </span>
                <span className="min-w-0 pr-5">
                  <span className="block text-sm leading-tight font-semibold break-words">{f.label}</span>
                  {f.code === "ig_feed" && <span className="mt-0.5 block text-label text-muted">Maks {policy.feedSlideCap} slide</span>}
                  {f.liveReport && <span className="mt-0.5 block text-label text-muted">Kabari H-{policy.liveNoticeDays}</span>}
                </span>
                {on && (
                  <span className="absolute top-3 right-3 inline-flex size-5 items-center justify-center rounded-full bg-accent text-on-accent animate-pop-in">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {errors.format && <p className="mt-2 text-meta font-medium text-coral animate-fade-in">{errors.format}</p>}
      </section>

      {form.kind === "content" && (
        <section>
          <h3 className="title-block mb-3">Layanan</h3>
          <div role="radiogroup" aria-label="Layanan" aria-invalid={errors.service ? true : undefined} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <OptionCard
              selected={form.service === "design"}
              onClick={() => chooseService("design")}
              title="Desain dan unggah"
              body={`Tim DCM mendesain dari brief kamu, lalu mengunggah. Butuh ${policy.leadWorkdays} hari kerja.`}
              icon={<Wand2 className="size-5" />}
              tint="bg-block-amber"
            />
            <OptionCard
              selected={form.service === "upload_only"}
              onClick={() => chooseService("upload_only")}
              title="Unggah saja"
              body="Desain sudah jadi dari divisi. DCM mengecek lalu mengunggah sesuai jadwal."
              icon={<Upload className="size-5" />}
              tint="bg-block-sky"
            />
          </div>
          {errors.service && <p className="mt-2 text-meta font-medium text-coral animate-fade-in">{errors.service}</p>}
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2: title and schedule

export function DetailSection({
  form,
  set,
  errors,
  policy,
  issues,
  isAdmin,
  departments,
  programs,
}: {
  form: FormState;
  set: SetForm;
  errors: Errors;
  policy: Policy;
  issues: PolicyIssue[];
  isAdmin: boolean;
  departments: Department[];
  programs: Program[];
}) {
  const listId = useId();
  const today = todayWIB();
  const earliest = earliestPublishDate(today, policy);
  const format = FORMAT_BY_CODE[form.format];
  const unit = format ? UNIT_LABEL[format.unit].toLowerCase() : "slide";
  const deptPrograms = programs.filter((p) => p.active && (!form.department || !p.department || p.department === form.department));
  const multiDay = !!form.publishEnd;

  return (
    <div className="space-y-5">
      <TextField
        label="Judul konten"
        value={form.title}
        onChange={(e) => set({ title: e.target.value })}
        placeholder="Contoh: Open Recruitment Staf Eskalasi"
        maxLength={140}
        error={errors.title}
      />
      <div className="space-y-1.5">
        <TextField
          label="Program kerja"
          optional
          list={listId}
          value={form.program}
          onChange={(e) => set({ program: e.target.value })}
          placeholder="Pilih atau ketik nama proker"
          error={errors.program}
        />
        <datalist id={listId}>
          {deptPrograms.map((p) => (
            <option key={p.id} value={p.name} />
          ))}
        </datalist>
      </div>

      {isAdmin ? (
        <FieldShell id="dept" label="Divisi" error={errors.department}>
          <Chips label="Divisi" invalid={!!errors.department} value={form.department} onChange={(v) => set({ department: v })} options={departments.filter((d) => d.active).map((d) => ({ value: d.name, label: d.name }))} />
        </FieldShell>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-tile bg-surface px-4 py-3 text-sm ring-1 ring-line">
          <span className="text-muted">Divisi</span>
          <span className="font-semibold">{form.department || "Belum diatur di profil"}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          label={multiDay ? "Tayang mulai" : "Tanggal tayang"}
          type="date"
          min={isAdmin ? undefined : today}
          value={form.publishDate}
          onChange={(e) => set({ publishDate: e.target.value })}
          error={errors.publishDate}
          hint={form.service === "design" && !format?.liveReport ? `Paling cepat ${fmtDate(earliest)}.` : undefined}
        />
        <TextField label="Jam tayang" type="time" optional value={form.publishTime} onChange={(e) => set({ publishTime: e.target.value })} error={errors.publishTime} />
      </div>
      <Toggle
        checked={multiDay}
        onChange={(v) => set({ publishEnd: v ? form.publishEnd || (form.publishDate ? addDays(form.publishDate, 1) : "") : "" })}
        label="Tayang lebih dari satu hari"
        hint="Untuk rangkaian story atau live report beberapa hari."
      />
      {multiDay && (
        <TextField
          label="Tayang sampai"
          type="date"
          min={form.publishDate || undefined}
          value={form.publishEnd}
          onChange={(e) => set({ publishEnd: e.target.value })}
          error={errors.publishEnd}
        />
      )}
      <TextField
        label="Catatan jadwal"
        optional
        value={form.scheduleNote}
        onChange={(e) => set({ scheduleNote: e.target.value })}
        placeholder="Contoh: tayang setelah acara pembukaan selesai"
        error={errors.scheduleNote}
      />
      {format && format.maxUnits > 1 && (
        <TextField
          label={format.unit === "item" ? "Jumlah yang dibuat" : `Perkiraan jumlah ${unit}`}
          optional
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_COUNT}
          value={form.slidesCount ?? ""}
          onChange={(e) => set({ slidesCount: e.target.value ? Math.max(1, Number(e.target.value)) : null })}
          hint={form.format === "ig_feed" ? `Feed maksimal ${policy.feedSlideCap} slide termasuk cover.` : format.unit === "item" ? "Isi jumlah totalnya. Contoh: 104 untuk 104 ID card." : "Kalau kamu menulis isi per bagian di langkah berikutnya, jumlahnya dihitung otomatis."}
          error={errors.slidesCount}
        />
      )}
      {form.publishDate && <PolicyIssues issues={issues} isAdmin={isAdmin} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3: the brief

function SlideEditor({ form, set, errors, policy }: { form: FormState; set: SetForm; errors: Errors; policy: Policy }) {
  const format = FORMAT_BY_CODE[form.format];
  const unit = format ? UNIT_LABEL[format.unit] : "Slide";
  const max = format?.maxUnits ?? 10;
  const slides = form.slides;
  const update = (i: number, patch: Partial<FormSlide>) => set({ slides: slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const remove = (i: number) => set({ slides: slides.filter((_, j) => j !== i) });
  const overCap = form.format === "ig_feed" && slides.length > policy.feedSlideCap;
  // An upload finishes after the PJ may have typed elsewhere: apply it to the slides as they are then.
  const latest = useRef(slides);
  useLayoutEffect(() => {
    latest.current = slides;
  });
  const patchPhotos = (i: number, fn: (photos: SlidePhoto[]) => SlidePhoto[]) =>
    set({ slides: latest.current.map((s, j) => (j === i ? { ...s, photos: fn(s.photos ?? []) } : s)) });

  return (
    <div className="space-y-3">
      {slides.map((s, i) => (
        <div key={i} className="rounded-tile bg-mist p-4 animate-pop-in">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-bold">
              <span className="inline-flex size-7 items-center justify-center rounded-tag bg-surface text-label ring-1 ring-line tabular">{i + 1}</span>
              <span>
                {unit} {i + 1}
                {i === 0 && form.kind === "content" && max > 1 && <span className="font-medium text-muted">, cover</span>}
              </span>
            </span>
            {slides.length > 1 && (
              <button
                type="button"
                onClick={() => remove(i)}
                className="press relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-meta font-semibold text-coral after:absolute after:-inset-1 after:content-[''] hover:bg-coral-soft"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Hapus
              </button>
            )}
          </div>
          <div className="space-y-3">
            <TextAreaField
              label="Teks di desain"
              rows={3}
              value={s.copy}
              onChange={(e) => update(i, { copy: e.target.value })}
              placeholder={i === 0 ? "Judul besar, subjudul, tanggal acara" : "Isi teks untuk bagian ini"}
              error={errors[`slides.${i}.copy`]}
            />
            <TextAreaField
              label="Catatan visual"
              optional
              rows={2}
              value={s.notes}
              onChange={(e) => update(i, { notes: e.target.value })}
              placeholder="Foto yang dipakai, warna, ikon, atau susunan"
              error={errors[`slides.${i}.notes`]}
            />
            <TextField label="Link referensi" optional type="url" inputMode="url" value={s.ref} onChange={(e) => update(i, { ref: e.target.value })} placeholder="https://" error={errors[`slides.${i}.ref`]} />
            <SlidePhotos
              photos={s.photos ?? []}
              onAdd={(p) => patchPhotos(i, (list) => [...list, p].slice(0, PHOTOS_PER_SLIDE))}
              onRemove={(id) => patchPhotos(i, (list) => list.filter((x) => x.id !== id))}
              error={Object.entries(errors).find(([k]) => k.startsWith(`slides.${i}.photos`))?.[1]}
            />
          </div>
        </div>
      ))}
      {errors.slides && (
        <Notice tone="coral" icon={<CircleAlert className="size-4" />}>
          {errors.slides}
        </Notice>
      )}
      {overCap && (
        <Notice tone={policy.slideMode === "block" ? "coral" : "amber"} icon={<TriangleAlert className="size-4" />}>
          Feed maksimal {policy.feedSlideCap} slide termasuk cover. Gabungkan isi atau pecah jadi dua request.
        </Notice>
      )}
      {slides.length < max && (
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => set({ slides: [...slides, emptySlide()] })}>
          {slides.length ? `Tambah ${unit.toLowerCase()}` : `Tulis isi per ${unit.toLowerCase()}`}
        </Button>
      )}
    </div>
  );
}

/** Up to three photos for one slide, uploaded as soon as they are picked. */
function SlidePhotos({ photos, onAdd, onRemove, error }: { photos: SlidePhoto[]; onAdd: (p: SlidePhoto) => void; onRemove: (id: string) => void; error?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [failed, setFailed] = useState("");
  const room = PHOTOS_PER_SLIDE - photos.length - uploading;

  const pick = async (files: File[]) => {
    setFailed("");
    const take = files.slice(0, Math.max(0, room));
    if (files.length > take.length) setFailed(`Maksimal ${PHOTOS_PER_SLIDE} foto per slide.`);
    setUploading((n) => n + take.length);
    // One at a time, so the photos land in the order they were picked.
    for (const file of take) {
      try {
        onAdd(await uploadPhoto(file));
      } catch (err) {
        setFailed(err instanceof ApiError ? err.message : "Foto gagal di-upload. Coba lagi.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const message = failed || error;
  return (
    <div className="space-y-1.5">
      <p id={`${id}-label`} className="flex items-baseline gap-2 text-sm font-semibold text-ink">
        Foto
        <span className="text-label font-medium text-muted">Opsional</span>
      </p>
      <ul aria-labelledby={`${id}-label`} className="grid grid-cols-3 gap-2 sm:max-w-sm">
        {photos.map((p) => (
          <li key={p.id} className="relative aspect-square overflow-hidden rounded-tile bg-surface ring-1 ring-line">
            <PhotoThumb photo={p} />
            <button
              type="button"
              onClick={() => onRemove(p.id)}
              aria-label={`Hapus foto ${p.name}`}
              className="press absolute top-1.5 right-1.5 inline-flex size-8 items-center justify-center rounded-full bg-raised text-ink ring-1 ring-line after:absolute after:-inset-1.5 after:content-[''] hover:text-coral"
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
        {Array.from({ length: uploading }, (_, k) => (
          <li key={`uploading-${k}`} className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-tile bg-surface text-label text-muted ring-1 ring-line">
            <LoaderCircle className="size-5 animate-spin" aria-hidden />
            Mengupload
          </li>
        ))}
        {room > 0 && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="press flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-tile border border-dashed border-line text-meta font-semibold text-orbit-deep hover:bg-surface-hover"
            >
              <ImagePlus className="size-5" aria-hidden />
              Tambah foto
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void pick(files);
        }}
      />
      <p role={message ? "alert" : undefined} className={cx("text-meta", message ? "font-medium text-coral animate-fade-in" : "text-muted")}>
        {message || `Sampai ${PHOTOS_PER_SLIDE} foto, maksimal 15 MB per foto. Desainer menerima file aslinya.`}
      </p>
    </div>
  );
}

function ReferenceEditor({ form, set, errors }: { form: FormState; set: SetForm; errors: Errors }) {
  const refs = form.references;
  const update = (i: number, patch: Partial<{ label: string; url: string }>) => set({ references: refs.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <div className="space-y-2.5">
      {refs.map((r, i) => (
        <div key={i} className="flex items-start gap-2 animate-pop-in">
          <div className="grid grid-cols-1 flex-1 gap-2 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
            <input aria-label={`Nama referensi ${i + 1}`} value={r.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="Nama (opsional)" className={inputClass(false, "h-11")} />
            <div>
              <input
                aria-label={`Link referensi ${i + 1}`}
                type="url"
                inputMode="url"
                value={r.url}
                onChange={(e) => update(i, { url: e.target.value })}
                placeholder="https://"
                aria-invalid={errors[`references.${i}.url`] ? true : undefined}
                className={inputClass(!!errors[`references.${i}.url`], "h-11")}
              />
              {errors[`references.${i}.url`] && <p className="mt-1 text-meta font-medium text-coral">{errors[`references.${i}.url`]}</p>}
            </div>
          </div>
          <button
            type="button"
            aria-label={`Hapus referensi ${i + 1}`}
            onClick={() => set({ references: refs.filter((_, j) => j !== i) })}
            className="press relative mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted after:absolute after:-inset-1 after:content-[''] hover:bg-coral-soft hover:text-coral"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      {refs.length < 12 && (
        <Button variant="ghost" size="sm" icon={<Link2 className="size-4" />} onClick={() => set({ references: [...refs, { label: "", url: "" }] })}>
          Tambah link referensi
        </Button>
      )}
    </div>
  );
}

export function BriefSection({
  form,
  set,
  errors,
  policy,
  templateUrl = "",
}: {
  form: FormState;
  set: SetForm;
  errors: Errors;
  policy: Policy;
  /** The brief template DCM set in Pengaturan, if any. */
  templateUrl?: string;
}) {
  const uploadOnly = form.service === "upload_only";
  const template = !uploadOnly && templateUrl ? templateCopyUrl(templateUrl) : "";
  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-4 sm:p-5">
        <TextField
          label={uploadOnly ? "Link materi desain" : "Link brief"}
          optional={!uploadOnly}
          type="url"
          inputMode="url"
          value={form.briefUrl}
          onChange={(e) => set({ briefUrl: e.target.value })}
          placeholder="https://docs.google.com/..."
          hint={
            uploadOnly
              ? "Folder Drive atau file desain final. Pastikan aksesnya terbuka untuk tim DCM."
              : template
                ? "Sudah punya brief di Google Docs? Tempel link-nya. Kalau belum, salin template DCM, isi, lalu tempel link salinannya. Bisa juga tulis brief di bawah."
                : "Sudah punya brief di Google Docs? Tempel link-nya. Kalau belum, tulis brief di bawah."
          }
          error={errors.briefUrl}
        />
        {template && (
          <a href={template} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md")}>
            <Copy className="size-4" aria-hidden />
            Salin template brief
          </a>
        )}
      </Card>

      {!uploadOnly && (
        <Card className="space-y-4 p-4 sm:p-5">
          <div>
            <h3 className="text-title font-bold">Isi desain</h3>
            <p className="mt-0.5 text-meta text-muted">Tulis teks yang harus muncul di setiap bagian. Desainer menyalin teks ini apa adanya.</p>
          </div>
          <SlideEditor form={form} set={set} errors={errors} policy={policy} />
          <TextAreaField
            label="Arahan desain"
            optional
            rows={3}
            value={form.briefText}
            onChange={(e) => set({ briefText: e.target.value })}
            placeholder="Tujuan konten, nuansa, warna, elemen wajib (logo mitra, QR, dsb.)"
            error={errors.briefText}
          />
        </Card>
      )}

      {form.kind === "content" && (
        <Card className="p-4 sm:p-5">
          <TextAreaField
            label="Caption"
            optional
            rows={4}
            value={form.caption}
            onChange={(e) => set({ caption: e.target.value })}
            placeholder="Caption lengkap dengan hashtag dan mention"
            hint={`${form.caption.length} dari 2.200 karakter`}
            error={errors.caption}
          />
        </Card>
      )}

      <Card className="space-y-4 p-4 sm:p-5">
        <TextField
          label="Folder aset"
          optional
          type="url"
          inputMode="url"
          value={form.assetsUrl}
          onChange={(e) => set({ assetsUrl: e.target.value })}
          placeholder="https://drive.google.com/drive/folders/..."
          hint="Foto, logo mitra, atau file lain yang harus dipakai."
          error={errors.assetsUrl}
        />
        <FieldShell id="refs" label="Referensi desain" optional>
          <ReferenceEditor form={form} set={set} errors={errors} />
        </FieldShell>
        <TextAreaField label="Catatan untuk DCM" optional rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} error={errors.notes} />
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Review

export function ReviewList({ form }: { form: FormState }) {
  const format = FORMAT_BY_CODE[form.format];
  const written = form.slides.filter((s) => s.copy.trim()).length;
  const count = effectiveSlides(form);
  const rows: Array<[string, string]> = [
    ["Jenis", `${KIND_LABEL[form.kind]}${form.kind === "content" ? `, ${form.service === "design" ? "desain dan unggah" : "unggah saja"}` : ""}`],
    ["Format", format?.label ?? "Belum dipilih"],
    ...(format && count ? ([["Jumlah", countLabel(format.code, count)]] as Array<[string, string]>) : []),
    ["Judul", form.title || "Belum diisi"],
    ["Proker", form.program || "Tidak diisi"],
    ["Divisi", form.department || "Belum dipilih"],
    [
      "Jadwal tayang",
      form.publishDate
        ? `${fmtDateLong(form.publishDate)}${form.publishEnd ? ` sampai ${fmtDate(form.publishEnd)}` : ""}${form.publishTime ? `, ${form.publishTime.replace(":", ".")} WIB` : ""}`
        : "Belum dipilih",
    ],
    ["Brief", [form.briefUrl && "link brief", written && `${written} ${format ? UNIT_LABEL[format.unit].toLowerCase() : "bagian"} ditulis`, form.briefText && "arahan desain"].filter(Boolean).join(", ") || "Belum ada"],
  ];
  return (
    <dl className="divide-y divide-line">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 py-3 text-sm sm:grid-cols-[140px_minmax(0,1fr)]">
          <dt className="text-muted">{k}</dt>
          <dd className="font-semibold break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
