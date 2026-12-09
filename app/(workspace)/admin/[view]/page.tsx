import { notFound } from "next/navigation";
import Link from "next/link";
import { db, requireProfile } from "@/lib/supabase";
import { requests, requestPage, teamData, displayZone } from "@/lib/queries";
import RequestList from "@/components/request-list";
import CleanupJobs from "@/components/cleanup-jobs";
import TemplateActivation from "@/components/template-activation";
import {
  UserEditor,
  DepartmentEditor,
  TemplateEditor,
  SettingsEditor,
  InviteUser,
} from "@/components/admin-forms";
import type { Profile, TemplateConfig } from "@/lib/domain";
import { dateLabel } from "@/lib/domain";
export default async function Admin({
  params,
  searchParams,
}: {
  params: Promise<{ view: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await requireProfile();
  if (p.role !== "super_admin") notFound();
  const { view } = await params;
  const query = await searchParams;
  const client = await db();
  if (view === "overview") {
    const paged = await requestPage("all", query);
    const [rows, team, zone] = await Promise.all([
      requests(),
      teamData(),
      displayZone(),
    ]);
    const { count } = await client
      .from("integration_jobs")
      .select("id", { head: true, count: "exact" })
      .neq("status", "succeeded");
    return (
      <>
        <div className="operational-banner">
          <div>
            <span className="eyebrow">INTEGRASI</span>
            <p>
              Drive manual · <strong>{count ?? 0}</strong> arsip perlu tindakan
            </p>
          </div>
          <a
            className="button"
            href={`/api/export?${new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)).toString()}`}
          >
            Export CSV terfilter
          </a>
        </div>
        <RequestList
          pageData={paged}
          rows={rows.filter((r) => r.status !== "DRAFT")}
          {...team}
          zone={zone}
          params={query}
          basePath="/admin/overview"
          title="Overview workspace"
          subtitle="Pantau alur request dan kapasitas tim kreatif."
        />
      </>
    );
  }
  if (view === "users") {
    const [{ data: users }, { data: departments }] = await Promise.all([
      client.from("profiles").select("*").order("full_name"),
      client.from("departments").select("*").order("name"),
    ]);
    return (
      <>
        <Heading
          title="Pengguna"
          subtitle="Akses individual melalui undangan; riwayat tetap dipertahankan."
        />
        <details>
          <summary>Undang pengguna</summary>
          <InviteUser
            departments={departments ?? []}
            enabled={
              !!(
                process.env.SUPABASE_SERVICE_ROLE_KEY ||
                process.env.SUPABASE_SECRET_KEY
              )
            }
          />
        </details>
        {users?.map((u) => (
          <UserEditor
            key={u.id}
            user={u as Profile}
            departments={departments ?? []}
          />
        ))}
      </>
    );
  }
  if (view === "departments") {
    const { data } = await client.from("departments").select("*").order("name");
    return (
      <>
        <Heading
          title="Departemen"
          subtitle="Daftar departemen dikelola sesuai struktur organisasi yang disetujui."
        />
        <details>
          <summary>Tambah departemen</summary>
          <DepartmentEditor />
        </details>
        {data?.map((d) => (
          <details className="admin-row" key={d.id}>
            <summary>
              {d.name} · {d.code}
              {!d.is_active ? " · Nonaktif" : ""}
            </summary>
            <DepartmentEditor department={d} />
          </details>
        ))}
      </>
    );
  }
  if (view === "templates") {
    const { data: base } = await client
      .from("templates")
      .select("id,is_active")
      .eq("slug", "content-request")
      .single();
    const { data } = await client
      .from("template_versions")
      .select("*")
      .order("version_no", { ascending: false });
    const selected = data?.find((x) => x.id === query.id) ?? data?.[0];
    return (
      <>
        <Heading
          title="Templates"
          subtitle="Content Request · pilihan sesuai brief sumber, kebijakan awal dapat diversi."
        />
        <div className="inline-actions">
          {data?.map((t) => (
            <Link
              key={t.id}
              className="button"
              href={`/admin/templates?id=${t.id}`}
            >
              V{t.version_no} · {t.published_at ? "Terbit" : "Draft"}
            </Link>
          ))}
        </div>
        {base && <TemplateActivation id={base.id} active={base.is_active} />}
        {selected && (
          <TemplateEditor
            key={selected.id}
            id={selected.id}
            config={selected.config as TemplateConfig}
            published={!!selected.published_at}
          />
        )}
      </>
    );
  }
  if (view === "settings") {
    const { data: cleanup } = await client
      .from("asset_cleanup_jobs")
      .select("id,request_id,status,attempts")
      .neq("status", "done");
    const zone = await displayZone();
    const { data: jobs } = await client
      .from("integration_jobs")
      .select("*")
      .neq("status", "succeeded")
      .order("created_at");
    return (
      <>
        <Heading
          title="Pengaturan"
          subtitle="Konfigurasi workspace dan status integrasi."
        />
        <SettingsEditor zone={zone} />
        <CleanupJobs jobs={cleanup ?? []} />
        <section className="form-section">
          <h2>Integrasi</h2>
          <p>Google Drive · mode tautan terbatas manual</p>
          <p className="notice">
            Kredensial otomatis belum dikonfigurasi. Konfirmasi manual dicatat
            terpisah dari verifikasi API.
          </p>
          {jobs?.map((j) => (
            <p key={j.id}>
              <Link href={`/requests/${j.request_id}`}>
                Arsip final perlu tindakan
              </Link>{" "}
              · {j.status}
            </p>
          ))}
          <p className="muted">
            Google Sheets belum diaktifkan. Export CSV tersedia untuk super
            admin.
          </p>
          <a className="button" href="/api/export">
            Export CSV
          </a>
        </section>
        <Link href="/admin/audit">Buka Audit Log</Link>
      </>
    );
  }
  if (view === "audit") {
    const { data } = await client
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    return (
      <>
        <Heading
          title="Audit Log"
          subtitle="Catatan tindakan administratif · 100 aktivitas terbaru."
        />
        <div className="audit-list">
          {data?.map((e) => (
            <article key={e.id}>
              <strong>{e.action}</strong>
              <p>{e.reason ?? "Perubahan konfigurasi / akses"}</p>
              <small>
                {dateLabel(e.created_at)} · {e.actor_id}
              </small>
            </article>
          ))}
        </div>
      </>
    );
  }
  notFound();
}
function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">ADMINISTRASI</span>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
      </div>
    </div>
  );
}
