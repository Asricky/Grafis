import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "./ui";

/**
 * Action bar pinned to the bottom, in the tab bar's place on pages that hide it.
 * Full width on phones; from 1024px it floats as a rounded panel.
 * Rendered into <body>: a transformed ancestor would anchor a fixed bar to the page instead of the viewport.
 */
export function FloatingBar({
  children,
  width = 640,
  hideFromXl = false,
  hideFromLg = false,
}: {
  children: ReactNode;
  width?: number;
  hideFromXl?: boolean;
  hideFromLg?: boolean;
}) {
  return createPortal(
    <div
      className={cx("fixed inset-x-0 bottom-0 z-40 animate-fade-in lg:bottom-6 lg:pr-8 lg:pl-[132px]", hideFromXl && "xl:hidden", hideFromLg && "lg:hidden")}
      style={{ "--bar-w": `${width}px` } as CSSProperties}
    >
      {/* Glass, with the view-transition name on the glass itself so its blur can see the page behind it. */}
      <div className="vt-action-bar glass border-t border-line pb-[env(safe-area-inset-bottom)] shadow-nav lg:mx-auto lg:max-w-[var(--bar-w)] lg:rounded-full lg:border lg:pb-0 lg:shadow-float">
        <div className="mx-auto flex max-w-[var(--bar-w)] items-center gap-2 px-4 py-3 lg:p-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
