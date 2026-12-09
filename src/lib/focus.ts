/**
 * Brings the first invalid field into view and focuses it. A radio group gets its first option
 * focused, since the group itself takes no focus. Runs after React paints the error state.
 */
export function revealFirstError(): void {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>("[aria-invalid='true']");
    if (!el) return;
    const target = el.getAttribute("role") === "radiogroup" ? (el.querySelector<HTMLElement>("[role='radio']") ?? el) : el;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Center it: the floating action bar covers the bottom of the screen.
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    target.focus({ preventScroll: true });
  });
}
