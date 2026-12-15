// Web Push on this device: turning it on and off, keeping the server's copy in step, and the state
// the Akun switch and the install prompt read. The service worker shows what arrives (scripts/vite-sw.ts).

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";

export type PushState = "loading" | "unsupported" | "needs-install" | "denied" | "off" | "on";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const bin = atob((b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(sub: PushSubscription, key: string): boolean {
  const have = sub.options.applicationServerKey;
  if (!have) return false;
  const a = new Uint8Array(have);
  const b = keyBytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** A short label saved with the device, e.g. "Android, Chrome, terpasang". */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /iphone/i.test(ua) ? "iPhone" : /ipad/i.test(ua) || isIos() ? "iPad" : /android/i.test(ua) ? "Android" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "Linux";
  const browser = /edg\//i.test(ua) ? "Edge" : /samsungbrowser/i.test(ua) ? "Samsung Internet" : /firefox|fxios/i.test(ua) ? "Firefox" : /chrome|crios/i.test(ua) ? "Chrome" : "Safari";
  return `${os}, ${browser}${isStandalone() ? ", terpasang" : ""}`;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new ApiError(0, "Notifikasi belum siap di perangkat ini. Muat ulang halaman, lalu coba lagi.");
  return reg;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

const send = (sub: PushSubscription) => api<{ ok: boolean }>("/push/devices", { body: { ...sub.toJSON(), device: deviceLabel() } });

/** Asks for permission (call it from a tap: iPhone refuses otherwise), subscribes, and sends a test notification. */
export async function enablePush(key: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new ApiError(0, permission === "denied" ? "Izin notifikasi ditolak. Izinkan dari pengaturan browser atau HP, lalu coba lagi." : "Notifikasi belum diizinkan.");
  }
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await send(sub);
  // Proof it works. A failure here is not worth undoing the switch for.
  await api("/push/test", { body: { endpoint: sub.endpoint } }).catch(() => undefined);
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await api("/push/devices", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => undefined);
  await sub.unsubscribe();
}

/** On sign-out: the server forgets this device for the account. The next account to sign in here takes it over. */
export async function forgetPushDevice(): Promise<void> {
  const sub = await currentSubscription().catch(() => null);
  if (sub) await api("/push/devices", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => undefined);
}

/**
 * Each time the app opens: if notifications are on here, tell the server which account uses this
 * device now. The server writes only when something changed.
 */
export async function syncPush(key: string): Promise<void> {
  if (!key || !pushSupported() || Notification.permission !== "granted") return;
  try {
    let sub = await currentSubscription();
    if (!sub) return;
    if (!sameKey(sub, key)) {
      await sub.unsubscribe();
      sub = await (await registration()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    }
    await send(sub);
  } catch {
    /* the switch in Akun shows what's wrong when someone looks */
  }
}

async function readState(key: string): Promise<PushState> {
  if (!key) return "unsupported";
  if (!pushSupported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  return (await currentSubscription().catch(() => null)) ? "on" : "off";
}

/** This device's notification state, and a way to read it again after a change. */
export function usePushState(key: string): { state: PushState; refresh: () => Promise<void> } {
  const [state, setState] = useState<PushState>("loading");
  const refresh = useCallback(async () => setState(await readState(key)), [key]);
  useEffect(() => {
    void refresh();
    // Permission can change in the system settings while the app sits in the background.
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);
  return { state, refresh };
}
