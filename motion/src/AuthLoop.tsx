import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame } from "remotion";

/**
 * Sign-in loop for DCM Workspace: one request card moves from Baru through Didesain and Review
 * to Siap tayang while its poster is laid out, line by line, then settles back to Baru so frame
 * 180 meets frame 0. Colours are the app's: charcoal, mint #8DEAB4 and blue #0065FF, each block
 * with its own ink. The copy is Indonesian and made up.
 */

export const LOOP_FRAMES = 180;

const BODY = "DCM Jakarta";
const DISPLAY = "DCM Barlow";
const MONO = "DCM Mono";

const C = {
  page: "#1c2023",
  ink: "#f3f5f4",
  muted: "#9ba5a9",
  line: "rgba(255,255,255,0.12)",
  track: "rgba(255,255,255,0.1)",
  mint: "#8deab4",
  blue: "#0065ff",
  sky: "#a9d4ff",
  amber: "#ffcb52",
  white: "#ffffff",
  onBlock: "#0b1418",
} as const;

const out = Easing.bezier(0.22, 1, 0.36, 1);

/** Eased 0..1 between two frames, clamped on both sides. */
function ramp(frame: number, from: number, to: number): number {
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: out });
}

/** Everything the loop builds fades away between these frames, ready for frame 0. */
const RESET: [number, number] = [164, 176];

function useFonts() {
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

const STAGES = [
  { at: 0, label: "Baru", bg: C.white },
  { at: 34, label: "Didesain", bg: C.sky },
  { at: 96, label: "Review", bg: C.amber },
  { at: 128, label: "Siap tayang", bg: C.mint },
];

/** Each label fades in at its stage and out as the next one arrives; Baru returns after the reset. */
function pillOpacity(frame: number, i: number): number {
  if (i === 0) return Math.max(1 - ramp(frame, STAGES[1]!.at, STAGES[1]!.at + 6), ramp(frame, RESET[0] + 4, RESET[1]));
  const next = STAGES[i + 1]?.at ?? RESET[0];
  return ramp(frame, STAGES[i]!.at, STAGES[i]!.at + 8) * (1 - ramp(frame, next, next + 6));
}

function StatusPill({ frame }: { frame: number }) {
  return (
    <div style={{ position: "relative", height: 56, width: 260 }}>
      {STAGES.map((s, i) => {
        const visible = pillOpacity(frame, i);
        return (
          <div
            key={s.label}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              height: 56,
              padding: "0 24px",
              borderRadius: 999,
              display: "flex",
              alignItems: "center",
              background: s.bg,
              color: C.onBlock,
              fontFamily: `"${MONO}", monospace`,
              fontSize: 26,
              fontWeight: 500,
              opacity: visible,
              transform: `translateY(${(1 - visible) * 10}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {s.label}
          </div>
        );
      })}
    </div>
  );
}

function Progress({ frame }: { frame: number }) {
  const reset = ramp(frame, RESET[0], RESET[1]);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
      {STAGES.map((s, i) => {
        const fill = i === 0 ? 1 : ramp(frame, s.at, s.at + 12) * (1 - reset);
        return (
          <div key={s.label} style={{ height: 12, borderRadius: 99, background: C.track, overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 99, background: C.mint, transformOrigin: "left", transform: `scaleX(${fill})` }} />
          </div>
        );
      })}
    </div>
  );
}

/** Text that is laid out from left to right, as a designer drops it onto the poster. */
function Wipe({ progress, children, style }: { progress: number; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ clipPath: `inset(-4px ${(1 - progress) * 100}% -4px 0)`, whiteSpace: "nowrap", ...style }}>{children}</div>;
}

/** The poster on the card, laid out element by element while the status says Didesain. */
function Artboard({ frame }: { frame: number }) {
  const fade = 1 - ramp(frame, RESET[0], RESET[1]);
  const panel = ramp(frame, 38, 54);
  const shape = spring({ frame: frame - 48, fps: 30, config: { damping: 14, stiffness: 110 } });
  const head1 = ramp(frame, 54, 66);
  const head2 = ramp(frame, 60, 76);
  const body = ramp(frame, 70, 84);
  const date = ramp(frame, 76, 88);
  const cta = spring({ frame: frame - 84, fps: 30, config: { damping: 15, stiffness: 140 } });
  return (
    <div style={{ position: "relative", height: 330, borderRadius: 28, border: `2px dashed rgba(255,255,255,${0.18 * (1 - panel * fade)})`, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: fade,
          clipPath: `inset(0 ${(1 - panel) * 100}% 0 0 round 26px)`,
          background: C.blue,
          color: C.white,
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -60,
            top: -70,
            width: 250,
            height: 250,
            borderRadius: 125,
            background: C.mint,
            transform: `scale(${shape})`,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 150,
            top: 132,
            width: 64,
            height: 64,
            borderRadius: 32,
            border: `10px solid ${C.mint}`,
            transform: `scale(${spring({ frame: frame - 56, fps: 30, config: { damping: 12, stiffness: 130 } })})`,
          }}
        />
        <div style={{ position: "absolute", left: 40, top: 34, fontFamily: `"${DISPLAY}", sans-serif`, fontWeight: 700, fontSize: 58, lineHeight: "56px", textTransform: "uppercase" }}>
          <Wipe progress={head1}>Open</Wipe>
          <Wipe progress={head2}>Recruitment</Wipe>
        </div>
        <Wipe progress={body} style={{ position: "absolute", left: 40, top: 160, fontFamily: `"${MONO}", monospace`, fontSize: 22, color: "rgba(255,255,255,0.92)" }}>
          Divisi Ekraf, periode 2026
        </Wipe>
        <Wipe
          progress={date}
          style={{ position: "absolute", left: 40, top: 198, height: 34, padding: "0 12px", borderRadius: 10, background: "rgba(255,255,255,0.18)", display: "flex", alignItems: "center", fontFamily: `"${MONO}", monospace`, fontSize: 20 }}
        >
          Daftar sampai 20 Des
        </Wipe>
        <div
          style={{
            position: "absolute",
            left: 40,
            bottom: 36,
            height: 50,
            padding: "0 28px",
            borderRadius: 25,
            background: C.mint,
            color: C.onBlock,
            display: "flex",
            alignItems: "center",
            fontFamily: `"${DISPLAY}", sans-serif`,
            fontWeight: 700,
            fontSize: 28,
            textTransform: "uppercase",
            transform: `scale(${cta})`,
            transformOrigin: "left center",
          }}
        >
          Daftar
        </div>
      </div>
      <Cursor frame={frame} />
    </div>
  );
}

/** The designer's pointer, visiting each element as it appears. */
function Cursor({ frame }: { frame: number }) {
  const keys = [36, 50, 62, 76, 86, 96];
  const x = interpolate(frame, keys, [430, 500, 250, 300, 120, 330], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const y = interpolate(frame, keys, [250, 70, 100, 170, 260, 300], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const opacity = ramp(frame, 34, 40) * (1 - ramp(frame, 94, 102));
  return (
    <svg width="40" height="48" viewBox="0 0 20 24" style={{ position: "absolute", left: x, top: y, opacity, filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.35))" }}>
      <path d="M2 2 L2 19 L6.5 14.8 L9.6 21.6 L12.6 20.3 L9.6 13.6 L15.6 13.4 Z" fill={C.white} stroke={C.onBlock} strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** The PJ's reply while the status says Review. */
function ReviewBubble({ frame }: { frame: number }) {
  const show = spring({ frame: frame - 100, fps: 30, config: { damping: 15, stiffness: 150 } }) * (1 - ramp(frame, RESET[0], RESET[1]));
  const tick = ramp(frame, 114, 122);
  return (
    <div
      style={{
        position: "absolute",
        right: 64,
        top: 452,
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "12px 22px 12px 12px",
        borderRadius: 32,
        background: C.white,
        color: C.onBlock,
        boxShadow: "0 24px 48px -20px rgba(0,0,0,0.7)",
        opacity: show,
        transform: `translateY(${(1 - show) * 18}px) scale(${0.92 + show * 0.08})`,
        transformOrigin: "right top",
      }}
    >
      <div style={{ width: 52, height: 52, borderRadius: 26, background: C.blue, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: `"${MONO}", monospace`, fontSize: 20 }}>PJ</div>
      <span style={{ fontSize: 27, fontWeight: 600 }}>Oke, lanjut tayang</span>
      <svg width="30" height="30" viewBox="0 0 24 24" style={{ opacity: tick }}>
        <path d="M5 12.5 L10 17 L19 7" fill="none" stroke={C.blue} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="22" strokeDashoffset={22 * (1 - tick)} />
      </svg>
    </div>
  );
}

/** Pops onto the card's corner when the request is ready to go out. */
function ReadyBadge({ frame }: { frame: number }) {
  const pop = spring({ frame: frame - 130, fps: 30, config: { damping: 11, stiffness: 160 } }) * (1 - ramp(frame, RESET[0], RESET[1]));
  return (
    <div
      style={{
        position: "absolute",
        right: 40,
        top: 40,
        width: 92,
        height: 92,
        borderRadius: 46,
        background: C.mint,
        boxShadow: "0 0 0 10px rgba(141,234,180,0.18), 0 20px 40px -16px rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transform: `scale(${pop})`,
      }}
    >
      <svg width="46" height="46" viewBox="0 0 24 24">
        <path d="M5 12.5 L10 17 L19 7" fill="none" stroke={C.onBlock} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export const AuthLoop: React.FC = () => {
  useFonts();
  const frame = useCurrentFrame();
  const ready = ramp(frame, 128, 136) * (1 - ramp(frame, RESET[0], RESET[1]));

  // The frame is the card itself: the page rounds its corners and draws its ring, so nothing
  // here should look like a second frame around it.
  return (
    <AbsoluteFill style={{ fontFamily: `"${BODY}", sans-serif`, padding: 44, background: C.page, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, paddingRight: 110 }}>
        <div style={{ width: 84, height: 84, borderRadius: 24, background: C.mint, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={C.onBlock} strokeWidth="2">
            <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
            <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
            <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
            <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: `"${DISPLAY}", sans-serif`, fontSize: 46, fontWeight: 700, lineHeight: "46px", textTransform: "uppercase" }}>Poster Open Recruitment</div>
          <div style={{ marginTop: 8, fontFamily: `"${MONO}", monospace`, fontSize: 24, color: C.muted }}>Feed carousel, Ekraf</div>
        </div>
      </div>
      <div style={{ marginTop: 32 }}>
        <Artboard frame={frame} />
      </div>
      <div style={{ marginTop: 32, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <StatusPill frame={frame} />
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: `"${MONO}", monospace`, fontSize: 26, color: ready > 0.5 ? C.ink : C.muted }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={ready > 0.5 ? C.mint : C.muted} strokeWidth="2" strokeLinecap="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          Tayang 12 Des
        </div>
      </div>
      <div style={{ marginTop: 28 }}>
        <Progress frame={frame} />
      </div>
      <ReviewBubble frame={frame} />
      <ReadyBadge frame={frame} />
    </AbsoluteFill>
  );
};
