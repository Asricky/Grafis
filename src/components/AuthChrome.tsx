import { cx } from "./ui";

/**
 * The night theme's identity line: one stroke that runs in from the left edge, dips under the
 * screen title and climbs to the top-right corner, as in the sign-in reference. A clip reveal
 * draws it in once on load (a dash animation miscounts the length once the SVG stretches);
 * reduced motion shows it finished.
 */
export function Wave({ className, gradientId = "auth-wave" }: { className?: string; gradientId?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 400 300" preserveAspectRatio="none" fill="none" className={cx("pointer-events-none animate-reveal-x", className)}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "var(--color-flare-magenta)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--color-flare-peach)" }} />
          <stop offset="1" style={{ stopColor: "var(--color-flare-amber)" }} />
        </linearGradient>
      </defs>
      <path
        d="M0 150 C 64 148, 100 200, 166 203 C 236 206, 292 184, 330 136 C 358 100, 378 66, 400 34"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The Eskalasi mark on a white disc: its dark-blue lettering needs a light ground on black. */
export function BrandMark({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full bg-white", className)} style={{ width: size, height: size, padding: Math.round(size * 0.16) }}>
      <img src="/brand/eskalasi-logo.webp" alt="" width={size} height={size} className="size-full object-contain" />
    </span>
  );
}
