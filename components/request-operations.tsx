"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { command } from "@/app/actions";
import {
  type RequestRow,
  type Profile,
  dateLabel,
  toWib,
  fromWib,
} from "@/lib/domain";
import type { Member, Assignment } from "@/lib/queries";
import type { Comment } from "@/lib/models";
export default function RequestOperations({
  request: r,
  profile: p,
  members,
  assignments,
  internalNotes,
}: {
  request: RequestRow;
  profile: Profile;
  members: Member[];
  assignments: Assignment[];
  internalNotes: Comment[];
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const staff = p.role !== "requester";
  const own = p.id === r.requester_id;
  const pic = assignments.find(
    (a) => a.request_id === r.id && a.assignment_role === "pic",
  );
  const team =
    p.role === "super_admin" ||
    assignments.some((a) => a.request_id === r.id && a.member_id === p.id);
  const canPic = p.role === "super_admin" || pic?.member_id === p.id;
  function run(action: string, extra: Record<string, unknown> = {}) {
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
  }
  const assignmentForm = (initial: boolean) => (
    <form
      className="stack"
      action={(form) =>
        run(initial ? "queue" : "assign", {
          pic_id: form.get("pic_id"),
          contributors: form.getAll("contributors"),
          agreed_due_at:
            String(form.get("due")) ===
            toWib(r.agreed_due_at ?? r.requested_due_at)
              ? (r.agreed_due_at ?? r.requested_due_at)
              : fromWib(String(form.get("due"))),
          reason: form.get("reason"),
        })
      }
    >
      <label>
        PIC DCM *
        <select name="pic_id" defaultValue={pic?.member_id ?? ""} required>
          <option value="">Pilih PIC</option>
          {members
            .filter((m) => m.is_active)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
        </select>
      </label>
      <fieldset>
        <legend>Kontributor</legend>
        {members
          .filter((m) => m.is_active)
          .map((m) => (
            <label className="check-label" key={m.id}>
              <input
                name="contributors"
                type="checkbox"
                value={m.id}
                defaultChecked={assignments.some(
                  (a) =>
                    a.request_id === r.id &&
                    a.member_id === m.id &&
                    a.assignment_role === "contributor",
                )}
              />
              {m.full_name}
            </label>
          ))}
      </fieldset>
      <label>
        Deadline disepakati (WIB)
        <input
          required
          type="datetime-local"
          name="due"
          defaultValue={toWib(r.agreed_due_at ?? r.requested_due_at)}
        />
      </label>
      <label>
        Alasan perubahan
        <textarea
          name="reason"
          required={!initial}
          placeholder="Wajib jika mengubah deadline atau tim"
        />
      </label>
      <button className="primary" disabled={pending}>
        {initial ? "Masukkan antrean" : "Simpan penugasan"}
      </button>
    </form>
  );
  return (
    <aside className="detail-aside">
      <section>
        <h3>Penanggung jawab</h3>
        <dl className="metadata-stack">
          <div>
            <dt>PIC Requester</dt>
            <dd>{r.requester_name_snapshot ?? p.full_name}</dd>
          </div>
          <div>
            <dt>PIC DCM</dt>
            <dd>
              {members.find((m) => m.id === pic?.member_id)?.full_name ??
                "Belum ditetapkan"}
            </dd>
          </div>
          {assignments
            .filter(
              (a) =>
                a.request_id === r.id && a.assignment_role === "contributor",
            )
            .map((a) => (
              <div key={a.member_id}>
                <dt>Kontributor</dt>
                <dd>
                  {members.find((m) => m.id === a.member_id)?.full_name ??
                    "Anggota historis"}
                </dd>
              </div>
            ))}
        </dl>
      </section>
      <section>
        <h3>Jadwal desain</h3>
        <dl className="metadata-stack">
          <div>
            <dt>Diminta requester</dt>
            <dd>{dateLabel(r.requested_due_at)} WIB</dd>
          </div>
          <div>
            <dt>Disepakati DCM</dt>
            <dd>{dateLabel(r.agreed_due_at)} WIB</dd>
          </div>
          {r.original_agreed_due_at && (
            <div>
              <dt>Deadline awal · baseline KPI</dt>
              <dd>{dateLabel(r.original_agreed_due_at)} WIB</dd>
            </div>
          )}
        </dl>
      </section>
      {staff && r.status === "SUBMITTED" && (
        <section>
          <h3>Triage request</h3>
          {assignmentForm(true)}
          <form
            className="stack separated"
            action={(form) => run("clarify", { reason: form.get("reason") })}
          >
            <label>
              Informasi yang dibutuhkan
              <textarea name="reason" required minLength={3} />
            </label>
            <button disabled={pending}>Minta klarifikasi</button>
          </form>
        </section>
      )}
      {team && ["QUEUED", "REVISION_REQUESTED"].includes(r.status) && (
        <button
          className="primary"
          disabled={pending}
          onClick={() => run("start")}
        >
          {r.status === "REVISION_REQUESTED"
            ? "Mulai revisi"
            : "Mulai produksi"}
        </button>
      )}
      {canPic &&
        ["QUEUED", "IN_PROGRESS", "IN_REVIEW", "REVISION_REQUESTED"].includes(
          r.status,
        ) && (
          <details>
            <summary>Ubah tim & deadline</summary>
            {assignmentForm(false)}
          </details>
        )}
      {!["DRAFT", "COMPLETED", "CANCELLED"].includes(r.status) &&
        ((["SUBMITTED", "NEEDS_INFO"].includes(r.status) && (staff || own)) ||
          canPic) && (
          <details>
            <summary>Batalkan request</summary>
            <form
              className="stack"
              action={(f) => {
                if (confirm("Batalkan request? Riwayat tetap tersimpan."))
                  run("cancel", { reason: f.get("reason") });
              }}
            >
              <label>
                Alasan
                <textarea name="reason" required minLength={3} />
              </label>
              <button disabled={pending} className="danger">
                Konfirmasi pembatalan
              </button>
            </form>
          </details>
        )}
      {staff && r.status !== "DRAFT" && (
        <details>
          <summary>Catatan internal DCM</summary>
          {internalNotes.map((n) => (
            <article className="comment internal" key={n.id}>
              <small>
                {members.find((m) => m.id === n.author_id)?.full_name ??
                  "Tim DCM"}{" "}
                · {dateLabel(n.created_at)}
              </small>
              <p>{n.body}</p>
            </article>
          ))}
          <form
            className="stack"
            action={(f) =>
              run("comment", {
                visibility: "internal",
                version_id: null,
                body: f.get("body"),
              })
            }
          >
            <label>
              Catatan internal
              <textarea name="body" required maxLength={5000} />
            </label>
            <button disabled={pending}>Simpan catatan</button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </aside>
  );
}
