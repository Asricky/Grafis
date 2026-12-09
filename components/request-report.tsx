import Link from "next/link";
import { db } from "@/lib/supabase";
const dimensions: Record<string, string> = {
  kind: "Jenis",
  format: "Format",
  department: "Departemen",
  program: "Program Kerja",
  month: "Bulan pengajuan (WIB)",
};
export default async function RequestReport({
  scope,
  params,
  basePath,
}: {
  scope: string;
  params: Record<string, string | undefined>;
  basePath: string;
}) {
  const dimension = Object.hasOwn(dimensions, params.group ?? "")
    ? params.group!
    : "format";
  const client = await db();
  const { data, error } = await client.rpc("request_summary", {
    scope,
    filters: Object.fromEntries(
      Object.entries(params).filter(
        (entry): entry is [string, string] => entry[1] !== undefined,
      ),
    ),
    dimension,
  });
  if (error) throw Error(error.message);
  const rows = (data ?? []) as {
    label: string;
    requests: number;
    design_completed: number;
    published_manual: number;
  }[];
  return (
    <details className="form-section" open={!!params.group}>
      <summary>Rekap request sesuai filter</summary>
      <p className="muted">
        Seluruh hasil yang berhak Anda lihat, di luar draft. Jumlah request
        terpisah dari jumlah slide, kredit KPI dan publikasi manual.
      </p>
      <nav className="inline-actions" aria-label="Kelompok rekap">
        {Object.entries(dimensions).map(([key, label]) => (
          <Link
            key={key}
            className="button"
            aria-current={dimension === key ? "page" : undefined}
            href={`${basePath}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined)), group: key }).toString()}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{dimensions[dimension]}</th>
              <th>Request</th>
              <th>Desain selesai</th>
              <th>Publikasi manual</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td>{row.requests}</td>
                <td>{row.design_completed}</td>
                <td>{row.published_manual}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>Tidak ada request sesuai filter.</p>}
    </details>
  );
}
