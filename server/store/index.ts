import type { Env } from "../env";
import { devLoginEnabled, sheetsConfigured } from "../env";
import { SheetsApi } from "../google/sheetsApi";
import { parseServiceAccount } from "../google/serviceAccount";
import { HttpError, sha256Hex } from "../util";
import { spreadsheetIdFrom } from "../../shared/links";
import { KvBackend, MemoryBackend, SheetsBackend } from "./backends";
import { Store } from "./store";

const stores = new Map<string, Store>();

/**
 * Production: Google Sheets. Local development without Google credentials: KV (persisted by
 * wrangler in .wrangler/state) or memory. The local stores refuse to run outside localhost so a
 * missing secret in production can never silently store data in a throwaway place.
 */
export async function getStore(env: Env, url: string): Promise<Store> {
  const origin = new URL(url).origin;
  if (sheetsConfigured(env)) {
    // Accept the bare id or the whole link copied from the browser.
    const sheetId = spreadsheetIdFrom(env.SHEET_ID!) ?? env.SHEET_ID!.trim();
    const ns = (await sha256Hex(`${env.SESSION_SECRET ?? ""}:${sheetId}`)).slice(0, 24);
    const key = `sheets:${ns}`;
    let store = stores.get(key);
    if (!store) {
      store = new Store(new SheetsBackend(new SheetsApi(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT)), sheetId), ns, origin);
      stores.set(key, store);
    }
    return store;
  }
  if (!devLoginEnabled(env, url)) {
    throw new HttpError(503, "Database belum dikonfigurasi. Isi GOOGLE_SERVICE_ACCOUNT dan SHEET_ID.", { code: "store_missing" });
  }
  const key = env.DEV_DB ? "kv" : "memory";
  let store = stores.get(key);
  if (!store) {
    store = new Store(env.DEV_DB ? new KvBackend(env.DEV_DB) : new MemoryBackend(), `local-${key}`, null);
    stores.set(key, store);
  }
  return store;
}
