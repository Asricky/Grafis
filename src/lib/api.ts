import type { PolicyIssue } from "../../shared/policy";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly data: { code?: string; fields?: Record<string, string>; issues?: PolicyIssue[] } = {},
  ) {
    super(message);
  }
  get code() {
    return this.data.code;
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: method === "GET" ? {} : { "content-type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(init.body ?? {}),
      signal: init.signal,
    });
  } catch {
    throw new ApiError(0, navigator.onLine ? "Server tidak bisa dihubungi. Coba lagi." : "Kamu sedang offline.");
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const payload = (data ?? {}) as { error?: string; code?: string; fields?: Record<string, string>; issues?: PolicyIssue[] };
    if (res.status === 401 && path !== "/auth/google" && path !== "/auth/dev") onUnauthorized?.();
    throw new ApiError(res.status, payload.error ?? `Permintaan gagal (${res.status}).`, payload);
  }
  return data as T;
}
