import { db } from "@/lib/supabase";
import { options, type OptionKey } from "@/lib/domain";
import type { Member } from "@/lib/queries";
export default async function AdvancedFilters({
  params,
  members,
}: {
  params: Record<string, string | undefined>;
  members: Member[];
}) {
  const client = await db();
  const [{ data: departments }, { data: programs }, { data: formats }] =
    await Promise.all([
      client.from("departments").select("name"),
      client.from("work_programs").select("id,name"),
      client.from("content_formats").select("code,label"),
    ]);
  const active = Object.entries(params).filter(
    ([k, v]) =>
      v &&
      [
        "department",
        "request_type",
        "channel",
        "kind",
        "format",
        "program",
        "pic",
        "operational",
        "date_kind",
        "from",
        "to",
      ].includes(k),
  );
  function select(
    name: string,
    label: string,
    values: { value: string; label: string }[],
  ) {
    return (
      <label>
        {label}
        <select name={name} defaultValue={params[name] ?? ""}>
          <option value="">Semua</option>
          {values.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const source = (key: OptionKey) =>
    options[key].map(([value, label]) => ({ value, label }));
  return (
    <details className="advanced-filters" open={active.length > 0}>
      <summary>
        Filter lainnya{active.length ? ` · ${active.length} aktif` : ""}
      </summary>
      <div className="form-grid">
        {select(
          "department",
          "Departemen",
          (departments ?? []).map((d) => ({ value: d.name, label: d.name })),
        )}
        {select("request_type", "Request", [
          ...source("request_type_code"),
          { value: "live_report", label: "Live Report" },
        ])}
        {select("channel", "Channel", [
          ...source("channel_code"),
          { value: "tiktok", label: "TikTok" },
        ])}
        {select("kind", "Jenis", source("content_kind_code"))}
        {select(
          "format",
          "Format",
          (formats ?? []).map((f) => ({ value: f.code, label: f.label })),
        )}
        {select(
          "program",
          "Program Kerja",
          (programs ?? []).map((p) => ({ value: p.id, label: p.name })),
        )}
        {select(
          "pic",
          "PIC Desain",
          members.map((m) => ({ value: m.id, label: m.full_name })),
        )}
        {select(
          "operational",
          "PJ Content / Sosmed",
          members.map((m) => ({ value: m.id, label: m.full_name })),
        )}
        <label>
          Jenis tanggal
          <select name="date_kind" defaultValue={params.date_kind ?? "design"}>
            <option value="design">Deadline desain</option>
            <option value="planned">Rencana posting / print</option>
            <option value="actual">Publikasi aktual</option>
          </select>
        </label>
        <label>
          Dari (WIB)
          <input type="date" name="from" defaultValue={params.from} />
        </label>
        <label>
          Sampai (WIB, inklusif)
          <input type="date" name="to" defaultValue={params.to} />
        </label>
      </div>
    </details>
  );
}
