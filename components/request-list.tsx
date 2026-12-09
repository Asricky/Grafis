import Link from "next/link";
import { Plus, Search, Inbox, Clock, CheckCircle2 } from "lucide-react";
import { statuses, dateLabel, type RequestRow } from "@/lib/domain";
import type { Member, Assignment } from "@/lib/queries";
import type { RequestPage } from "@/lib/queries";
import AdvancedFilters from "./advanced-filters";
import RequestReport from "./request-report";
export function StatusChip({ status }: { status: RequestRow["status"] }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      {statuses[status]}
    </span>
  );
}
export default function RequestList({
  rows,
  members,
  assignments,
  title,
  subtitle,
  params,
  basePath,
  zone,
  pageData,
}: {
  rows: RequestRow[];
  members: Member[];
  assignments: Assignment[];
  title: string;
  subtitle: string;
  params: Record<string, string | undefined>;
  basePath: string;
  zone: string;
  pageData?: RequestPage;
}) {
  const q = params.q?.toLowerCase() ?? "";
  const filtered = rows
    .filter(
      (r) =>
        (!q || `${r.title} ${r.request_code}`.toLowerCase().includes(q)) &&
        (!params.status || r.status === params.status),
    )
    .sort((a, b) =>
      params.sort === "deadline"
        ? (a.agreed_due_at ?? a.requested_due_at ?? "9999").localeCompare(
            b.agreed_due_at ?? b.requested_due_at ?? "9999",
          )
        : b.updated_at.localeCompare(a.updated_at),
    );
  const page = Math.max(1, Number(params.page) || 1);
  const shown = pageData?.rows ?? filtered.slice((page - 1) * 15, page * 15);
  const total = pageData?.total ?? filtered.length;
  const active = rows.filter(
    (r) => !["DRAFT", "CANCELLED", "COMPLETED"].includes(r.status),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CREATIVE OPERATIONS</span>
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
        </div>
        <Link href="/requests/new" className="button primary">
          <Plus size={18} />
          Buat Request
        </Link>
      </div>
      <div className="summary-strip">
        <div>
          <Inbox size={20} />
          <span>
            Request aktif<strong>{pageData?.active ?? active.length}</strong>
          </span>
        </div>
        <div>
          <Clock size={20} />
          <span>
            Menunggu review
            <strong>
              {pageData?.review ??
                rows.filter((r) => r.status === "IN_REVIEW").length}
            </strong>
          </span>
        </div>
        <div>
          <CheckCircle2 size={20} />
          <span>
            Selesai
            <strong>
              {pageData?.completed ??
                rows.filter((r) => r.status === "COMPLETED").length}
            </strong>
          </span>
        </div>
      </div>
      <section className="list-surface">
        <form className="list-filters" action={basePath}>
          <label className="search-field">
            <Search size={18} />
            <input
              name="q"
              defaultValue={params.q}
              aria-label="Cari request"
              placeholder="Cari judul atau ID request…"
            />
          </label>
          <select
            name="status"
            aria-label="Filter status"
            defaultValue={params.status ?? ""}
          >
            <option value="">Semua status</option>
            {Object.entries(statuses).map(([k, label]) => (
              <option value={k} key={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            name="sort"
            aria-label="Urutkan"
            defaultValue={params.sort ?? ""}
          >
            <option value="">Terbaru diperbarui</option>
            <option value="deadline">Deadline terdekat</option>
          </select>
          <button type="submit">Terapkan</button>
          <Link className="text-button" href={basePath}>
            Bersihkan filter
          </Link>
          <AdvancedFilters params={params} members={members} />
        </form>
        <div className="table-scroll">
          <table className="request-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Status</th>
                <th>PIC DCM</th>
                <th>Deadline desain</th>
                <th>Diperbarui</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const pic = assignments.find(
                  (a) => a.request_id === r.id && a.assignment_role === "pic",
                );
                const due = r.agreed_due_at ?? r.requested_due_at;
                return (
                  <tr key={r.id}>
                    <td>
                      <Link
                        className="request-title"
                        href={`/requests/${r.id}`}
                      >
                        <span className="request-code">
                          {r.request_code ?? "DRAFT"}
                        </span>
                        <strong>{r.title || "Request tanpa judul"}</strong>
                        <small>
                          {r.department_name_snapshot ?? "Belum diajukan"}
                        </small>
                      </Link>
                    </td>
                    <td>
                      <StatusChip status={r.status} />
                    </td>
                    <td>
                      {members.find((m) => m.id === pic?.member_id)
                        ?.full_name ?? (
                        <span className="muted">Belum ditetapkan</span>
                      )}
                    </td>
                    <td
                      className={
                        due &&
                        Date.parse(due) < Date.now() &&
                        !["COMPLETED", "CANCELLED"].includes(r.status)
                          ? "overdue"
                          : ""
                      }
                    >
                      {dateLabel(due, zone)}
                    </td>
                    <td className="muted">{dateLabel(r.updated_at, zone)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && (
          <div className="empty-state">
            <FolderEmpty />
            <h3>
              {rows.length
                ? "Tidak ada hasil yang sesuai"
                : "Mulai dari sebuah brief."}
            </h3>
            <p>
              {rows.length
                ? "Coba kata kunci atau filter lain."
                : "Request yang Anda buat akan tersimpan dan dapat dilacak di sini."}
            </p>
            {!rows.length && (
              <Link href="/requests/new" className="text-button">
                Buat request pertama
              </Link>
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {total} request · Halaman {page}
          </span>
          <div>
            {page > 1 && (
              <Link
                className="button"
                href={`${basePath}?${new URLSearchParams({ ...params, page: String(page - 1) } as Record<string, string>)}`}
              >
                Sebelumnya
              </Link>
            )}
            {total > page * 15 && (
              <Link
                className="button"
                href={`${basePath}?${new URLSearchParams({ ...params, page: String(page + 1) } as Record<string, string>)}`}
              >
                Berikutnya
              </Link>
            )}
          </div>
        </div>
      </section>
      <RequestReport
        scope={
          basePath === "/requests"
            ? "mine"
            : basePath.endsWith("/tasks")
              ? "tasks"
              : "all"
        }
        params={params}
        basePath={basePath}
      />
    </>
  );
}
function FolderEmpty() {
  return (
    <div className="empty-icon">
      <Inbox size={28} />
    </div>
  );
}
