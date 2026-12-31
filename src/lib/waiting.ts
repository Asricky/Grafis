// What waits on the signed-in person right now, by the same rule as the daily push reminder
// (shared/reminders.ts). Admins read every request, a PJ their own; both share the cache with the
// request lists, so the bell adds no request of its own once a list has loaded.

import { useMemo } from "react";
import { todayWIB } from "../../shared/dates";
import { waitingFor, type Staff, type Waiting } from "../../shared/reminders";
import { useSession } from "../app/session";
import { useRequests } from "./hooks";

export function useWaiting(enabled = true): { items: Waiting[]; isPending: boolean; isError: boolean; refetch: () => void } {
  const { me, isAdmin, team } = useSession();
  const q = useRequests(isAdmin ? "all" : "mine", enabled);
  // The team is the active admins; the app is sent nobody else's account details.
  const staff = useMemo<Staff[]>(() => team.map((u) => ({ id: u.id, role: u.role, status: "active", teamRoles: u.teamRoles, picDepartments: u.picDepartments })), [team]);
  const items = useMemo(() => (q.data ? waitingFor(me.id, q.data, staff, todayWIB()) : []), [q.data, me.id, staff]);
  return { items, isPending: q.isPending, isError: q.isError, refetch: () => void q.refetch() };
}
