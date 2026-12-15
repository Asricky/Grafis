// Emits /sw.js at build time with the list of hashed assets to precache.
// Navigations: network first, cached app shell when offline. Hashed assets: cache first.
// /api is never cached, so private data does not outlive the session on a shared phone.
// Push: shows what the server sends (server/push) and opens the request when it is tapped.

import type { Plugin } from "vite";
import { createHash } from "node:crypto";

const STATIC = [
  "/manifest.webmanifest",
  "/theme-boot.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
  "/brand/eskalasi-logo.webp",
  "/brand/eskalasi-mascot.webp",
];

const template = (version: string, precache: string[]) => `/* DCM Workspace service worker ${version} */
const VERSION = ${JSON.stringify(version)};
const SHELL = "shell-" + VERSION;
const RUNTIME = "runtime-v1";
const PRECACHE = ${JSON.stringify(precache)};

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(self.registration.showNotification(data.title || "DCM Workspace", {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { url: data.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const url = new URL(path, self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const client = open.find((c) => new URL(c.url).origin === self.location.origin);
    if (client) {
      await client.focus();
      // The app routes it without a reload (see Shell); an old page that ignores it still comes forward.
      client.postMessage({ type: "open", url: url.pathname + url.search });
      return;
    }
    await self.clients.openWindow(url.href);
  })());
});

// The push service rotated this device's subscription: hand the new one to the server.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const sub = event.newSubscription || (event.oldSubscription && await self.registration.pushManager.subscribe(event.oldSubscription.options));
    if (!sub) return;
    await fetch("/api/push/devices", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign(sub.toJSON(), { device: "" })),
    }).catch(() => undefined);
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match("/")) || Response.error();
      }
    })());
    return;
  }

  // Not hashed, so it goes to the network first and uses the cached copy only offline.
  if (url.pathname === "/theme-boot.js") {
    event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || Response.error()));
    return;
  }

  if (/^\\/(assets|icons|brand)\\//.test(url.pathname) || url.pathname === "/manifest.webmanifest") {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && res.type === "basic") {
        const cache = await caches.open(RUNTIME);
        cache.put(req, res.clone());
      }
      return res;
    })());
  }
});
`;

export function serviceWorker(): Plugin {
  return {
    name: "dcm-service-worker",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .filter((f) => !f.endsWith(".woff2") || /latin-(ext-)?wght/.test(f) || /latin/.test(f))
        .sort();
      const version = createHash("sha256").update(files.join("|")).digest("hex").slice(0, 10);
      const precache = ["/", ...files.map((f) => "/" + f), ...STATIC];
      this.emitFile({ type: "asset", fileName: "sw.js", source: template(version, precache) });
    },
  };
}
