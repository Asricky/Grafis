"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { adminCommand } from "@/app/actions";
import type { Profile, TemplateConfig, OptionKey } from "@/lib/domain";
import ExtensionDefinitions from "./extension-definitions";
import ExtensionFields from "./extension-fields";
import TemplateStructure from "./template-structure";
type Department = {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
};
export function UserEditor({
  user,
  departments,
}: {
  user: Profile;
  departments: Department[];
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="admin-row">
      <strong>{user.full_name}</strong>
      <p className="muted">{user.email}</p>
      <form
        action={(f) =>
          start(async () => {
            const r = await adminCommand("user", {
              id: user.id,
              role: f.get("role"),
              department_id: f.get("department_id"),
              is_active: f.get("is_active") === "on",
            });
            setError(r.error ?? "Tersimpan.");
            router.refresh();
          })
        }
      >
        <label>
          Akses
          <select name="role" defaultValue={user.role}>
            <option value="requester">User / Requester</option>
            <option value="dcm_admin">Admin DCM</option>
            <option value="super_admin">Super admin</option>
          </select>
        </label>
        <label>
          Departemen
          <select name="department_id" defaultValue={user.department_id}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={user.is_active}
          />
          Aktif
        </label>
        <button disabled={pending}>Simpan</button>
      </form>
      {error && <p role="status">{error}</p>}
    </div>
  );
}
export function DepartmentEditor({ department }: { department?: Department }) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="stack admin-form"
      action={(f) =>
        start(async () => {
          const r = await adminCommand("department", {
            id: department?.id,
            name: f.get("name"),
            code: f.get("code"),
            is_active: f.get("is_active") === "on",
          });
          setMessage(r.error ?? "Departemen tersimpan.");
          router.refresh();
        })
      }
    >
      <label>
        Nama departemen
        <input
          required
          name="name"
          defaultValue={department?.name}
          maxLength={100}
        />
      </label>
      <label>
        Kode
        <input
          required
          name="code"
          defaultValue={department?.code}
          pattern="[A-Z0-9_-]{2,20}"
        />
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={department?.is_active ?? true}
        />
        Aktif
      </label>
      <button disabled={pending}>
        {department ? "Simpan" : "Tambah departemen"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
export function SettingsEditor({ zone }: { zone: string }) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="stack admin-form"
      action={async (f) => {
        const r = await adminCommand("settings", {
          timezone: f.get("timezone"),
        });
        setMessage(r.error ?? "Pengaturan tersimpan.");
      }}
    >
      <label>
        Zona waktu tampilan
        <input name="timezone" defaultValue={zone} required />
      </label>
      <small>Jadwal Upload berlabel WIB selalu menggunakan Asia/Jakarta.</small>
      <button>Simpan pengaturan</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
export function TemplateEditor({
  id,
  config,
  published,
}: {
  id: string;
  config: TemplateConfig;
  published: boolean;
}) {
  const [c, setC] = useState(config);
  const [preview, setPreview] = useState<
    Record<string, string | number | null>
  >({});
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  function run(action: string) {
    start(async () => {
      const result = await adminCommand(action, { id, config: c });
      setMessage(
        result.error ??
          (action === "template_publish"
            ? "Versi diterbitkan."
            : "Draft tersimpan."),
      );
      router.refresh();
    });
  }
  return (
    <div className="template-editor">
      <p className="notice">
        {published
          ? "Mengedit versi ini membuat draft versi baru. Request lama mempertahankan template asal."
          : "Draft template belum dipakai oleh request baru."}
      </p>
      {(Object.keys(c.options) as OptionKey[]).map((key) => (
        <section className="template-options" key={key}>
          <h3>{key.replaceAll("_", " ")}</h3>
          {c.options[key].map((o, i) => (
            <div className="template-option" key={o.value}>
              <label>
                Kode
                <input value={o.value} readOnly />
              </label>
              <label>
                Label
                <input
                  value={o.label}
                  maxLength={100}
                  onChange={(e) =>
                    setC({
                      ...c,
                      options: {
                        ...c.options,
                        [key]: c.options[key].map((x, j) =>
                          i === j ? { ...x, label: e.target.value } : x,
                        ),
                      },
                    })
                  }
                />
              </label>
              {key === "request_type_code" ? (
                <label>
                  Mode
                  <select
                    value={c.unitModes[o.value]}
                    onChange={(e) =>
                      setC({
                        ...c,
                        unitModes: {
                          ...c.unitModes,
                          [o.value]: e.target.value,
                        },
                      })
                    }
                  >
                    {["slide", "frame", "scene", "item"].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Nonaktifkan pilihan pada versi baru?"))
                      setC({
                        ...c,
                        options: {
                          ...c.options,
                          [key]: c.options[key].filter(
                            (x) => x.value !== o.value,
                          ),
                        },
                      });
                  }}
                >
                  Nonaktifkan
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => {
              const value = prompt(
                "Kode pilihan baru (huruf kecil, angka, underscore)",
              );
              if (
                !value ||
                !/^[a-z][a-z0-9_]{0,59}$/.test(value) ||
                c.options[key].some((o) => o.value === value)
              )
                return;
              const label = prompt("Label pilihan");
              if (label)
                setC({
                  ...c,
                  options: {
                    ...c.options,
                    [key]: [...c.options[key], { value, label }],
                  },
                  unitModes: { ...c.unitModes, [value]: "item" },
                });
            }}
          >
            Tambah pilihan
          </button>
        </section>
      ))}
      <section className="template-options stack">
        <h3>Kebijakan awal</h3>
        <label className="check-label">
          <input
            type="checkbox"
            checked={c.digital_upload_required}
            onChange={(e) =>
              setC({ ...c, digital_upload_required: e.target.checked })
            }
          />
          Wajibkan jadwal upload untuk digital Content
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={c.hide_non_content_caption}
            onChange={(e) =>
              setC({ ...c, hide_non_content_caption: e.target.checked })
            }
          />
          Sembunyikan Caption untuk Non-Content
        </label>
        <label>
          Maksimum unit
          <input
            type="number"
            min={1}
            max={50}
            value={c.max_units}
            onChange={(e) => setC({ ...c, max_units: Number(e.target.value) })}
          />
        </label>
      </section>
      <ExtensionDefinitions
        fields={c.extensionFields ?? []}
        onChange={(fields) => setC({ ...c, extensionFields: fields })}
      />
      <TemplateStructure value={c} onChange={setC} />
      <details className="template-options">
        <summary>Preview template</summary>
        <div className="stack">
          <h3>Informasi Konten</h3>
          <label>
            Judul
            <input placeholder="Judul request" />
          </label>
          <h3>Detail Konten</h3>
          <div className="form-grid">
            {(Object.keys(c.options) as OptionKey[]).map((k) => (
              <label key={k}>
                {k}
                <select>
                  <option value="">Pilih</option>
                  {c.options[k].map((o) => (
                    <option key={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <h3>The Content</h3>
          <p className="muted">
            Unit berulang · Copywriting · Notes / Referensi
          </p>
          <ExtensionFields
            fields={c.extensionFields ?? []}
            values={preview}
            onChange={(key, value) => setPreview({ ...preview, [key]: value })}
          />
          <h3>Caption</h3>
          <p className="muted">
            {c.hide_non_content_caption
              ? "Disembunyikan untuk Non-Content"
              : "Opsional untuk semua jenis"}
          </p>
        </div>
      </details>
      <div className="template-controls">
        <button
          className="primary"
          disabled={pending}
          onClick={() => run("template_save")}
        >
          {published ? "Simpan sebagai draft baru" : "Simpan draft"}
        </button>
        {!published && (
          <button disabled={pending} onClick={() => run("template_publish")}>
            Terbitkan draft tersimpan
          </button>
        )}
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
export function InviteUser({
  departments,
  enabled,
}: {
  departments: Department[];
  enabled: boolean;
}) {
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="stack admin-form"
      action={(form) =>
        start(async () => {
          try {
            const res = await fetch("/api/invitations", {
              method: "POST",
              body: form,
            });
            const r = await res.json();
            setMessage(r.error ?? "Undangan dikirim.");
          } catch {
            setMessage("Undangan gagal.");
          }
        })
      }
    >
      <label>
        Nama
        <input name="full_name" required maxLength={100} />
      </label>
      <label>
        Email
        <input name="email" type="email" required />
      </label>
      <label>
        Akses
        <select name="role">
          <option value="requester">User / Requester</option>
          <option value="dcm_admin">Admin DCM</option>
          <option value="super_admin">Super admin</option>
        </select>
      </label>
      <label>
        Departemen
        <select name="department_id" required>
          {departments
            .filter((d) => d.is_active)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </label>
      <button disabled={pending || !enabled}>Kirim undangan</button>
      {!enabled && (
        <p className="notice">
          Kunci server untuk undangan belum dikonfigurasi.
        </p>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
