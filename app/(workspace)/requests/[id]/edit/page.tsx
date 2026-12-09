import { notFound } from "next/navigation";
import { db, requireProfile } from "@/lib/supabase";
import { requestById } from "@/lib/queries";
import RequestForm from "@/components/request-form";
import type { TemplateConfig } from "@/lib/domain";
import type { Format, Program } from "@/lib/eskalasi";
export default async function Edit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await requireProfile();
  const { id } = await params;
  const r = await requestById(id);
  if (
    !r ||
    r.requester_id !== p.id ||
    !["DRAFT", "NEEDS_INFO"].includes(r.status)
  )
    notFound();
  const client = await db();
  const [{ data: template }, { data: department }] = await Promise.all([
    client
      .from("template_versions")
      .select("config,format_enabled")
      .eq("id", r.template_version_id)
      .single(),
    client
      .from("departments")
      .select("name")
      .eq("id", p.department_id)
      .single(),
  ]);
  const [{ data: formats }, { data: programs }] = await Promise.all([
    client.from("content_formats").select("*"),
    client
      .from("work_programs")
      .select("*")
      .eq("department_id", p.department_id)
      .eq("is_active", true)
      .order("name"),
  ]);
  return (
    <RequestForm
      request={r}
      profile={p}
      department={department?.name ?? "—"}
      template={template!.config as TemplateConfig}
      catalog={
        template?.format_enabled
          ? {
              formats: (formats ?? []) as Format[],
              programs: (programs ?? []) as Program[],
            }
          : undefined
      }
    />
  );
}
