// Same-page View Transitions for Home's cards: a card grows into the panel it opens and shrinks
// back when the panel closes. The browser animates whatever carries the same
// `view-transition-name` before and after the change; `components/home.css` styles that motion.
// Without the API, or with reduced motion, the change simply happens.

import { flushSync } from "react-dom";

export const prefersReducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** A `view-transition-name` for one request's card; names must start with a letter. */
export function morphName(id: string): string {
  return `morph-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/**
 * Runs `update` inside a same-document view transition, holding the page still while one element
 * morphs. `dir` lands on `<html data-morph>` for the transition only, so CSS can tell an opening
 * from a closing (the scrim's blur rises on one and falls on the other).
 */
export function morph(update: () => void, done?: () => void, dir?: "open" | "close"): void {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) {
    update();
    done?.();
    return;
  }
  const root = document.documentElement;
  const before = root.dataset.nav;
  root.dataset.nav = "morph";
  if (dir) root.dataset.morph = dir;
  const transition = document.startViewTransition(() => flushSync(update));
  void transition.finished.finally(() => {
    done?.();
    if (root.dataset.morph === dir) delete root.dataset.morph;
    if (root.dataset.nav !== "morph") return;
    if (before) root.dataset.nav = before;
    else delete root.dataset.nav;
  });
}
