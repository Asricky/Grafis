import Link from "next/link";
import { notFound } from "next/navigation";
import { db, requireProfile } from "@/lib/supabase";
import { requestById, teamData } from "@/lib/queries";
import { dateLabel, type Brief, type TemplateConfig } from "@/lib/domain";
import type {
  Asset,
  Deliverable,
  ReviewVersion,
  Mapping,
  Comment,
  Archive,
} from "@/lib/models";
import { StatusChip } from "@/components/request-list";
import BriefView from "@/components/brief-view";
import RequestOperations from "@/components/request-operations";
import ReviewPanel from "@/components/review-panel";
import DeleteDraft from "@/components/delete-draft";
import EskalasiOperations from "@/components/eskalasi-operations";
import {
  policyLabels,
  type PolicyIssue,
  type Operation,
  type Publication,
} from "@/lib/eskalasi";
export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ brief?: string }>;
}) {
  const [{ id }, query, p, team] = await Promise.all([
    params,
    searchParams,
    requireProfile(),
    teamData(),
  ]);
  const r = await requestById(id);
  if (!r) notFound();
  const client = await db();
  const [
    template,
    assets,
    outputs,
    versions,
    mappings,
    comments,
    events,
    archives,
    revisions,
    dept,
  ] = await Promise.all([
    client
      .from("template_versions")
      .select("config")
      .eq("id", r.template_version_id)
      .single(),
    client.from("assets").select("*").eq("request_id", id),
    client
      .from("request_deliverables")
      .select("*")
      .eq("request_id", id)
      .order("sort_order"),
    client
      .from("review_versions")
      .select("*")
      .eq("request_id", id)
      .order("version_no", { ascending: false }),
    client.from("version_assets").select("*").eq("request_id", id),
    client
      .from("review_comments")
      .select("*")
      .eq("request_id", id)
      .order("created_at"),
    client
      .from("request_events")
      .select("*")
      .eq("request_id", id)
      .order("occurred_at", { ascending: false }),
    client.from("integration_jobs").select("*").eq("request_id", id),
    client
      .from("request_brief_revisions")
      .select("*")
      .eq("request_id", id)
      .order("revision_no", { ascending: false }),
    client
      .from("departments")
      .select("name")
      .eq("id", p.department_id)
      .single(),
  ]);
  const revision = revisions.data?.find((x) => x.id === query.brief);
  const [{ data: operations }, { data: publication }] = await Promise.all([
    client
      .from("operational_assignments")
      .select("*")
      .eq("request_id", id)
      .is("ended_at", null),
    client
      .from("request_publication")
      .select("*")
      .eq("request_id", id)
      .maybeSingle(),
  ]);
  const b = (revision?.snapshot_json ?? r.brief) as Brief;
  const triage =
    r.status === "SUBMITTED"
      ? await client.rpc("policy_issues", {
          rid: id,
          b: r.brief,
          phase: "triage",
        })
      : null;
  const conf = (revision?.snapshot_json?.template_config ??
    template.data?.config) as TemplateConfig;
  const own = p.id === r.requester_id;
  const pic = team.assignments.find(
    (a) => a.request_id === id && a.assignment_role === "pic",
  );
  const canPublish = p.role === "super_admin" || pic?.member_id === p.id;
  const canWork =
    p.role === "super_admin" ||
    team.assignments.some((a) => a.request_id === id && a.member_id === p.id);
  return (
    <>
      <Link
        href={p.role === "requester" ? "/requests" : "/dcm/requests"}
        className="back-link"
      >
        Requests / {r.request_code ?? "Draft"}
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{r.request_code ?? "DRAFT"}</span>
          <h1>{r.title || "Request tanpa judul"}</h1>
          <div className="inline-actions">
            <StatusChip status={r.status} />
            <span className="muted">
              {r.department_name_snapshot ?? dept.data?.name}
            </span>
          </div>
        </div>
        {own && ["DRAFT", "NEEDS_INFO"].includes(r.status) && (
          <Link className="button primary" href={`/requests/${id}/edit`}>
            Edit brief
          </Link>
        )}
      </div>
      {r.status === "COMPLETED" && (
        <p>
          <Link className="button" href={`/requests/new?previous=${r.id}`}>
            Buat request lanjutan
          </Link>
        </p>
      )}
      {r.previous_request_id && (
        <p className="muted">
          Lanjutan dari{" "}
          <Link href={`/requests/${r.previous_request_id}`}>
            request sebelumnya
          </Link>
        </p>
      )}
      {own && r.status === "DRAFT" && (
        <p>
          <DeleteDraft id={r.id} version={r.row_version} />
        </p>
      )}
      {b.units && (
        <nav className="section-nav glass-chrome" aria-label="Bagian request">
          <a href="#brief">Brief</a>
          {r.status !== "DRAFT" && <a href="#review">Hasil & Review</a>}
          <a href="#activity">Aktivitas</a>
        </nav>
      )}
      <div className="detail-layout">
        <div className="detail-main">
          {((triage?.data ?? []) as PolicyIssue[]).map((issue) => (
            <p key={issue.rule} className="notice">
              {policyLabels[issue.rule]}: {issue.message} ({issue.mode})
            </p>
          ))}
          {r.status === "NEEDS_INFO" && (
            <p className="notice">
              Request memerlukan klarifikasi. Tim DCM membaca revisi terakhir
              yang telah diajukan.
            </p>
          )}
          {revisions.data && revisions.data.length > 0 && (
            <details className="revision-picker">
              <summary>Riwayat brief · {revisions.data.length} revisi</summary>
              <div className="inline-actions">
                {revisions.data.map((v) => (
                  <Link
                    className="button"
                    key={v.id}
                    href={`/requests/${id}?brief=${v.id}`}
                  >
                    Brief {v.revision_no}
                  </Link>
                ))}
                <Link href={`/requests/${id}`}>Terkini</Link>
              </div>
            </details>
          )}
          {r.status !== "DRAFT" && (
            <EskalasiOperations
              request={r}
              profile={p}
              members={team.members}
              operations={(operations ?? []) as Operation[]}
              publication={publication as Publication | null}
            />
          )}
          {b.units ? (
            <BriefView
              brief={b}
              config={conf}
              identity={{
                name: r.requester_name_snapshot ?? p.full_name,
                email: r.requester_email_snapshot ?? p.email,
                department:
                  r.department_name_snapshot ?? dept.data?.name ?? "—",
              }}
            />
          ) : (
            <p className="notice">
              Draft baru. Lengkapi brief untuk mulai mengajukan request.
            </p>
          )}
          {r.status !== "DRAFT" && (
            <ReviewPanel
              key={`${id}-${versions.data?.length}`}
              request={r}
              profile={p}
              assets={(assets.data ?? []) as Asset[]}
              outputs={(outputs.data ?? []) as Deliverable[]}
              versions={(versions.data ?? []) as ReviewVersion[]}
              mappings={(mappings.data ?? []) as Mapping[]}
              comments={(comments.data ?? []) as Comment[]}
              archives={(archives.data ?? []) as Archive[]}
              canPublish={canPublish}
              canWork={canWork}
              authors={{
                ...Object.fromEntries(
                  team.members.map((m) => [m.id, m.full_name]),
                ),
                [r.requester_id]: r.requester_name_snapshot ?? p.full_name,
              }}
            />
          )}
          <section className="timeline" id="activity">
            <h2>Aktivitas request</h2>
            {events.data?.map((e) => (
              <article key={e.id}>
                <span className="timeline-dot" />
                <div>
                  <p>{e.summary}</p>
                  <time>{dateLabel(e.occurred_at)} WIB</time>
                </div>
              </article>
            ))}
          </section>
        </div>
        <RequestOperations
          request={r}
          profile={p}
          {...team}
          internalNotes={
            (comments.data ?? []).filter(
              (c) => c.visibility === "internal" && !c.review_version_id,
            ) as Comment[]
          }
        />
      </div>
    </>
  );
}
