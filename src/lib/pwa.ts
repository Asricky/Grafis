// Install prompt and service-worker updates, exposed as a tiny external store for React.

import { useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaState {
  canInstall: boolean;
  installed: boolean;
  updateReady: boolean;
  isIos: boolean;
}

let deferred: BeforeInstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;
/** Set when the user presses "Muat ulang": the only time the page reloads itself. */
let userAsked = false;
const listeners = new Set<() => void>();

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

let state: PwaState = {
  canInstall: false,
  installed: isStandalone(),
  updateReady: false,
  isIos: typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent),
};

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function initPwa() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    set({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    set({ canInstall: false, installed: true });
  });

  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", async () => {
    // Whether a worker already served this page. On a first visit it did not, and the new
    // worker taking over a page it already matches is no reason to reload.
    const hadController = !!navigator.serviceWorker.controller;
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const track = (sw: ServiceWorker | null) => {
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            waiting = sw;
            set({ updateReady: true });
          }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) {
        waiting = reg.waiting;
        set({ updateReady: true });
      }
      reg.addEventListener("updatefound", () => track(reg.installing));
      // An installed app can stay open for days: look for a new deploy whenever it comes back to the
      // front or back online, and every few minutes while it is in use. At most once a minute.
      let lastCheck = Date.now();
      const check = () => {
        if (document.visibilityState !== "visible" || Date.now() - lastCheck < 60_000) return;
        lastCheck = Date.now();
        void reg.update().catch(() => undefined);
      };
      document.addEventListener("visibilitychange", check);
      window.addEventListener("focus", check);
      window.addEventListener("online", check);
      setInterval(check, 5 * 60 * 1000);
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        if (userAsked) {
          reloading = true;
          window.location.reload();
          return;
        }
        // Another tab applied an update: this page still runs the old code, so offer the reload
        // instead of taking the page away mid-task.
        if (hadController) set({ updateReady: true });
      });
    } catch {
      /* offline support is optional */
    }
  });
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const choice = await deferred.userChoice;
  deferred = null;
  set({ canInstall: false });
  return choice.outcome === "accepted";
}

export function applyUpdate() {
  userAsked = true;
  if (waiting) waiting.postMessage("skip-waiting");
  else window.location.reload();
}

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
