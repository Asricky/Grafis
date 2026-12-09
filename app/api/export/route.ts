import { identity, configured } from "@/lib/supabase";
import { requests } from "@/lib/queries";
import { csvCell } from "@/lib/domain";
export async function GET(request: Request) {
  if (!configured() || (await identity())?.role !== "super_admin")
    return new Response("Akses ditolak", { status: 403 });
  const rows = await requests(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const header = [
    "ID",
    "Judul",
    "Status",
    "Departemen",
    "Request",
    "Channel",
    "Jenis",
    "Upload UTC",
    "Deadline diminta UTC",
    "Deadline awal UTC",
    "Deadline disepakati UTC",
    "Diterima UTC",
    "Output",
    "Format",
    "Program Kerja",
    "Publikasi",
    "Aktual publikasi UTC",
  ];
  const lines = rows
    .filter((r) => r.status !== "DRAFT")
    .map((r) => [
      r.request_code,
      r.title,
      r.status,
      r.department_name_snapshot,
      r.brief.request_type_code,
      r.brief.channel_code,
      r.brief.content_kind_code,
      r.upload_at,
      r.requested_due_at,
      r.original_agreed_due_at,
      r.agreed_due_at,
      r.accepted_at,
      r.brief.request_type_code === "reels" ? 1 : r.brief.units.length,
      r.format_code,
      r.program_name_snapshot,
      (r as unknown as Record<string, unknown>).publication_state,
      (r as unknown as Record<string, unknown>).actual_publication_at,
    ]);
  return new Response(
    "\uFEFF" +
      [header, ...lines]
        .map((line) => line.map(csvCell).join(","))
        .join("\r\n"),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="grafis-requests.csv"',
        "Cache-Control": "private, no-store",
      },
    },
  );
}
