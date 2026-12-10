import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate, interpolateColors, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Shared pieces for the onboarding tour clips. Each clip is 720 x 360 at 30 fps and loops: 4
 * frames before its end everything it built has faded back to its frame-0 state, so the last
 * frame meets frame 0. Most run 150 frames; a clip with more to show sets its own length.
 * The clips show at about 330px wide in the tour card, so type stays at 20px or more here.
 * Colours are the app's night theme: the charcoal page under Home's colour field, raised cards,
 * mint #8DEAB4 and blue #0065FF, each block with its own ink.
 */

export const TOUR_FRAMES = 150;
export const TOUR_WIDTH = 720;
export const TOUR_HEIGHT = 360;
export const RESET: [number, number] = [132, 146];

export const BODY = "DCM Jakarta";
export const DISPLAY = "DCM Barlow";
export const MONO = "DCM Mono";

export const C = {
  page: "#141719",
  surface: "#202427",
  raised: "#23282c",
  ink: "#f3f5f4",
  inkSoft: "#d2d8d6",
  muted: "#9ba5a9",
  line: "rgba(255,255,255,0.1)",
  lineStrong: "rgba(255,255,255,0.16)",
  track: "rgba(255,255,255,0.1)",
  soft: "rgba(255,255,255,0.07)",
  orbitDeep: "#b5f2cf",
  mintSoft: "rgba(141,234,180,0.14)",
  skySoft: "rgba(169,212,255,0.14)",
  alert: "#ff5a4f",
  chipInk: "#111518",
  mint: "#8deab4",
  blue: "#0065ff",
  sky: "#a9d4ff",
  amber: "#ffcb52",
  white: "#ffffff",
  onBlock: "#0b1418",
  dayPage: "#eef2f1",
  dayInk: "#111518",
  dayMuted: "#545e64",
  dayLine: "#e2e7e6",
} as const;

export const out = Easing.bezier(0.22, 1, 0.36, 1);

/** Eased 0..1 between two frames, clamped on both sides. */
export function ramp(frame: number, from: number, to: number): number {
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: out });
}

/** A spring that starts at `at`, for things that pop in. */
export function pop(frame: number, at: number, stiffness = 150): number {
  return spring({ frame: frame - at, fps: 30, config: { damping: 14, stiffness } });
}

/** 1 until the loop resets, then 0 four frames before `total`. Multiply what a clip builds by it. */
export function keep(frame: number, total = TOUR_FRAMES): number {
  return 1 - ramp(frame, total - 18, total - 4);
}

export function useFonts() {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    const faces = [
      new FontFace(BODY, `url(${staticFile("fonts/plus-jakarta-sans-latin-wght-normal.woff2")}) format("woff2")`, { weight: "200 800" }),
      new FontFace(DISPLAY, `url(${staticFile("fonts/barlow-condensed-latin-700-normal.woff2")}) format("woff2")`, { weight: "700" }),
      new FontFace(MONO, `url(${staticFile("fonts/dm-mono-latin-500-normal.woff2")}) format("woff2")`, { weight: "500" }),
    ];
    Promise.all(faces.map((f) => f.load().then((loaded) => document.fonts.add(loaded))))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
}

export const display: CSSProperties = { fontFamily: `"${DISPLAY}", sans-serif`, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0 };
export const mono: CSSProperties = { fontFamily: `"${MONO}", monospace`, fontWeight: 500 };

export function Stage({ children, style, day = 0 }: { children: ReactNode; style?: CSSProperties; day?: number }) {
  useFonts();
  return (
    <AbsoluteFill style={{ fontFamily: `"${BODY}", sans-serif`, background: C.page, color: C.ink, overflow: "hidden", ...style }}>
      <Glow day={day} />
      {children}
    </AbsoluteFill>
  );
}

const NIGHT_GLOW = ["rgba(141,234,180,0.46)", "rgba(0,101,255,0.88)", "rgba(0,101,255,0.4)"];
const DAY_GLOW = ["rgba(141,234,180,0.78)", "rgba(169,212,255,0.88)", "rgba(0,101,255,0.3)"];

/**
 * Home's colour field (`.hero-field` in the app): three soft lights, mint top left and blue top
 * right, fading out by the middle of the frame. They drift once around per loop, so the last
 * frame meets the first. `day` blends to the paler lights of the light theme.
 */
export function Glow({ day = 0 }: { day?: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = (frame / durationInFrames) * Math.PI * 2;
  const tint = (i: number) => interpolateColors(day, [0, 1], [NIGHT_GLOW[i]!, DAY_GLOW[i]!]);
  const lights = [
    { size: 560, left: -220 + Math.sin(t) * 26, top: -300 + Math.cos(t) * 20 },
    { size: 620, left: 360 - Math.sin(t) * 30, top: -330 + Math.sin(t) * 22 },
    { size: 460, left: 150 + Math.cos(t) * 34, top: -230 - Math.sin(t) * 18 },
  ];
  const mask = "linear-gradient(to bottom, #000 30%, transparent 78%)";
  return (
    <AbsoluteFill style={{ maskImage: mask, WebkitMaskImage: mask }}>
      {lights.map((l, i) => (
        <div key={i} style={{ position: "absolute", left: l.left, top: l.top, width: l.size, height: l.size, borderRadius: "50%", background: `radial-gradient(closest-side, ${tint(i)}, transparent)` }} />
      ))}
    </AbsoluteFill>
  );
}

/** A raised card, as Home's status card and Akun's cards are drawn: the raised fill, a hairline, a soft shadow. */
export function cardStyle(extra?: CSSProperties): CSSProperties {
  return { position: "absolute", background: C.raised, borderRadius: 32, boxShadow: `inset 0 0 0 2px ${C.line}, 0 18px 40px rgba(0,0,0,0.3)`, ...extra };
}

/** Lucide's outlines for the icons the clips borrow from the app. */
const ICONS = {
  grid: ["M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z", "M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z"],
  image: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M9 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z", "m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"],
  phone: ["M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M12 18h.01"],
  clock: ["M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", "M12 6v6l4 2"],
  bell: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"],
  rotate: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"],
  sparkles: ["M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z", "M20 2v4", "M22 4h-4", "M4 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"],
  moon: ["M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"],
  sun: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", "M12 2v2", "M12 20v2", "m4.93 4.93 1.41 1.41", "m17.66 17.66 1.41 1.41", "M2 12h2", "M20 12h2", "m6.34 17.66-1.41 1.41", "m19.07 4.93-1.41 1.41"],
  arrowRight: ["M5 12h14", "m12 5 7 7-7 7"],
  arrowLeft: ["m12 19-7-7 7-7", "M19 12H5"],
  chevronLeft: ["m15 18-6-6 6-6"],
  chevronRight: ["m9 18 6-6-6-6"],
  calendar: ["M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M16 2v4", "M8 2v4", "M3 10h18"],
} as const;

export function Icon({ name, size = 24, color, width = 2, style }: { name: keyof typeof ICONS; size?: number; color: string; width?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" style={style}>
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/**
 * The pointer, moving through `path` (frames and positions) and pressing at each `taps` frame:
 * it dips and a ring spreads from its tip.
 */
export function Cursor({ frame, path, taps, visible }: { frame: number; path: [number, number, number][]; taps: number[]; visible: number }) {
  const keys = path.map((p) => p[0]);
  const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) } as const;
  const x = interpolate(frame, keys, path.map((p) => p[1]), ease);
  const y = interpolate(frame, keys, path.map((p) => p[2]), ease);
  const press = taps.reduce((acc, t) => Math.max(acc, ramp(frame, t, t + 3) * (1 - ramp(frame, t + 3, t + 8))), 0);
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity: visible, pointerEvents: "none" }}>
      {taps.map((t) => {
        const r = ramp(frame, t, t + 14);
        return (
          <div
            key={t}
            style={{
              position: "absolute",
              left: -26,
              top: -26,
              width: 52,
              height: 52,
              borderRadius: 26,
              border: `3px solid ${C.mint}`,
              opacity: r > 0 && r < 1 ? 1 - r : 0,
              transform: `scale(${0.4 + r * 0.9})`,
            }}
          />
        );
      })}
      <svg width="40" height="48" viewBox="0 0 20 24" style={{ position: "absolute", left: -4, top: -2, transform: `scale(${1 - press * 0.14})`, transformOrigin: "4px 2px", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.35))" }}>
        <path d="M2 2 L2 19 L6.5 14.8 L9.6 21.6 L12.6 20.3 L9.6 13.6 L15.6 13.4 Z" fill={C.white} stroke={C.onBlock} strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** A tick that draws itself as `progress` goes from 0 to 1. */
export function Tick({ size, color, progress, width = 3 }: { size: number; color: string; progress: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M5 12.5 L10 17 L19 7" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="22" strokeDashoffset={22 * (1 - progress)} />
    </svg>
  );
}

/** Text revealed left to right, as if typed. */
export function Typed({ progress, children, style }: { progress: number; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ clipPath: `inset(-6px ${(1 - progress) * 100}% -6px 0)`, whiteSpace: "nowrap", ...style }}>{children}</div>;
}
