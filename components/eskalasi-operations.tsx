"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { command, eskalasiAdmin } from "@/app/actions";
import {
  dateLabel,
  fromWib,
  toWib,
  type Profile,
  type RequestRow,
} from "@/lib/domain";
import {
  policyLabels,
  publicationLabels,
  type Operation,
  type Publication,
} from "@/lib/eskalasi";
import type { Member } from "@/lib/queries";
export default function EskalasiOperations({
  request: r,
  profile,
  operations,
  publication,
  members,
}: {
  request: RequestRow;
  profile: Profile;
  operations: Operation[];
  publication: Publication | null;
  members: Member[];
}) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const staff = profile.role !== "requester";
  const canPublish =
    profile.role === "super_admin" ||
    operations.some(
      (a) =>
        a.member_id === profile.id && a.responsibility === "social_publisher",
    );
  const run = (action: string, extra: Record<string, unknown>) =>
    start(async () => {
      const result = await command(action, {
        request_id: r.id,
        expected_version: r.row_version,
        ...extra,
      });
      setMessage(result.error ?? "Perubahan tersimpan.");
      if (!result.error) router.refresh();
    });
  return (
    <section className="eskalasi-context">
      <h2>Koordinasi & publikasi</h2>
      <dl className="metadata-grid">
        {(["content_coordinator", "social_publisher"] as const).map((duty) => (
          <div key={duty}>
            <dt>
              {duty === "content_coordinator" ? "PJ Content" : "PJ Sosmed"}
            </dt>
            <dd>
              {members.find(
                (m) =>
                  m.id ===
                  operations.find((a) => a.responsibility === duty)?.member_id,
              )?.full_name ?? "Belum ditetapkan"}
            </dd>
          </div>
        ))}
        <div>
          <dt>Publikasi</dt>
          <dd>
            {publication
              ? publicationLabels[publication.state]
              : "Belum ada catatan publikasi"}
          </dd>
        </div>
        <div>
          <dt>Rencana posting / print (WIB)</dt>
          <dd>{dateLabel(publication?.planned_at ?? r.upload_at)}</dd>
        </div>
        {publication?.actual_published_at && (
          <div>
            <dt>Aktual · dicatat manual (WIB)</dt>
            <dd>
              {dateLabel(publication.actual_published_at)}
              <br />
              {publication.posting_url && (
                <a
                  href={publication.posting_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Tautan publikasi · belum diverifikasi eksternal
                </a>
              )}
            </dd>
          </div>
        )}
      </dl>
      {(r.policy_warnings ?? []).length > 0 && (
        <details className="policy-notice" open>
          <summary>
            Acuan kebijakan · {r.policy_warnings!.length} catatan
          </summary>
          <ul>
            {r.policy_warnings!.map((w, i) => (
              <li key={i}>
                <strong>{policyLabels[w.rule] ?? w.rule}</strong>: {w.message}{" "}
                <small>
                  (
                  {w.mode === "enforce"
                    ? "berlaku dengan pengecualian tercatat"
                    : "peringatan, tidak memblokir"}
                  )
                </small>
              </li>
            ))}
          </ul>
          <small>
            Aturan historis perlu konfirmasi kabinet saat ini. Snapshot
            kebijakan tidak mengubah brief lama.
          </small>
        </details>
      )}
      {staff && r.status !== "CANCELLED" && (
        <details>
          <summary>Atur PJ Content / Sosmed</summary>
          <form
            className="stack"
            action={(f) =>
              run("responsibility", {
                responsibility: f.get("responsibility"),
                member_id: f.get("member_id") || null,
                reason: f.get("reason"),
              })
            }
          >
            <div className="form-grid">
              <label>
                Tanggung jawab
                <select name="responsibility">
                  <option value="content_coordinator">PJ Content</option>
                  <option value="social_publisher">PJ Sosmed</option>
                </select>
              </label>
              <label>
                Anggota
                <select name="member_id">
                  <option value="">Belum ditetapkan</option>
                  {members
                    .filter((m) => m.is_active)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label>
              Alasan handoff
              <input name="reason" required minLength={3} />
            </label>
            <button disabled={pending}>Simpan tanggung jawab</button>
          </form>
        </details>
      )}
      {profile.role === "super_admin" &&
        !["COMPLETED", "CANCELLED"].includes(r.status) && (
          <details>
            <summary>Pengecualian kebijakan</summary>
            <p className="muted">
              Berlaku sekali untuk versi request saat ini, kedaluwarsa dalam 24
              jam. Persetujuan hasil tetap oleh pemilik request.
            </p>
            <form
              className="stack"
              action={(f) =>
                start(async () => {
                  const result = await eskalasiAdmin("policy_exception", {
                    request_id: r.id,
                    rule_code: f.get("rule_code"),
                    operation: f.get("operation"),
                    reason: f.get("reason"),
                  });
                  setMessage(
                    result.error ??
                      "Pengecualian tercatat untuk satu tindakan berikutnya.",
                  );
                  if (!result.error) router.refresh();
                })
              }
            >
              <label>
                Aturan
                <select name="rule_code">
                  {Object.entries(policyLabels).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tindakan
                <select name="operation">
                  <option value="queue">Masukkan antrean</option>
                  <option value="revision">Ajukan revisi</option>
                </select>
              </label>
              <label>
                Dasar pengecualian
                <textarea
                  name="reason"
                  minLength={10}
                  maxLength={1000}
                  required
                />
              </label>
              <button disabled={pending}>Berikan pengecualian</button>
            </form>
          </details>
        )}
      {staff && publication && r.status !== "CANCELLED" && (
        <details>
          <summary>Ubah jadwal posting / print</summary>
          <form
            className="stack"
            action={(f) =>
              run("reschedule", {
                planned_at: fromWib(String(f.get("planned_at"))),
                reason: f.get("reason"),
              })
            }
          >
            <label>
              Jadwal operasional baru (WIB)
              <input
                type="datetime-local"
                name="planned_at"
                defaultValue={toWib(publication.planned_at)}
              />
            </label>
            <label>
              Alasan
              <input name="reason" required minLength={3} />
            </label>
            <small>
              Snapshot brief, persetujuan dan baseline desain tetap
              dipertahankan.
            </small>
            <button disabled={pending}>Simpan jadwal</button>
          </form>
        </details>
      )}
      {canPublish &&
        publication &&
        publication.state !== "not_applicable" &&
        r.status === "COMPLETED" && (
          <details>
            <summary>Catat publikasi manual</summary>
            <form
              className="stack"
              action={(f) =>
                run("record_publication", {
                  accepted_version_id: r.accepted_version_id,
                  actual_at: fromWib(String(f.get("actual_at"))),
                  url: f.get("url"),
                  reason: f.get("reason"),
                })
              }
            >
              <label>
                Waktu aktual (WIB)
                <input type="datetime-local" name="actual_at" required />
              </label>
              <label>
                URL posting HTTPS
                <input type="url" name="url" required />
              </label>
              <label>
                Catatan / alasan koreksi
                <input
                  name="reason"
                  required={publication.state === "published"}
                />
              </label>
              <button disabled={pending}>Catat publikasi</button>
            </form>
            <form
              className="stack separated"
              action={(f) =>
                run("skip_publication", { reason: f.get("reason") })
              }
            >
              <label>
                Alasan publikasi dilewati
                <input name="reason" required minLength={3} />
              </label>
              <button disabled={pending}>Tandai dilewati</button>
            </form>
          </details>
        )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
