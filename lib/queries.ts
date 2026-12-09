import { db } from "./supabase";
import type { RequestRow } from "./domain";
export async function requests(filters?: Record<string, string | undefined>) {
  const client = await db();
  return readAll<RequestRow>((from, to) =>
    (filters
      ? client.rpc("filtered_requests", { scope: "all", filters })
      : client.rpc("list_requests")
    ).range(from, to),
  );
}
async function readAll<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await query(from, from + size - 1);
    if (error) throw Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < size) return rows;
  }
}
export type Assignment = {
  request_id: string;
  member_id: string;
  assignment_role: string;
  ended_at: string | null;
};
export type RequestPage = {
  rows: RequestRow[];
  total: number;
  active: number;
  review: number;
  completed: number;
};
export async function requestById(id: string) {
  const client = await db();
  const { data, error } = await client.rpc("request_by_id", { rid: id });
  if (error) throw Error(error.message);
  return data as RequestRow | null;
}
export async function requestPage(
  scope: "mine" | "all" | "tasks",
  params: Record<string, string | undefined>,
): Promise<RequestPage> {
  const client = await db();
  const { data, error } = await client.rpc("request_page", {
    scope,
    search_text: params.q ?? "",
    status_filter: params.status ?? "",
    sort_by: params.sort ?? "",
    page_no: Math.max(1, Number(params.page) || 1),
    filters: Object.fromEntries(
      Object.entries(params).filter(([k]) =>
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
      ),
    ),
  });
  if (error) throw Error(error.message);
  return data as RequestPage;
}
export type Member = {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
};
export async function teamData() {
  const client = await db();
  const [members, assignments] = await Promise.all([
    readAll<Member>((from, to) => client.rpc("team_directory").range(from, to)),
    readAll<Assignment>((from, to) =>
      client
        .from("request_assignments")
        .select("*")
        .is("ended_at", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  return {
    members,
    assignments,
  };
}
export async function displayZone() {
  const client = await db();
  const { data } = await client
    .from("app_settings")
    .select("value")
    .eq("key", "display_timezone")
    .single();
  return typeof data?.value === "string" ? data.value : "Asia/Jakarta";
}
