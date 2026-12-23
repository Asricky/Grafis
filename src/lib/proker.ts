// Tracker Proker data, for admins. Its own Query keys under "proker", so a tracker change never
// refetches requests or the publication calendar, and request changes never touch the tracker.
// Every hook takes `enabled`: the tracker fetches only while its view is open.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DcmDivision,
  ProkerCatalog,
  ProkerCategory,
  ProkerDriveEntry,
  ProkerDriveInput,
  ProkerHistory,
  ProkerImportTask,
  ProkerSummary,
  ProkerTask,
  ProkerTaskInput,
  ProkerTaskPatch,
} from "../../shared/proker";
import { api } from "./api";

const P = "/proker-tracker";

export const prokerKeys = {
  all: ["proker"] as const,
  catalog: ["proker", "catalog"] as const,
  tasks: (archived: boolean) => ["proker", "tasks", archived ? "archived" : "live"] as const,
  summary: ["proker", "summary"] as const,
  drive: ["proker", "drive"] as const,
  history: (id: string) => ["proker", "history", id] as const,
};

export function useProkerCatalog(enabled: boolean) {
  return useQuery({ queryKey: prokerKeys.catalog, queryFn: () => api<ProkerCatalog>(`${P}/catalog`), enabled, staleTime: 60_000 });
}

export function useProkerTasks(enabled: boolean, archived = false) {
  return useQuery({
    queryKey: prokerKeys.tasks(archived),
    queryFn: () => api<{ items: ProkerTask[]; today: string }>(`${P}/tasks${archived ? "?archived=1" : ""}`),
    enabled,
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  });
}

export function useProkerSummary(enabled: boolean) {
  return useQuery({ queryKey: prokerKeys.summary, queryFn: () => api<ProkerSummary>(`${P}/summary`), enabled, staleTime: 20_000 });
}

export function useProkerDrive(enabled: boolean) {
  return useQuery({ queryKey: prokerKeys.drive, queryFn: () => api<{ items: ProkerDriveEntry[] }>(`${P}/drive`).then((r) => r.items), enabled, staleTime: 60_000 });
}

export function useProkerHistory(id: string | null) {
  return useQuery({
    queryKey: prokerKeys.history(id ?? ""),
    queryFn: () => api<{ items: ProkerHistory[] }>(`${P}/tasks/${id}/history`).then((r) => r.items),
    enabled: !!id,
  });
}

/** Refetches tracker data only. */
function useRefresh() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: prokerKeys.all });
}

export function useCreateProkerTask() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: ProkerTaskInput) => api<{ item: ProkerTask }>(`${P}/tasks`, { body: input }).then((r) => r.item),
    onSuccess: refresh,
  });
}

export function usePatchProkerTask() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...patch }: ProkerTaskPatch & { id: string }) => api<{ item: ProkerTask }>(`${P}/tasks/${id}`, { method: "PATCH", body: patch }).then((r) => r.item),
    onSettled: refresh,
  });
}

export function useArchiveProkerTask() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, version, restore }: { id: string; version: number; restore?: boolean }) =>
      api<{ item: ProkerTask }>(`${P}/tasks/${id}/${restore ? "restore" : "archive"}`, { body: { version } }).then((r) => r.item),
    onSettled: refresh,
  });
}

export function useSaveProkerCategories() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (items: Array<Pick<ProkerCategory, "label" | "active"> & { id?: string }>) => api<{ items: ProkerCategory[] }>(`${P}/categories`, { method: "PUT", body: items }),
    onSettled: refresh,
  });
}

export function useSaveProkerMember() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ userId, division }: { userId: string; division: DcmDivision | "" }) => api<{ ok: true }>(`${P}/members/${userId}`, { method: "PUT", body: { division } }),
    onSettled: refresh,
  });
}

export function useSaveProkerDrive() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (items: ProkerDriveInput[]) => api<{ items: ProkerDriveEntry[] }>(`${P}/drive`, { method: "PUT", body: items }).then((r) => r.items),
    onSettled: refresh,
  });
}

export function useProkerImport() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: { tasks: ProkerImportTask[]; drive: ProkerDriveInput[] }) => api<{ created: number; skipped: number; drive: number }>(`${P}/import`, { body: input }),
    onSettled: refresh,
  });
}
