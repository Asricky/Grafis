import RequestList from "@/components/request-list";
import { requireProfile } from "@/lib/supabase";
import { requestPage, teamData, displayZone } from "@/lib/queries";
export default async function Requests({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireProfile();
  const [team, zone, params] = await Promise.all([
    teamData(),
    displayZone(),
    searchParams,
  ]);
  const data = await requestPage("mine", params);
  return (
    <RequestList
      rows={data.rows}
      pageData={data}
      {...team}
      zone={zone}
      title="Request Saya"
      subtitle="Semua kebutuhan desainmu, dalam satu alur."
      params={params}
      basePath="/requests"
    />
  );
}
