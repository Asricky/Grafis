// Tells the page-transition CSS which way the user moved, by setting `data-nav` on <html>.
// React Router starts the View Transition in an effect after its subscribers run, so the
// attribute is in place before the browser builds the transition's pseudo-elements.

import type { createBrowserRouter } from "react-router";

type AppRouter = ReturnType<typeof createBrowserRouter>;
export type NavDirection = "forward" | "back" | "tab";

/** The four destinations of the tab bar. Moving between them cross-fades instead of sliding. */
const TABS = new Set(["/", "/requests", "/calendar", "/profile"]);

const depth = (path: string) => path.split("/").filter(Boolean).length;

export function directionFor(from: string, to: string): NavDirection {
  if (TABS.has(from) && TABS.has(to)) return "tab";
  const a = depth(from);
  const b = depth(to);
  if (b > a) return "forward";
  if (b < a) return "back";
  return "tab";
}

/** React Router keeps a running index in history.state; back and forward compare it. */
export function historyIndex(): number {
  const s = window.history.state as { idx?: unknown } | null;
  return typeof s?.idx === "number" ? s.idx : 0;
}

/** True when the previous history entry belongs to this app, so "back" stays inside it. */
export function canGoBack(): boolean {
  return historyIndex() > 0;
}

export function trackNavDirection(router: AppRouter): void {
  let last = router.state.location;
  let lastIdx = historyIndex();
  router.subscribe((state) => {
    if (state.location === last) return;
    const idx = historyIndex();
    const dir: NavDirection =
      state.historyAction === "POP" ? (idx < lastIdx ? "back" : "forward") : directionFor(last.pathname, state.location.pathname);
    document.documentElement.dataset.nav = dir;
    last = state.location;
    lastIdx = idx;
  });
}
