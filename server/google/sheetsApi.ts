// Thin Google Sheets REST v4 client with retry on quota (429) and server errors.

import { HttpError, sleep } from "../util";
import { getAccessToken, type ServiceAccount } from "./serviceAccount";

const BASE = "https://sheets.googleapis.com/v4/spreadsheets";

export type SheetValue = string | number | boolean;

export class SheetsApi {
  constructor(readonly sa: ServiceAccount) {}

  private async call(url: string, init: RequestInit = {}, raw = false): Promise<Response> {
    let attempt = 0;
    for (;;) {
      const token = await getAccessToken(this.sa);
      const res = await fetch(url, {
        ...init,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
      });
      if (res.ok) return res;
      if ((res.status === 429 || res.status >= 500) && attempt < 3) {
        await res.body?.cancel();
        attempt++;
        await sleep(400 * 2 ** attempt + Math.random() * 300);
        continue;
      }
      if (raw) return res;
      throw await this.toError(res);
    }
  }

  async toError(res: Response): Promise<HttpError> {
    let message = "";
    let reason = "";
    try {
      const body = (await res.json()) as { error?: { message?: string; status?: string; details?: Array<{ reason?: string }> } };
      message = body.error?.message ?? "";
      reason = body.error?.details?.find((d) => d.reason)?.reason ?? body.error?.status ?? "";
    } catch {
      /* ignore */
    }
    if (res.status === 429) {
      return new HttpError(503, "Kuota Google Sheets sedang penuh. Coba lagi dalam satu menit.", { reason });
    }
    if (reason === "SERVICE_DISABLED" || /has not been used|is disabled/i.test(message)) {
      return new HttpError(503, "Google Sheets API belum diaktifkan di project Google Cloud.", { reason });
    }
    // These messages can reach anyone (the public /health), so they name no account and no sheet.
    // Admins see the service account's address on the Impor page; the full detail goes to the log.
    if (res.status === 403) {
      return new HttpError(503, "Service account belum punya akses ke spreadsheet. Bagikan spreadsheet ke e-mail service account di halaman Impor.", { reason });
    }
    if (res.status === 404) {
      return new HttpError(503, "Spreadsheet tidak ditemukan. Periksa ID spreadsheet.", { reason });
    }
    console.error(`Google Sheets ${res.status} ${reason}: ${message.slice(0, 300)}`);
    return new HttpError(502, `Google Sheets menolak permintaan (kode ${res.status}). Coba lagi sebentar lagi.`, { reason });
  }

  async meta(spreadsheetId: string, fields: string): Promise<unknown> {
    const res = await this.call(`${BASE}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`);
    return res.json();
  }

  async batchGet(spreadsheetId: string, ranges: string[], majorDimension: "ROWS" | "COLUMNS" = "ROWS"): Promise<Array<{ range: string; values?: unknown[][] }>> {
    const params = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER", majorDimension });
    for (const r of ranges) params.append("ranges", r);
    const res = await this.call(`${BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${params}`);
    const body = (await res.json()) as { valueRanges?: Array<{ range: string; values?: unknown[][] }> };
    return body.valueRanges ?? [];
  }

  async batchUpdate(spreadsheetId: string, requests: unknown[]): Promise<{ replies?: unknown[] }> {
    const res = await this.call(`${BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests }),
    });
    return res.json() as Promise<{ replies?: unknown[] }>;
  }

  /** `spreadsheets.get` with ranges and a field mask, parsed. */
  async get(spreadsheetId: string, params: URLSearchParams): Promise<unknown> {
    const res = await this.call(`${BASE}/${encodeURIComponent(spreadsheetId)}?${params}`);
    return res.json();
  }

  /** Raw `spreadsheets.get` response, streamed to the browser for client-side parsing (keeps Worker CPU low). */
  async getRaw(spreadsheetId: string, params: URLSearchParams): Promise<Response> {
    return this.call(`${BASE}/${encodeURIComponent(spreadsheetId)}?${params}`, {}, true);
  }
}

export function a1(tab: string, range: string): string {
  return `'${tab.replace(/'/g, "''")}'!${range}`;
}
