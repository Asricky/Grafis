"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { command } from "@/app/actions";
import {
  type RequestRow,
  type Profile,
  dateLabel,
  driveUrl,
} from "@/lib/domain";
import type {
  Asset,
  Deliverable,
  ReviewVersion,
  Mapping,
  Comment,
  Archive,
} from "@/lib/models";
export default function ReviewPanel({
  request: r,
  profile: p,
  assets,
  outputs,
  versions,
  mappings,
  comments,
  archives,
  canPublish,
  canWork,
  authors,
}: {
  request: RequestRow;
  profile: Profile;
  assets: Asset[];
  outputs: Deliverable[];
  versions: ReviewVersion[];
  mappings: Mapping[];
  comments: Comment[];
  archives: Archive[];
  canPublish: boolean;
  canWork: boolean;
  authors: Record<string, string>;
}) {
  const router = useRouter();
  const [version, setVersion] = useState(versions[0]?.id ?? "");
  const [output, setOutput] = useState(outputs[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const selected = versions.find((v) => v.id === version);
  const mapping = mappings.find(
    (m) => m.review_version_id === version && m.deliverable_id === output,
  );
  const asset = assets.find((a) => a.id === mapping?.asset_id);
  const run = (action: string, extra: Record<string, unknown>) =>
    start(async () => {
      const result = await command(action, {
        request_id: r.id,
        expected_version: r.row_version,
        ...extra,
      });
      if (result.error) setError(result.error);
      else {
        setError("");
        router.refresh();
      }
    });
  async function addAsset(form: FormData) {
    setUploading(true);
    setError("");
    form.set("request_id", r.id);
    form.set("purpose", "review");
    try {
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "File gagal disimpan.");
    } finally {
      setUploading(false);
    }
  }
  return (
    <section className="review-section" id="review">
      <div className="section-title">
        <div>
          <span className="eyebrow">DESIGN REVIEW</span>
          <h2>Hasil desain</h2>
        </div>
        {versions.length > 0 && (
          <label>
            Versi
            <select
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  V{v.version_no}
                  {v.id === r.accepted_version_id ? " · Final" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {selected ? (
        <>
          <p className="muted">
            V{selected.version_no} · {dateLabel(selected.published_at)} WIB{" "}
            {selected.note && `· ${selected.note}`}
          </p>
          <div
            className="output-tabs"
            role="tablist"
            aria-label="Output desain"
          >
            {outputs.map((o) => (
              <button
                role="tab"
                aria-selected={output === o.id}
                key={o.id}
                className={output === o.id ? "selected" : ""}
                onClick={() => setOutput(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div className="preview-area">
            {asset ? (
              asset.drive_url ? (
                <div className="empty-state">
                  <h3>{asset.filename}</h3>
                  <a
                    className="button"
                    href={asset.drive_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Buka di Google Drive
                  </a>
                  <p className="muted">
                    Akses Drive belum diverifikasi melalui API.
                  </p>
                </div>
              ) : asset.mime_type?.startsWith("image/") ? (
                <img
                  src={`/api/assets/${asset.id}`}
                  alt={
                    outputs.find((o) => o.id === output)?.label ??
                    "Preview desain"
                  }
                />
              ) : (
                <div className="empty-state">
                  <p>
                    {asset.filename}
                    {mapping?.page_number
                      ? ` · halaman ${mapping.page_number}`
                      : ""}
                  </p>
                  <a
                    className="button"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={`/api/assets/${asset.id}`}
                  >
                    Unduh PDF privat
                  </a>
                </div>
              )
            ) : (
              <p className="muted">Preview belum tersedia.</p>
            )}
          </div>
          <div className="comments">
            <h3>Diskusi versi ini</h3>
            {comments
              .filter(
                (c) =>
                  c.review_version_id === version &&
                  (!c.deliverable_id || c.deliverable_id === output),
              )
              .map((c) => (
                <article
                  className={
                    c.visibility === "internal" ? "comment internal" : "comment"
                  }
                  key={c.id}
                >
                  <div>
                    <strong>
                      {c.author_id === p.id
                        ? "Anda"
                        : (authors[c.author_id] ?? "Anggota") +
                          (c.visibility === "internal" ? " · internal" : "")}
                    </strong>
                    <time>{dateLabel(c.created_at)}</time>
                  </div>
                  <p>{c.body}</p>
                  <small>
                    {c.deliverable_id
                      ? outputs.find((o) => o.id === c.deliverable_id)?.label
                      : "Seluruh versi"}
                  </small>
                </article>
              ))}
            <form
              className="stack"
              action={(form) =>
                run("comment", {
                  version_id: version,
                  deliverable_id:
                    form.get("scope") === "output" ? output : null,
                  body: form.get("body"),
                  visibility: form.get("visibility") ?? "shared",
                })
              }
            >
              <label>
                Komentar
                <textarea name="body" required maxLength={5000} />
              </label>
              <div className="inline-actions">
                <select name="scope" aria-label="Target komentar">
                  <option value="output">Output terpilih</option>
                  <option value="all">Seluruh versi</option>
                </select>
                {p.role !== "requester" && (
                  <select name="visibility" aria-label="Visibilitas komentar">
                    <option value="shared">Bersama requester</option>
                    <option value="internal">Internal DCM</option>
                  </select>
                )}
                <button disabled={pending}>Kirim komentar</button>
              </div>
            </form>
          </div>
          {p.id === r.requester_id &&
            r.status === "IN_REVIEW" &&
            version === versions[0]?.id && (
              <div className="review-decision">
                <h3>Keputusan untuk seluruh V{selected.version_no}</h3>
                <form
                  className="stack"
                  action={(form) =>
                    run("approve", {
                      version_id: version,
                      checked: form.get("checked") === "on",
                    })
                  }
                >
                  <label className="check-label">
                    <input type="checkbox" name="checked" required />
                    Saya menyetujui seluruh hasil desain versi ini.
                  </label>
                  <button className="primary" disabled={pending}>
                    Konfirmasi persetujuan
                  </button>
                </form>
                <details>
                  <summary>Minta revisi</summary>
                  <form
                    className="stack"
                    action={(f) =>
                      run("revision", {
                        version_id: version,
                        reason: f.get("reason"),
                        revision_kind: f.get("revision_kind"),
                      })
                    }
                  >
                    <label>
                      Kategori revisi
                      <select name="revision_kind" required>
                        <option value="">Pilih kategori</option>
                        <option value="design">Desain</option>
                        <option value="copy">Copywriting / informasi</option>
                        <option value="both">Desain dan copywriting</option>
                      </select>
                    </label>
                    <label>
                      Alasan revisi
                      <textarea name="reason" required minLength={3} />
                    </label>
                    <button disabled={pending}>Kirim permintaan revisi</button>
                  </form>
                </details>
              </div>
            )}
        </>
      ) : (
        <div className="empty-state compact">
          <h3>Belum ada versi untuk direview</h3>
          <p>Hasil desain akan muncul setelah PIC menerbitkan versi lengkap.</p>
        </div>
      )}
      {canWork && r.status === "IN_PROGRESS" && (
        <details open={!versions.length} className="production-panel">
          <summary>Siapkan versi review</summary>
          <div className="stack">
            <form action={addAsset} className="stack">
              <label>
                Upload preview privat
                <input
                  type="file"
                  name="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  required
                />
              </label>
              <button disabled={uploading}>
                {uploading ? "Mengunggah…" : "Upload file"}
              </button>
            </form>
            <form
              className="stack separated"
              action={(f) => {
                if (!driveUrl.safeParse(f.get("drive_url")).success) {
                  setError("Gunakan URL file/folder Google Drive.");
                  return;
                }
                void addAsset(f);
              }}
            >
              <label>
                Nama output
                <input name="filename" required />
              </label>
              <label>
                Tautan Drive terbatas
                <input type="url" name="drive_url" required />
              </label>
              <button disabled={uploading}>Tambahkan tautan Drive</button>
            </form>
            {canPublish && (
              <form
                className="stack separated"
                action={(f) =>
                  run("publish", {
                    note: f.get("note"),
                    mappings: outputs.map((o) => ({
                      deliverable_id: o.id,
                      asset_id: f.get(o.id),
                      page_number: f.get(`page_${o.id}`)
                        ? Number(f.get(`page_${o.id}`))
                        : null,
                    })),
                  })
                }
              >
                <h3>Petakan seluruh {outputs.length} output</h3>
                {outputs.map((o) => (
                  <div key={o.id} className="mapping-row">
                    <label>
                      {o.label}
                      <select name={o.id} required>
                        <option value="">Pilih asset</option>
                        {assets
                          .filter((a) => a.purpose === "review" && a.ready)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.filename}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Halaman PDF
                      <input
                        name={`page_${o.id}`}
                        type="number"
                        min={1}
                        placeholder="Opsional"
                      />
                    </label>
                  </div>
                ))}
                <label>
                  Catatan versi
                  <textarea name="note" maxLength={2000} />
                </label>
                <button className="primary" disabled={pending}>
                  Terbitkan versi lengkap
                </button>
              </form>
            )}
          </div>
        </details>
      )}
      {r.status === "COMPLETED" && (
        <div className="archive-section">
          <h3>Arsip final</h3>
          {archives.find((a) => a.review_version_id === r.accepted_version_id)
            ?.status === "succeeded" ? (
            <p className="success">
              Dikonfirmasi manual oleh DCM ·{" "}
              <a
                href={
                  archives.find(
                    (a) => a.review_version_id === r.accepted_version_id,
                  )?.drive_url ?? "#"
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                Buka arsip
              </a>
            </p>
          ) : (
            <p className="notice">
              Persetujuan tersimpan. Arsip Drive final masih perlu dikonfirmasi.
            </p>
          )}
          {canPublish && (
            <form
              className="stack"
              action={(f) =>
                run("archive", {
                  drive_url: f.get("drive_url"),
                  checked: f.get("checked") === "on",
                })
              }
            >
              <label>
                Tautan arsip versi final
                <input name="drive_url" type="url" required />
              </label>
              <label className="check-label">
                <input name="checked" type="checkbox" required />
                Saya telah memeriksa versi final dan akses Drive terbatas yang
                sesuai.
              </label>
              <button disabled={pending}>Catat konfirmasi manual</button>
            </form>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
