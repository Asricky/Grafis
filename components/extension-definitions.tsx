import type { ExtensionField } from "@/lib/domain";
export default function ExtensionDefinitions({
  fields,
  onChange,
}: {
  fields: ExtensionField[];
  onChange: (fields: ExtensionField[]) => void;
}) {
  const change = (key: string, patch: Partial<ExtensionField>) =>
    onChange(fields.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  return (
    <section className="template-options stack">
      <h3>Field tambahan</h3>
      {fields.map((f) => (
        <div className="admin-row stack" key={f.key}>
          <div className="form-grid">
            <label>
              Kode
              <input value={f.key} readOnly />
            </label>
            <label>
              Label
              <input
                value={f.label}
                maxLength={100}
                onChange={(e) => change(f.key, { label: e.target.value })}
              />
            </label>
            <label>
              Tipe
              <select
                value={f.type}
                onChange={(e) =>
                  change(f.key, {
                    type: e.target.value as ExtensionField["type"],
                    choices:
                      e.target.value === "select" ? ["Pilihan 1"] : undefined,
                  })
                }
              >
                {["text", "textarea", "number", "date", "select", "url"].map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </select>
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={f.required}
                onChange={(e) => change(f.key, { required: e.target.checked })}
              />
              Wajib saat pengajuan
            </label>
            {f.type === "select" && (
              <label>
                Pilihan (satu per baris)
                <textarea
                  value={f.choices?.join("\n") ?? ""}
                  onChange={(e) =>
                    change(f.key, { choices: e.target.value.split("\n") })
                  }
                />
              </label>
            )}
          </div>
          <button
            onClick={() => onChange(fields.filter((x) => x.key !== f.key))}
          >
            Hapus field pada versi ini
          </button>
        </div>
      ))}
      <button
        disabled={fields.length >= 12}
        onClick={() => {
          const key = prompt("Kode field baru (huruf kecil dan underscore)");
          if (
            key &&
            /^[a-z][a-z0-9_]{0,39}$/.test(key) &&
            !fields.some((f) => f.key === key)
          )
            onChange([
              ...fields,
              { key, label: key, type: "text", required: false },
            ]);
        }}
      >
        Tambah field
      </button>
    </section>
  );
}
