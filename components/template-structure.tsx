import type { TemplateConfig } from "@/lib/domain";
const labels: Record<string, string> = {
  informasi: "Informasi Konten",
  detail: "Detail Konten",
  content: "The Content",
  caption: "Caption",
  caption_doc: "Caption (Content)",
  global_guidelines_doc: "Global Design Guidelines",
  size_text: "Size",
  orientation_code: "Orientation",
  external_brief_url: "Link Brief Eksternal",
  work_program_id: "Program Kerja",
  format_code: "Format",
};
export default function TemplateStructure({
  value,
  onChange,
}: {
  value: TemplateConfig;
  onChange: (value: TemplateConfig) => void;
}) {
  const order = value.sectionOrder ?? [
    "informasi",
    "detail",
    "content",
    "caption",
  ];
  return (
    <section className="template-options stack">
      <h3>Urutan bagian & persyaratan</h3>
      {order.map((key, i) => (
        <div className="inline-actions" key={key}>
          <strong>
            {i + 1}. {labels[key]}
          </strong>
          <button
            disabled={i === 0}
            onClick={() => {
              const next = [...order];
              [next[i - 1], next[i]] = [next[i], next[i - 1]];
              onChange({ ...value, sectionOrder: next });
            }}
          >
            Naikkan
          </button>
          <button
            disabled={i === order.length - 1}
            onClick={() => {
              const next = [...order];
              [next[i + 1], next[i]] = [next[i], next[i + 1]];
              onChange({ ...value, sectionOrder: next });
            }}
          >
            Turunkan
          </button>
        </div>
      ))}
      <p className="muted">
        Persyaratan tambahan saat pengajuan. Aturan Physical tetap berlaku.
      </p>
      {[
        "caption_doc",
        "global_guidelines_doc",
        "size_text",
        "orientation_code",
        "external_brief_url",
        "work_program_id",
        "format_code",
      ].map((key) => (
        <label className="check-label" key={key}>
          <input
            type="checkbox"
            checked={value.extraRequired?.includes(key) ?? false}
            onChange={(e) =>
              onChange({
                ...value,
                extraRequired: e.target.checked
                  ? [...(value.extraRequired ?? []), key]
                  : (value.extraRequired ?? []).filter((k) => k !== key),
              })
            }
          />
          {labels[key]}
        </label>
      ))}
    </section>
  );
}
