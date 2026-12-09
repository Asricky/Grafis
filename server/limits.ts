// Attempt counters for sign-in, sign-up, password changes and writes.
//
// Each isolate keeps its own map, and the Cache API shares the counts between the isolates of one
// Cloudflare data centre, so a script that lands on many isolates is still counted. Pages has no
// rate-limit binding and KV allows too few writes, so this is the closest to a shared counter the
// free plan offers. Counts are approximate (the Cache API has no atomic increment), which is enough
// to slow guessing and flooding down. A WAF rate-limiting rule on a custom domain is the hard limit.

import { sha256Hex } from "./util";

interface Hit {
  count: number;
  until: number;
}

const local = new Map<string, Hit>();

export interface Limiter {
  /** True once `key` has been counted `max` times within its window. */
  over(key: string, max: number): Promise<boolean>;
  /** Counts one attempt against `key` and returns the new total. */
  hit(key: string, windowMs: number): Promise<number>;
  /** Forgets `key`, after a successful sign-in for example. */
  clear(key: string): Promise<void>;
}

function sharedCache(): Cache | null {
  if (typeof caches === "undefined") return null;
  return (caches as unknown as { default?: Cache }).default ?? null;
}

/**
 * @param origin The request origin, used to build cache keys. Pass null to count per isolate only
 * (local development and tests).
 */
export function limiter(origin: string | null): Limiter {
  const cache = origin ? sharedCache() : null;
  const url = async (key: string) => `${origin}/__limit/${(await sha256Hex(key)).slice(0, 40)}`;

  const read = async (key: string): Promise<Hit | null> => {
    const now = Date.now();
    let best: Hit | null = null;
    const mine = local.get(key);
    if (mine && mine.until > now) best = mine;
    else if (mine) local.delete(key);
    if (cache) {
      try {
        const res = await cache.match(await url(key));
        if (res) {
          const shared = (await res.json()) as Hit;
          if (shared.until > now && (!best || shared.count > best.count)) best = shared;
        }
      } catch {
        /* the shared count is a bonus; the local one still applies */
      }
    }
    return best;
  };

  return {
    async over(key, max) {
      const hit = await read(key);
      return !!hit && hit.count >= max;
    },
    async hit(key, windowMs) {
      const now = Date.now();
      const cur = await read(key);
      const next: Hit = cur ? { count: cur.count + 1, until: cur.until } : { count: 1, until: now + windowMs };
      local.set(key, next);
      if (local.size > 5000) for (const [k, v] of local) if (v.until <= now) local.delete(k);
      if (cache) {
        const ttl = Math.max(1, Math.ceil((next.until - now) / 1000));
        await cache
          .put(await url(key), new Response(JSON.stringify(next), { headers: { "content-type": "application/json", "cache-control": `max-age=${ttl}` } }))
          .catch(() => undefined);
      }
      return next.count;
    },
    async clear(key) {
      local.delete(key);
      if (cache) await cache.delete(await url(key)).catch(() => undefined);
    },
  };
}

/** Forgets every local count. Tests only. */
export function resetLimits(): void {
  local.clear();
}
