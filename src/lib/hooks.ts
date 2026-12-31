import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Action } from "../../shared/workflow";
import type { ActionInput, ImportRow, ProfileInput, RequestInput, RequestPatch } from "../../shared/schemas";
import type { Activity, ActivityFeedItem, AppConfig, AppSettings, Bootstrap, CalendarItem, Department, Program, RequestItem, User } from "../../shared/types";
import { api } from "./api";
import { forgetPushDevice, syncPush } from "./push";

export const keys = {
  config: ["config"] as const,
  bootstrap: ["bootstrap"] as const,
  requests: (scope: string) => ["requests", scope] as const,
  request: (id: string) => ["request", id] as const,
  calendar: (from: string, to: string) => ["calendar", from, to] as const,
  activity: ["activity"] as const,
  users: ["users"] as const,
  password: ["me", "password"] as const,
};

export function useConfig() {
  return useQuery({ queryKey: keys.config, queryFn: () => api<AppConfig>("/config"), staleTime: Infinity, retry: 1 });
}

/** @param pollMs Asks again on this interval while the tab is visible (the approval wait screen). */
export function useBootstrap(enabled = true, pollMs?: number) {
  return useQuery({
    queryKey: keys.bootstrap,
    queryFn: () => api<Bootstrap>("/bootstrap"),
    staleTime: 60_000,
    retry: (count, err) => (err as { status?: number }).status !== 401 && count < 2,
    enabled,
    refetchInterval: pollMs ?? false,
  });
}

export function useRequests(scope: "mine" | "department" | "all", enabled = true) {
  return useQuery({
    queryKey: keys.requests(scope),
    queryFn: () => api<{ items: RequestItem[] }>(`/requests?scope=${scope}`).then((r) => r.items),
    staleTime: 20_000,
    enabled,
  });
}

export interface RequestDetailData {
  item: RequestItem;
  activity: Activity[];
  actions: Action[];
  canEdit: boolean;
  canComment: boolean;
}

export function useRequest(id: string | undefined) {
  return useQuery({
    queryKey: keys.request(id ?? ""),
    queryFn: () => api<RequestDetailData>(`/requests/${id}`),
    enabled: !!id,
    staleTime: 10_000,
  });
}

export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: keys.calendar(from, to),
    queryFn: () => api<{ items: CalendarItem[] }>(`/calendar?from=${from}&to=${to}`).then((r) => r.items),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** Recent activity on requests you can see. Polls gently so the bell picks up news while the app is open. */
export function useRecentActivity(enabled = true) {
  return useQuery({
    queryKey: keys.activity,
    queryFn: () => api<{ items: ActivityFeedItem[] }>("/activity").then((r) => r.items),
    staleTime: 30_000,
    refetchInterval: 90_000,
    enabled,
  });
}

export function useUsers(enabled = true) {
  return useQuery({ queryKey: keys.users, queryFn: () => api<{ items: Array<User & { hasPassword: boolean }> }>("/users").then((r) => r.items), enabled });
}

/** Invalidate everything a request change can touch. */
function useRefreshRequests() {
  const qc = useQueryClient();
  return (item?: RequestItem) => {
    if (item) {
      qc.setQueryData<RequestDetailData | undefined>(keys.request(item.id), (old) => (old ? { ...old, item } : old));
      void qc.invalidateQueries({ queryKey: keys.request(item.id) });
    }
    void qc.invalidateQueries({ queryKey: ["requests"] });
    void qc.invalidateQueries({ queryKey: ["calendar"] });
    void qc.invalidateQueries({ queryKey: keys.activity });
    // Tracker Proker shows the queue too, so it can't keep the step from before.
    void qc.invalidateQueries({ queryKey: ["proker"] });
  };
}

export function useCreateRequest() {
  const refresh = useRefreshRequests();
  return useMutation({
    mutationFn: (input: RequestInput) => api<{ item: RequestItem }>("/requests", { body: input }).then((r) => r.item),
    onSuccess: (item) => refresh(item),
  });
}

export function usePatchRequest(id: string) {
  const refresh = useRefreshRequests();
  return useMutation({
    mutationFn: (patch: RequestPatch) => api<{ item: RequestItem }>(`/requests/${id}`, { method: "PATCH", body: patch }).then((r) => r.item),
    onSuccess: (item) => refresh(item),
  });
}

export function useRunAction(id: string) {
  const refresh = useRefreshRequests();
  return useMutation({
    mutationFn: (input: ActionInput) => api<{ item: RequestItem }>(`/requests/${id}/actions`, { body: input }).then((r) => r.item),
    onSuccess: (item) => refresh(item),
  });
}

export function useComment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message: string) => api<{ activity: Activity }>(`/requests/${id}/comments`, { body: { message } }).then((r) => r.activity),
    onSuccess: (act) => {
      qc.setQueryData<RequestDetailData | undefined>(keys.request(id), (old) => (old ? { ...old, activity: [...old.activity, act] } : old));
      void qc.invalidateQueries({ queryKey: keys.activity });
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileInput) => api<{ me: User; needsProfile: boolean }>("/me", { method: "PATCH", body: input }),
    onSuccess: (res) => {
      qc.setQueryData<Bootstrap | undefined>(keys.bootstrap, (old) => (old ? { ...old, me: res.me, needsProfile: res.needsProfile } : old));
      void qc.invalidateQueries({ queryKey: keys.bootstrap });
    },
  });
}

export function useHasPassword() {
  return useQuery({ queryKey: keys.password, queryFn: () => api<{ hasPassword: boolean }>("/me/password") });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { current?: string; next: string }) => api<{ ok: true }>("/me/password", { body: input }),
    onSuccess: () => {
      qc.setQueryData(keys.password, { hasPassword: true });
      // The server signed the other devices out and forgot every one; this one stays in and signs up again.
      void syncPush(qc.getQueryData<AppConfig>(keys.config)?.pushKey ?? "");
      qc.setQueryData<Bootstrap | undefined>(keys.bootstrap, (old) => (old ? { ...old, needsPassword: false } : old));
    },
  });
}

/** Admin: sets a temporary password for someone who forgot theirs, and returns it once. */
export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ password: string }>(`/users/${id}/password`, { body: {} }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.users }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; version: number } & Partial<User>) =>
      api<{ item: User }>(`/users/${id}`, { method: "PATCH", body: patch }).then((r) => r.item),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.users });
      void qc.invalidateQueries({ queryKey: keys.bootstrap });
    },
  });
}

/** Admin: removes an account for good. */
export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => api<{ ok: true }>(`/users/${id}`, { method: "DELETE", body: { version } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.users });
      void qc.invalidateQueries({ queryKey: keys.bootstrap });
    },
  });
}

export function useInviteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; name: string; role: "admin" | "requester"; department: string; teamRoles: string[]; picDepartments: string[] }) =>
      api<{ item: User }>("/users", { body: input }).then((r) => r.item),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.users });
      void qc.invalidateQueries({ queryKey: keys.bootstrap });
    },
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<AppSettings>) => api<{ settings: AppSettings }>("/settings", { method: "PUT", body: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.bootstrap }),
  });
}

export function useSaveDepartments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<Omit<Department, "sort" | "id"> & { id?: string }>) => api<{ items: Department[] }>("/departments", { method: "PUT", body: items }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.bootstrap }),
  });
}

export function useSavePrograms() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<Omit<Program, "id"> & { id?: string }>) => api<{ items: Program[] }>("/programs", { method: "PUT", body: items }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.bootstrap }),
  });
}

export function useImportCommit() {
  const refresh = useRefreshRequests();
  return useMutation({
    mutationFn: (rows: ImportRow[]) => api<{ created: number; skipped: number }>("/import/commit", { body: { rows } }),
    onSuccess: () => refresh(),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // This device stops getting the account's notifications; whoever signs in next takes it over.
      await forgetPushDevice();
      return api<{ ok: boolean }>("/auth/logout", { body: {} });
    },
    onSettled: () => {
      qc.clear();
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith("dcm:draft:"))
          .forEach((k) => localStorage.removeItem(k));
      } catch {
        /* private mode */
      }
      // A full reload drops every in-memory trace of the previous account.
      window.location.replace("/");
    },
  });
}
