import type { ExtensionField } from "@/lib/domain";
export default function ExtensionFields({
  fields,
  values,
  onChange,
}: {
  fields: ExtensionField[];
  values: Record<string, string | number | null>;
  onChange: (key: string, value: string | number | null) => void;
}) {
  return (
    <div className="form-grid">
      {fields.map((f) => (
        <label key={f.key}>
          {f.label}
          {f.required ? " *" : ""}
          {f.type === "textarea" ? (
            <textarea
              maxLength={2000}
              value={values[f.key] ?? ""}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          ) : f.type === "select" ? (
            <select
              value={values[f.key] ?? ""}
              onChange={(e) => onChange(f.key, e.target.value)}
            >
              <option value="">Pilih {f.label}</option>
              {f.choices?.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          ) : (
            <input
              type={
                f.type === "url"
                  ? "url"
                  : f.type === "date"
                    ? "date"
                    : f.type === "number"
                      ? "number"
                      : "text"
              }
              maxLength={2000}
              value={values[f.key] ?? ""}
              onChange={(e) =>
                onChange(
                  f.key,
                  e.target.value === ""
                    ? null
                    : f.type === "number"
                      ? Number(e.target.value)
                      : e.target.value,
                )
              }
            />
          )}
        </label>
      ))}
    </div>
  );
}
