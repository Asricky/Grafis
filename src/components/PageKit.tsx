import type { ReactNode } from "react";
import { cx } from "./ui";
import "./home.css";

/**
 * Home's colour field, behind the top of any other page. Put it first on the page, before the
 * header: the wrapper is `relative` without a stacking context of its own, so the field (z-index -1)
 * paints under every card while it reaches up to the top edge of the screen. On a phone it bleeds
 * to the edges; from 1024px it is a rounded panel a little wider than the page, with the header
 * row and everything under it inset from its edges.
 */
export function TopGlow({ size = "page" }: { size?: "tab" | "page" }) {
  return (
    <div aria-hidden className="relative">
      <div
        className={cx(
          "hero-field -top-[calc(env(safe-area-inset-top)+16px)] -right-5 -left-5 sm:-right-6 sm:-left-6",
          // From 1024px it reaches 20px past the content on each side, so no control sits on its edge.
          "lg:top-0 lg:-right-5 lg:-left-5 lg:rounded-sheet",
          size === "tab" ? "h-[calc(env(safe-area-inset-top)+380px)] lg:h-[380px]" : "h-[calc(env(safe-area-inset-top)+300px)] lg:h-[300px]",
        )}
      >
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

/**
 * A tab page's title, centred and set large on the colour field, the way Home sets its greeting.
 * `lead` sits above the title (Akun puts the photo there); `children` go under the subtitle.
 */
export function PageTitle({ title, subtitle, lead, children }: { title: ReactNode; subtitle?: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col items-center px-2 pt-2 pb-7 text-center lg:pt-4 lg:pb-9">
      {lead && <div className="mb-3 animate-rise-in">{lead}</div>}
      <h1 className="title-page max-w-full [overflow-wrap:anywhere] animate-rise-in [animation-delay:40ms]">{title}</h1>
      {subtitle && <p className="mt-2 max-w-[46ch] text-meta text-ink-soft animate-rise-in [animation-delay:90ms]">{subtitle}</p>}
      {children && <div className="mt-3 flex flex-wrap justify-center gap-1.5 animate-rise-in [animation-delay:130ms]">{children}</div>}
    </section>
  );
}
