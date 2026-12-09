import { notFound } from "next/navigation";
import { fromWib, toWib } from "@/lib/domain";
import { requireProfile, db } from "@/lib/supabase";
import { requests, requestPage, teamData, displayZone } from "@/lib/queries";
import RequestList from "@/components/request-list";
import TeamView from "@/components/team-view";
import Link from "next/link";
export default async function Dcm({
  params,
  searchParams,
}: {
  params: Promise<{ view: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await requireProfile();
  if (p.role === "requester") notFound();
  const [{ view }, query, rows, team, zone] = await Promise.all([
    params,
    searchParams,
    requests(),
    teamData(),
    displayZone(),
  ]);
  if (view === "team")
    return <TeamView profile={p} rows={rows} {...team} query={query} />;
  if (!["dashboard", "requests", "tasks"].includes(view)) notFound();
  const paged = await requestPage(view === "tasks" ? "tasks" : "all", query);
  const shown =
    view === "tasks"
      ? rows.filter((r) =>
          team.assignments.some(
            (a) => a.request_id === r.id && a.member_id === p.id,
          ),
        )
      : rows.filter((r) => r.status !== "DRAFT");
  const title =
    view === "dashboard"
      ? "Ruang kerja DCM"
      : view === "tasks"
        ? "Tugas Saya"
        : "Semua Request";
  return (
    <>
      {view === "dashboard" && (
        <div className="operational-banner">
          <div>
            <span className="eyebrow">HARI INI</span>
            <p>
              <strong>
                {rows.filter((r) => r.status === "SUBMITTED").length}
              </strong>{" "}
              request menunggu triage ·{" "}
              <strong>
                {
                  rows.filter(
                    (r) =>
                      r.agreed_due_at &&
                      new Date(r.agreed_due_at) < new Date() &&
                      !["COMPLETED", "CANCELLED"].includes(r.status),
                  ).length
                }
              </strong>{" "}
              melewati deadline
            </p>
          </div>
          <Link href="/dcm/tasks" className="text-button">
            Lihat tugas saya
          </Link>
        </div>
      )}
      <RequestList
        pageData={paged}
        rows={shown}
        {...team}
        zone={zone}
        title={title}
        subtitle={
          view === "tasks"
            ? "Request yang menjadi tanggung jawabmu bersama tim."
            : "Kelola brief masuk dan ikuti setiap tahap pengerjaan."
        }
        params={query}
        basePath={`/dcm/${view}`}
      />
      {view === "tasks" && <PersonalKpi id={p.id} />}
    </>
  );
}
async function PersonalKpi({ id }: { id: string }) {
  const client = await db();
  const end = new Date();
  const start = new Date(
    fromWib(toWib(end.toISOString()).slice(0, 7) + "-01T00:00")!,
  );
  const { data } = await client.rpc("get_kpi", {
    member_id: id,
    period_start: start.toISOString(),
    period_end: new Date(end.getTime() + 1000).toISOString(),
  });
  return data ? (
    <section className="kpi-personal">
      <h2>KPI Saya · bulan berjalan</h2>
      <div className="summary-strip">
        <div>
          <span>
            Selesai sebagai PIC<strong>{data.completed_pic}</strong>
          </span>
        </div>
        <div>
          <span>
            Partisipasi selesai<strong>{data.participation}</strong>
          </span>
        </div>
        <div>
          <span>
            Pengiriman pertama tepat waktu
            <strong>
              {data.first_sample
                ? `${data.first_on_time}/${data.first_sample}`
                : "—"}
            </strong>
          </span>
        </div>
      </div>
    </section>
  ) : null;
}
