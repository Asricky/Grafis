"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { eskalasiAdmin } from "@/app/actions";
import {
  policyLabels,
  type PolicyConfig,
  type Program,
  type PolicyIssue,
} from "@/lib/eskalasi";
import type { Member } from "@/lib/queries";
export function ProgramEditor({
  program,
  departments,
}: {
  program?: Program;
  departments: { id: string; name: string }[];
}) {
  const [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <form
      className="stack admin-form"
      action={async (f) => {
        const r = await eskalasiAdmin("program", {
          id: program?.id,
          name: f.get("name"),
          department_id: f.get("department_id"),
          kind: f.get("kind"),
          period: f.get("period"),
          event_date: f.get("event_date"),
          recurrence: f.get("recurrence"),
          is_active: f.get("active") === "on",
        });
        setMessage(r.error ?? "Proker tersimpan.");
        if (!r.error) router.refresh();
      }}
    >
      <div className="form-grid">
        <label>
          Nama proker
          <input
            name="name"
            required
            maxLength={160}
            defaultValue={program?.name}
          />
        </label>
        <label>
          Departemen
          <select
            name="department_id"
            defaultValue={program?.department_id}
            disabled={!!program}
            required
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          {program && (
            <input
              type="hidden"
              name="department_id"
              value={program.department_id}
            />
          )}
        </label>
        <label>
          Kategori
          <select name="kind" defaultValue={program?.kind ?? "ad_hoc"}>
            <option value="routine">Rutin</option>
            <option value="non_routine">Non-rutin</option>
            <option value="ad_hoc">Ad hoc</option>
          </select>
        </label>
        <label>
          Periode (opsional)
          <input name="period" defaultValue={program?.period ?? ""} />
        </label>
        <label>
          Tanggal kegiatan (opsional)
          <input
            type="date"
            name="event_date"
            defaultValue={program?.event_date ?? ""}
          />
        </label>
      </div>
      <label>
        Catatan pengulangan (opsional)
        <input name="recurrence" defaultValue={program?.recurrence ?? ""} />
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          name="active"
          defaultChecked={program?.is_active ?? true}
        />
        Aktif
      </label>
      <button>Simpan proker</button>
      <p role="status">{message}</p>
    </form>
  );
}
export function LiaisonEditor({
  departments,
  members,
}: {
  departments: { id: string; name: string }[];
  members: Member[];
}) {
  const [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <form
      className="stack admin-form"
      action={async (f) => {
        const r = await eskalasiAdmin("liaison", {
          department_id: f.get("department_id"),
          member_id: f.get("member_id") || null,
          reason: f.get("reason"),
        });
        setMessage(
          r.error ?? "Liaison tersimpan; berlaku untuk pengajuan baru.",
        );
        router.refresh();
      }}
    >
      <label>
        Departemen
        <select name="department_id">
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Koordinator default
        <select name="member_id">
          <option value="">Tanpa liaison</option>
          {members
            .filter((m) => m.is_active)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Alasan
        <input name="reason" required />
      </label>
      <button>Simpan liaison</button>
      <p role="status">{message}</p>
    </form>
  );
}
export function PolicyEditor({
  policy,
}: {
  policy: {
    id: string;
    version_no: number;
    config: PolicyConfig;
    published_at: string | null;
  };
}) {
  const [conf, setConf] = useState(policy.config);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  function run(action: string) {
    start(async () => {
      const result = await eskalasiAdmin(action, {
        id: policy.id,
        config: conf,
        confirmed,
        confirmation,
      });
      setMessage(result.error ?? "Kebijakan tersimpan.");
      router.refresh();
    });
  }
  return (
    <div className="stack">
      <p className="notice">
        Acuan historis belum menjadi ketentuan kabinet saat ini. WARN memberi
        peringatan; OFF menonaktifkan. ENFORCE memerlukan konfirmasi eksplisit
        saat publikasi. Request berjalan mempertahankan versi awal.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Aturan</th>
              <th>Mode</th>
              <th>Ambang</th>
              <th>Basis</th>
              <th>Acuan</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(conf.rules).map(([key, r]) => (
              <tr key={key}>
                <td>{policyLabels[key] ?? key}</td>
                <td>
                  <select
                    aria-label={`Mode ${key}`}
                    value={r.mode}
                    onChange={(e) =>
                      setConf({
                        ...conf,
                        rules: {
                          ...conf.rules,
                          [key]: {
                            ...r,
                            mode: e.target.value as "warn" | "off" | "enforce",
                          },
                        },
                      })
                    }
                  >
                    {["off", "warn", "enforce"].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label={`Ambang ${key}`}
                    type="number"
                    min={r.max ? 1 : 0}
                    max={r.max === undefined ? 365 : 99}
                    value={r.days ?? r.max ?? 0}
                    onChange={(e) =>
                      setConf({
                        ...conf,
                        rules: {
                          ...conf.rules,
                          [key]: {
                            ...r,
                            [r.days !== undefined ? "days" : "max"]: Number(
                              e.target.value,
                            ),
                          },
                        },
                      })
                    }
                  />
                </td>
                <td>
                  {r.basis ? (
                    <select
                      aria-label={`Basis ${key}`}
                      value={r.basis}
                      onChange={(e) =>
                        setConf({
                          ...conf,
                          rules: {
                            ...conf.rules,
                            [key]: {
                              ...r,
                              basis: e.target.value as "calendar" | "working",
                            },
                          },
                        })
                      }
                    >
                      <option value="calendar">Kalender</option>
                      <option value="working">Hari kerja</option>
                    </select>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  {(
                    {
                      requested_due_at: "Deadline diminta",
                      upload_at: "Rencana posting / print",
                      coverage_at: "Tanggal liputan",
                      agreed_due_at: "Deadline disepakati",
                    } as Record<string, string>
                  )[r.anchor ?? ""] ??
                    (key === "weeklyContentCap"
                      ? "Departemen · Senin–Minggu WIB"
                      : "—")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <label>
        Hari kerja (ISO: Senin=1 … Minggu=7)
        <input
          value={conf.workingDays.join(",")}
          onChange={(e) =>
            setConf({
              ...conf,
              workingDays: e.target.value.split(",").map(Number),
            })
          }
        />
      </label>
      <label>
        Hari libur (YYYY-MM-DD, satu per baris)
        <textarea
          value={conf.holidays.join("\n")}
          onChange={(e) =>
            setConf({
              ...conf,
              holidays: e.target.value.split("\n").filter(Boolean),
            })
          }
        />
      </label>
      <div className="form-grid">
        {(["weekday", "saturday"] as const).map((day) => (
          <fieldset key={day}>
            <legend>
              Jam layanan {day === "weekday" ? "Senin–Jumat" : "Sabtu"} (WIB)
            </legend>
            {[0, 1].map((i) => (
              <label key={i}>
                {i === 0 ? "Mulai" : "Selesai"}
                <input
                  type="time"
                  value={conf.serviceHours[day][i]}
                  onChange={(e) =>
                    setConf({
                      ...conf,
                      serviceHours: {
                        ...conf.serviceHours,
                        [day]: conf.serviceHours[day].map((v, j) =>
                          i === j ? e.target.value : v,
                        ),
                      },
                    })
                  }
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <small>
        Target produksi dihitung dari hari kerja berikutnya. Jam layanan adalah
        informasi jadwal, tanpa pengiriman pesan otomatis.
      </small>
      <div className="inline-actions">
        <button
          className="primary"
          disabled={pending}
          onClick={() => run("policy_save")}
        >
          {policy.published_at ? "Buat draft versi baru" : "Simpan draft"}
        </button>
        {!policy.published_at && (
          <button disabled={pending} onClick={() => run("policy_publish")}>
            Terbitkan draft tersimpan
          </button>
        )}
      </div>
      {!policy.published_at && (
        <>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Saya mengonfirmasi aturan ENFORCE telah disetujui kabinet saat ini.
          </label>
          <label>
            Dasar konfirmasi / keputusan
            <input
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </label>
        </>
      )}
      <p role="status">{message}</p>
      <PolicyPreview id={policy.id} />
    </div>
  );
}

function PolicyPreview({ id }: { id: string }) {
  const [issues, setIssues] = useState<PolicyIssue[] | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <details className="separated">
      <summary>Simulasi kebijakan tersimpan</summary>
      <p className="muted">
        Contoh jarak pengajuan dan jumlah slide. Simpan perubahan sebelum
        menjalankan simulasi. Evaluasi request lengkap dilakukan saat tindakan
        terkait.
      </p>
      <form
        className="stack"
        action={(f) =>
          start(async () => {
            const result = await eskalasiAdmin("policy_preview", {
              id,
              due_date: f.get("due_date"),
              units: Number(f.get("units")),
            });
            setMessage(result.error ?? "");
            setIssues(result.error ? null : (result.data as PolicyIssue[]));
          })
        }
      >
        <div className="form-grid">
          <label>
            Contoh deadline (WIB)
            <input name="due_date" type="date" required />
          </label>
          <label>
            Jumlah slide termasuk cover
            <input
              name="units"
              type="number"
              min={1}
              max={1000}
              defaultValue={7}
              required
            />
          </label>
        </div>
        <button disabled={pending}>Jalankan simulasi</button>
      </form>
      {message && <p role="alert">{message}</p>}
      {issues && (
        <div role="status">
          {issues.length ? (
            <ul>
              {issues.map((issue) => (
                <li key={issue.rule}>
                  {policyLabels[issue.rule]} ({issue.mode}): {issue.message}
                </li>
              ))}
            </ul>
          ) : (
            <p>Tidak ada pelanggaran pada dua aturan contoh.</p>
          )}
        </div>
      )}
    </details>
  );
}
