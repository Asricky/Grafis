import { interpolate, useCurrentFrame } from "remotion";
import { C, Stage, Tick, display, keep, mono, out, pop, ramp, RESET } from "./kit";

/**
 * Step 1, the whole flow: a request card travels along five stops, Brief, Dicek DCM, Didesain,
 * Kamu cek, Tayang. Each stop fills mint as the card reaches it; at Kamu cek a tick draws, at
 * Tayang a badge pops. Then the card fades and comes back at the start.
 */

const STOPS = [
  { at: 0, label: "Brief", pill: "Baru", bg: C.white },
  { at: 28, label: "Dicek DCM", pill: "Dicek", bg: C.white },
  { at: 56, label: "Didesain", pill: "Didesain", bg: C.sky },
  { at: 86, label: "Kamu cek", pill: "Review", bg: C.amber },
  { at: 114, label: "Tayang", pill: "Siap tayang", bg: C.mint },
];
const X = [78, 219, 360, 501, 642];
const TRACK_Y = 262;
const CARD_W = 312;

function cardX(frame: number): number {
  // Moves in the 14 frames before each stop, rests in between; after the reset it is at stop 0.
  if (frame >= RESET[0] + 6) return X[0]!;
  const keys: number[] = [0];
  const xs: number[] = [X[0]!];
  for (let i = 1; i < STOPS.length; i++) {
    keys.push(STOPS[i]!.at - 14, STOPS[i]!.at);
    xs.push(X[i - 1]!, X[i]!);
  }
  return interpolate(frame, keys, xs, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: out });
}

function stage(frame: number): number {
  let s = 0;
  STOPS.forEach((st, i) => {
    if (frame >= st.at) s = i;
  });
  return frame >= RESET[0] + 6 ? 0 : s;
}

export const TourWelcome: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame);
  // Fades out while the reset runs and back in at stop 0, so frame 150 is frame 0.
  const cardOpacity = frame < RESET[0] ? 1 : 1 - ramp(frame, RESET[0], RESET[0] + 6) + ramp(frame, RESET[0] + 7, RESET[1]);
  const x = Math.min(Math.max(cardX(frame) - CARD_W / 2, 24), 720 - 24 - CARD_W);
  const s = stage(frame);
  const tick = ramp(frame, 96, 106) * k;
  const badge = pop(frame, 118, 170) * k;

  return (
    <Stage>
      {/* The track and its stops. */}
      <div style={{ position: "absolute", left: X[0], top: TRACK_Y - 3, width: X[4]! - X[0]!, height: 6, borderRadius: 3, background: C.track }} />
      <div
        style={{
          position: "absolute",
          left: X[0],
          top: TRACK_Y - 3,
          width: X[4]! - X[0]!,
          height: 6,
          borderRadius: 3,
          background: C.mint,
          transformOrigin: "left",
          transform: `scaleX(${((cardX(frame) - X[0]!) / (X[4]! - X[0]!)) * k})`,
        }}
      />
      {STOPS.map((st, i) => {
        const reached = i === 0 ? 1 : ramp(frame, st.at - 2, st.at + 4) * k;
        return (
          <div key={st.label}>
            <div
              style={{
                position: "absolute",
                left: X[i]! - 17,
                top: TRACK_Y - 17,
                width: 34,
                height: 34,
                borderRadius: 17,
                background: C.page,
                border: `4px solid ${reached > 0.5 ? C.mint : "rgba(255,255,255,0.22)"}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ width: 14, height: 14, borderRadius: 7, background: C.mint, transform: `scale(${reached})` }} />
            </div>
            <div
              style={{
                position: "absolute",
                left: X[i]! - 70,
                width: 140,
                top: TRACK_Y + 32,
                textAlign: "center",
                fontSize: 24,
                fontWeight: 600,
                color: i === s ? C.ink : C.muted,
              }}
            >
              {st.label}
            </div>
          </div>
        );
      })}

      {/* The request card. */}
      <div
        style={{
          position: "absolute",
          left: x,
          top: 54,
          width: CARD_W,
          padding: "20px 22px",
          borderRadius: 28,
          background: C.surface,
          boxShadow: "0 24px 48px -24px rgba(0,0,0,0.8)",
          border: `1px solid ${C.line}`,
          opacity: cardOpacity,
        }}
      >
        <div style={{ ...display, fontSize: 38, lineHeight: "40px", whiteSpace: "nowrap" }}>Poster Webinar</div>
        <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ position: "relative", height: 44, flex: 1 }}>
            {STOPS.map((st, i) => {
              const on = i === s ? 1 : 0;
              return (
                <div
                  key={st.pill}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    height: 44,
                    padding: "0 18px",
                    borderRadius: 22,
                    display: "flex",
                    alignItems: "center",
                    background: st.bg,
                    color: C.onBlock,
                    ...mono,
                    fontSize: 24,
                    whiteSpace: "nowrap",
                    opacity: on,
                  }}
                >
                  {st.pill}
                </div>
              );
            })}
          </div>
          <div style={{ opacity: tick, width: 44, height: 44, borderRadius: 22, background: C.blue, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Tick size={28} color={C.white} progress={tick} />
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            right: -14,
            top: -14,
            width: 52,
            height: 52,
            borderRadius: 26,
            background: C.mint,
            boxShadow: "0 0 0 8px rgba(141,234,180,0.18)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transform: `scale(${badge})`,
          }}
        >
          <Tick size={30} color={C.onBlock} progress={1} />
        </div>
      </div>
    </Stage>
  );
};
