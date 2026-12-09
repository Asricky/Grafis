"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Plus,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Save,
  Send,
  Paperclip,
  Link as LinkIcon,
} from "lucide-react";
import {
  type Brief,
  type Profile,
  type RequestRow,
  type Reference,
  type TemplateConfig,
  type OptionKey,
  newBrief,
  newUnit,
  duplicateUnit,
  unitModes,
  modeLabels,
  plain,
  fromWib,
  toWib,
  https,
  validateSubmission,
} from "@/lib/domain";
import { command, previewPolicy } from "@/app/actions";
import { RichEditor } from "./rich-text";
import ExtensionFields from "./extension-fields";
import type { Format, Program } from "@/lib/eskalasi";
import { policyLabels, type PolicyIssue } from "@/lib/eskalasi";

export function ReferenceEditor({
  value,
  onChange,
  requestId,
}: {
  value: Reference[];
  onChange: (v: Reference[]) => void;
  requestId: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    setError("");
    const data = new FormData();
    data.set("file", file);
    data.set("request_id", requestId);
    data.set("purpose", "reference");
    try {
      const res = await fetch("/api/assets", { method: "POST", body: data });
      const json = await res.json();
      if (!res.ok) throw Error(json.error);
      onChange([
        ...value,
        {
          id: crypto.randomUUID(),
          label: file.name,
          external_url: null,
          asset_id: json.id,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload gagal");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="references-editor">
      {value.map((r, i) => (
        <div className="reference-row" key={r.id}>
          <LinkIcon size={15} />
          <input
            aria-label={`Label referensi ${i + 1}`}
            value={r.label}
            placeholder="Label referensi"
            onChange={(e) =>
              onChange(
                value.map((x) =>
                  x.id === r.id ? { ...x, label: e.target.value } : x,
                ),
              )
            }
          />
          {r.external_url !== null ? (
            <input
              aria-label={`URL referensi ${i + 1}`}
              type="url"
              placeholder="https://…"
              value={r.external_url}
              onChange={(e) =>
                onChange(
                  value.map((x) =>
                    x.id === r.id ? { ...x, external_url: e.target.value } : x,
                  ),
                )
              }
            />
          ) : (
            <a
              href={`/api/assets/${r.asset_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="file-link"
            >
              Lihat file privat
              {/\.(png|jpe?g|webp)$/i.test(r.label) && (
                <img
                  width={90}
                  height={66}
                  style={{ objectFit: "contain", display: "block" }}
                  src={`/api/assets/${r.asset_id}`}
                  alt={r.label}
                />
              )}
            </a>
          )}
          <button
            className="icon-button"
            type="button"
            aria-label="Hapus referensi"
            onClick={() => onChange(value.filter((x) => x.id !== r.id))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <div className="inline-actions">
        <button
          type="button"
          className="text-button"
          disabled={value.length >= 20}
          onClick={() =>
            onChange([
              ...value,
              {
                id: crypto.randomUUID(),
                label: "",
                external_url: "",
                asset_id: null,
              },
            ])
          }
        >
          <Plus size={15} />
          Tautan
        </button>
        <label className="text-button file-picker">
          <Paperclip size={15} />
          {busy ? "Mengunggah…" : "File referensi"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            disabled={busy || value.length >= 20}
            onChange={(e) => {
              if (e.target.files?.[0]) void upload(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export default function RequestForm({
  request,
  profile,
  department,
  template,
  catalog,
}: {
  request: RequestRow;
  profile: Profile;
  department: string;
  template: TemplateConfig;
  catalog?: { formats: Format[]; programs: Program[] };
}) {
  const router = useRouter();
  const sectionPosition = (name: string) =>
    (
      template.sectionOrder ?? ["informasi", "detail", "content", "caption"]
    ).indexOf(name);
  const [policyPreview, setPolicyPreview] = useState<PolicyIssue[] | null>(
    null,
  );
  const [brief, setBrief] = useState<Brief>(
    request.brief.units ? request.brief : newBrief(),
  );
  const [version, setVersion] = useState(request.row_version);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [drag, setDrag] = useState<string | null>(null);
  const mode =
    template.unitModes[brief.request_type_code] ??
    unitModes[brief.request_type_code] ??
    "item";
  const modeLabel = modeLabels[mode];
  const change = <K extends keyof Brief>(key: K, value: Brief[K]) =>
    setBrief((b) => ({ ...b, [key]: value }));
  const updateUnit = (id: string, changes: Partial<Brief["units"][number]>) =>
    setBrief((b) => ({
      ...b,
      units: b.units.map((u) => (u.id === id ? { ...u, ...changes } : u)),
    }));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= brief.units.length) return;
    const units = [...brief.units];
    units.splice(to, 0, units.splice(from, 1)[0]);
    change("units", units);
  };
  function select(key: OptionKey, label: string, required = false) {
    return (
      <label>
        {label}
        {required && " *"}
        <select
          value={brief[key]}
          onChange={(e) => {
            if (
              key === "content_kind_code" &&
              e.target.value === "non_content" &&
              template.hide_non_content_caption &&
              plain(brief.caption_doc).trim() &&
              !confirm(
                "Caption akan dikosongkan saat Non-Content disimpan. Lanjutkan?",
              )
            )
              return;
            if (
              key === "request_type_code" &&
              brief.units.some(
                (u) => plain(u.copy_doc) || plain(u.notes_doc),
              ) &&
              template.unitModes[e.target.value] !== mode &&
              !confirm(
                "Mode konten berubah. Copywriting dan referensi akan tetap disimpan. Lanjutkan?",
              )
            )
              return;
            change(key, e.target.value);
          }}
        >
          <option value="">Pilih {label.toLowerCase()}</option>
          {template.options[key].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  async function save(submit: boolean) {
    setErrors([]);
    setMessage("");
    const invalid = brief.units
      .flatMap((u) => u.references)
      .concat(brief.references)
      .some(
        (r) =>
          !r.label ||
          (r.external_url !== null && !https.safeParse(r.external_url).success),
      );
    if (invalid) {
      setErrors(["Lengkapi label dan URL HTTPS setiap referensi."]);
      return;
    }
    if (submit) {
      const found = validateSubmission(
        brief,
        new Date(),
        request.submitted_brief ?? undefined,
        template,
      );
      if (found.length) {
        setErrors(found);
        return;
      }
    }
    const result = await command(submit ? "submit" : "save", {
      request_id: request.id,
      expected_version: version,
      brief,
    });
    if (result.error) {
      setErrors([result.error]);
      return;
    }
    setVersion(result.data.row_version);
    setMessage("Draft tersimpan.");
    if (submit) {
      router.push(`/requests/${request.id}`);
      router.refresh();
    }
  }
  return (
    <div className="form-width">
      <Link href="/requests" className="back-link">
        Request Saya /{" "}
        {request.status === "NEEDS_INFO" ? "Lengkapi brief" : "Request baru"}
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CONTENT REQUEST</span>
          <h1>
            {request.status === "NEEDS_INFO"
              ? "Lengkapi informasi"
              : "Ceritakan kebutuhanmu."}
          </h1>
          <p className="muted">
            Brief yang jelas membantu tim mewujudkan idemu.
          </p>
        </div>
        <span className="status status-draft">Draft</span>
      </div>
      <form
        className="brief-edit-form"
        onSubmit={(e) => {
          e.preventDefault();
          start(() => save(true));
        }}
      >
        <section
          className="form-section"
          style={{ order: sectionPosition("informasi") }}
        >
          <div className="section-heading">
            <span className="section-step">01</span>
            <div>
              <h2>Informasi Konten</h2>
              <p>Identitas pemohon dan judul request.</p>
            </div>
          </div>
          <label>
            Judul *
            <input
              value={brief.title}
              maxLength={200}
              placeholder="Contoh: Cerita relawan — edisi Desember"
              onChange={(e) => change("title", e.target.value)}
            />
          </label>
          <div className="identity-strip">
            <div>
              <span>PIC Requester</span>
              <strong>{profile.full_name}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{profile.email}</strong>
            </div>
            <div>
              <span>Departemen</span>
              <strong>{department}</strong>
            </div>
          </div>
        </section>
        <section
          className="form-section"
          style={{ order: sectionPosition("detail") }}
        >
          <div className="section-heading">
            <span className="section-step">02</span>
            <div>
              <h2>Detail Konten</h2>
              <p>Format, tujuan, dan jadwal yang direncanakan.</p>
            </div>
          </div>
          <div className="form-grid">
            {catalog && (
              <>
                <label>
                  Program Kerja
                  <select
                    value={brief.work_program_id ?? ""}
                    onChange={(e) =>
                      change("work_program_id", e.target.value || null)
                    }
                  >
                    <option value="">Tanpa proker · ad hoc</option>
                    {catalog.programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.period ? " · " + p.period : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Format
                  <select
                    value={brief.format_code ?? ""}
                    onChange={(e) => {
                      const f = catalog.formats.find(
                        (f) => f.code === e.target.value,
                      );
                      if (
                        f &&
                        brief.units.some((u) => plain(u.copy_doc)) &&
                        !confirm(
                          "Format akan menyesuaikan Request/Channel/Jenis. Konten tetap disimpan. Lanjutkan?",
                        )
                      )
                        return;
                      setBrief((b) => ({
                        ...b,
                        format_code: f?.code ?? null,
                        ...(f
                          ? {
                              request_type_code: f.request_type,
                              channel_code: f.channel ?? b.channel_code,
                              content_kind_code: f.content_kind,
                            }
                          : {}),
                      }));
                    }}
                  >
                    <option value="">Pilih format (opsional)</option>
                    {catalog.formats
                      .filter(
                        (f) =>
                          !brief.content_kind_code ||
                          f.content_kind === brief.content_kind_code,
                      )
                      .map((f) => (
                        <option key={f.code} value={f.code}>
                          {f.label}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="full">
                  Link Brief Eksternal (opsional)
                  <input
                    type="url"
                    value={brief.external_brief_url ?? ""}
                    placeholder="https://…"
                    onChange={(e) =>
                      change("external_brief_url", e.target.value || null)
                    }
                  />
                </label>
                {brief.format_code === "live_report" && (
                  <label>
                    Tanggal kegiatan / coverage (WIB)
                    <input
                      type="datetime-local"
                      value={toWib(brief.coverage_at)}
                      onChange={(e) =>
                        change("coverage_at", fromWib(e.target.value))
                      }
                    />
                    <small>
                      Output berupa rencana/aset liputan; bukan publikasi
                      otomatis.
                    </small>
                  </label>
                )}
              </>
            )}
            {select("request_type_code", "Request", true)}
            {select("channel_code", "Channel", true)}
            {select("content_kind_code", "Jenis", true)}
            <label>
              Ads *
              <select
                value={brief.is_ads === null ? "" : String(brief.is_ads)}
                onChange={(e) =>
                  change(
                    "is_ads",
                    e.target.value === "" ? null : e.target.value === "true",
                  )
                }
              >
                <option value="">Pilih ads</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
            <label>
              Size
              {(brief.request_type_code === "physical" ||
                brief.channel_code === "physical") &&
                " *"}
              <input
                value={brief.size_text}
                placeholder="Ukuran dan satuan"
                onChange={(e) => change("size_text", e.target.value)}
              />
            </label>
            {select(
              "orientation_code",
              "Orientation",
              brief.request_type_code === "physical" ||
                brief.channel_code === "physical",
            )}
            {brief.request_type_code === "others" && (
              <label className="full">
                Deskripsi Others *
                <textarea
                  value={brief.other_request_text}
                  onChange={(e) => change("other_request_text", e.target.value)}
                />
              </label>
            )}
            <label>
              Upload Date & Time (WIB)
              <input
                type="datetime-local"
                value={toWib(brief.upload_at)}
                onChange={(e) => change("upload_at", fromWib(e.target.value))}
              />
              <small>Rencana publikasi konten.</small>
            </label>
            <label>
              Deadline pengerjaan (WIB) *
              <input
                type="datetime-local"
                value={toWib(brief.requested_due_at)}
                onChange={(e) =>
                  change("requested_due_at", fromWib(e.target.value))
                }
              />
              <small>Waktu desain diharapkan selesai.</small>
            </label>
          </div>
        </section>
        <div
          className="policy-notice"
          style={{ order: sectionPosition("detail") }}
        >
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await previewPolicy(request.id, brief);
                if (result.error) setErrors([result.error]);
                else setPolicyPreview(result.data as PolicyIssue[]);
              })
            }
          >
            Periksa acuan tanggal & konten
          </button>
          {policyPreview !== null &&
            (policyPreview.length ? (
              <ul>
                {policyPreview.map((p, i) => (
                  <li key={i}>
                    <strong>{policyLabels[p.rule] ?? p.rule}</strong>:{" "}
                    {p.message} ({p.mode})
                  </li>
                ))}
              </ul>
            ) : (
              <p>Tidak ada peringatan yang dapat dihitung dari isian ini.</p>
            ))}
        </div>
        <section
          className="form-section"
          style={{ order: sectionPosition("content") }}
        >
          <div className="section-heading">
            <span className="section-step">03</span>
            <div>
              <h2>The Content</h2>
              <p>
                {brief.units.length} {modeLabel.toLowerCase()} ·{" "}
                {mode === "scene"
                  ? "1 video output"
                  : `${brief.units.length} output desain`}
              </p>
            </div>
          </div>
          {!!template.extensionFields?.length && (
            <div className="form-section">
              <h3>Detail tambahan</h3>
              <ExtensionFields
                fields={template.extensionFields}
                values={brief.extensions ?? {}}
                onChange={(key, value) =>
                  change("extensions", { ...brief.extensions, [key]: value })
                }
              />
            </div>
          )}
          <details className="global-guidelines">
            <summary>Global Design Guidelines & referensi bersama</summary>
            <div className="stack">
              <RichEditor
                label="Global Design Guidelines"
                value={brief.global_guidelines_doc}
                onChange={(v) => change("global_guidelines_doc", v)}
              />
              <ReferenceEditor
                requestId={request.id}
                value={brief.references}
                onChange={(v) => change("references", v)}
              />
            </div>
          </details>
          <div className="unit-table-head">
            <span>{modeLabel}</span>
            <span>Copywriting</span>
            <span>Notes / Referensi</span>
          </div>
          {brief.units.map((u, i) => (
            <article
              className="unit-row"
              key={u.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                const from = brief.units.findIndex((x) => x.id === drag);
                if (from >= 0) move(from, i);
                setDrag(null);
              }}
            >
              <div className="unit-label">
                <div className="inline-actions">
                  <span
                    draggable
                    onDragStart={() => setDrag(u.id)}
                    title="Geser untuk mengurutkan"
                  >
                    <GripVertical size={16} />
                  </span>
                  <strong>
                    {modeLabel} {i + 1}
                  </strong>
                </div>
                <input
                  aria-label={`Judul ${modeLabel} ${i + 1}`}
                  placeholder="Judul opsional"
                  value={u.title}
                  onChange={(e) => updateUnit(u.id, { title: e.target.value })}
                />
                <div className="unit-tools">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Naikkan ${modeLabel} ${i + 1}`}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Turunkan ${modeLabel} ${i + 1}`}
                    disabled={i === brief.units.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ChevronDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Duplikat ${modeLabel} ${i + 1}`}
                    disabled={brief.units.length >= template.max_units}
                    onClick={() => {
                      const units = [...brief.units];
                      units.splice(i + 1, 0, duplicateUnit(u));
                      change("units", units);
                    }}
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Hapus ${modeLabel} ${i + 1}`}
                    onClick={() => {
                      if (confirm("Hapus unit konten ini?"))
                        change(
                          "units",
                          brief.units.filter((x) => x.id !== u.id),
                        );
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    setCollapsed((x) =>
                      x.includes(u.id)
                        ? x.filter((id) => id !== u.id)
                        : [...x, u.id],
                    )
                  }
                >
                  {collapsed.includes(u.id) ? "Buka" : "Ringkas"}
                </button>
              </div>
              {!collapsed.includes(u.id) && (
                <>
                  <div className="unit-copy">
                    <span className="mobile-label">Copywriting</span>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={u.no_copywriting}
                        onChange={(e) =>
                          updateUnit(u.id, { no_copywriting: e.target.checked })
                        }
                      />
                      Tanpa copywriting
                    </label>
                    {!u.no_copywriting && (
                      <RichEditor
                        label={`Copywriting ${modeLabel} ${i + 1}`}
                        value={u.copy_doc}
                        onChange={(v) => updateUnit(u.id, { copy_doc: v })}
                      />
                    )}
                  </div>
                  <div className="unit-notes">
                    <span className="mobile-label">Notes / Referensi</span>
                    <RichEditor
                      label={`Notes ${modeLabel} ${i + 1}`}
                      value={u.notes_doc}
                      onChange={(v) => updateUnit(u.id, { notes_doc: v })}
                    />
                    <ReferenceEditor
                      requestId={request.id}
                      value={u.references}
                      onChange={(v) => updateUnit(u.id, { references: v })}
                    />
                  </div>
                </>
              )}
            </article>
          ))}
          <button
            type="button"
            className="add-unit"
            disabled={brief.units.length >= template.max_units}
            onClick={() => change("units", [...brief.units, newUnit()])}
          >
            <Plus size={18} />
            Tambah {modeLabel.toLowerCase()}
          </button>
        </section>
        {!(
          brief.content_kind_code === "non_content" &&
          template.hide_non_content_caption
        ) && (
          <section
            className="form-section"
            style={{ order: sectionPosition("caption") }}
          >
            <div className="section-heading">
              <span className="section-step">04</span>
              <div>
                <h2>
                  Caption <small>Opsional</small>
                </h2>
                <p>Caption publikasi, hashtag, dan tautan.</p>
              </div>
            </div>
            <RichEditor
              label="Caption"
              value={brief.caption_doc}
              onChange={(v) => change("caption_doc", v)}
            />
          </section>
        )}
        {errors.length > 0 && (
          <div role="alert" className="error error-block">
            {errors.map((e, i) => (
              <p key={i}>{e}</p>
            ))}
          </div>
        )}
        {message && (
          <p role="status" className="success">
            {message}
          </p>
        )}
        <div className="form-actions">
          <span className="muted">
            {request.status === "NEEDS_INFO"
              ? "Tanggal lama yang tidak diubah tetap dipertahankan."
              : "Draft hanya terlihat oleh Anda."}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(() => save(false))}
          >
            <Save size={17} />
            Simpan draft
          </button>
          <button className="primary" type="submit" disabled={pending}>
            <Send size={16} />
            {pending ? "Menyimpan…" : "Ajukan request"}
          </button>
        </div>
      </form>
    </div>
  );
}
