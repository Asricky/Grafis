import { interpolateColors, useCurrentFrame } from "remotion";
import { C, Cursor, Icon, Stage, Tick, cardStyle, keep, mono, ramp } from "./kit";

/**
 * Step 3, where things stand: Home's status card, with its count tiles (Perlu tindakan filled
 * amber), beside a design waiting for the PJ. Setujui is pressed: the design's tag turns from
 * Review to Siap tayang, Perlu tindakan drops from 2 to 1 and Berjalan rises from 3 to 4.
 */

const TAP = 70;
const TILES = [
  { label: "Perlu tindakan", from: 2, to: 1, focus: true },
  { label: "Berjalan", from: 3, to: 4, focus: false },
  { label: "Selesai", from: 1, to: 1, focus: false },
];

/** A count that rolls up to its new value. */
function Count({ from, to, t, color }: { from: number; to: number; t: number; color: string }) {
  const style = { position: "absolute" as const, left: 0, top: 0, fontSize: 40, lineHeight: "44px", color, ...mono };
  if (from === to) return <div style={style}>{from}</div>;
  return (
    <div style={{ position: "relative", height: 44, overflow: "hidden" }}>
      <div style={{ ...style, opacity: 1 - t, transform: `translateY(${-t * 30}px)` }}>{from}</div>
      <div style={{ ...style, opacity: t, transform: `translateY(${(1 - t) * 30}px)` }}>{to}</div>
    </div>
  );
}

export const TourStatus: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame);
  const done = ramp(frame, TAP + 2, TAP + 10) * k;
  const press = ramp(frame, TAP, TAP + 3) * (1 - ramp(frame, TAP + 3, TAP + 9));

  return (
    <Stage>
      {/* Home's status card. */}
      <div style={cardStyle({ left: 20, top: 22, width: 430, height: 316 })}>
        <div style={{ position: "absolute", left: 24, top: 20, fontSize: 30, fontWeight: 600, whiteSpace: "nowrap" }}>5 request berjalan</div>
        <div style={{ position: "absolute", left: 24, top: 66, display: "flex", alignItems: "center", gap: 8, fontSize: 20, color: C.muted, whiteSpace: "nowrap" }}>
          <Icon name="clock" size={22} color={C.muted} />
          Tayang terdekat 13 Des, H-3
        </div>
        {TILES.map((s, i) => {
          const t = ramp(frame, TAP + 6 + i * 4, TAP + 18 + i * 4) * k;
          const ink = s.focus ? C.onBlock : C.ink;
          return (
            <div key={s.label} style={{ position: "absolute", left: 24 + i * 130, top: 108, width: 118, height: 116, borderRadius: 20, background: s.focus ? C.amber : C.soft }}>
              <div style={{ position: "absolute", left: 14, top: 10, right: 10 }}>
                <Count from={s.from} to={s.to} t={t} color={ink} />
              </div>
              <div style={{ position: "absolute", left: 14, right: 8, bottom: 10, fontSize: 20, lineHeight: "22px", fontWeight: 600, color: s.focus ? "rgba(11,20,24,0.8)" : C.muted }}>{s.label}</div>
            </div>
          );
        })}
        <div style={{ position: "absolute", left: 24, top: 262, fontSize: 18, color: C.muted, whiteSpace: "nowrap", ...mono }}>Kuota minggu ini 2/4</div>
        <div style={{ position: "absolute", left: 262, top: 248, width: 144, height: 48, borderRadius: 24, background: C.mint, color: C.onBlock, fontSize: 20, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>
          Lihat request
        </div>
      </div>

      {/* The design waiting for the PJ. */}
      <div style={cardStyle({ left: 466, top: 22, width: 234, height: 316 })}>
        <div style={{ position: "absolute", left: 20, top: 22, height: 32 }}>
          <div style={{ position: "absolute", left: 0, top: 0, padding: "0 12px", height: 32, borderRadius: 10, background: C.skySoft, color: C.sky, fontSize: 20, lineHeight: "32px", whiteSpace: "nowrap", opacity: 1 - done, ...mono }}>Review</div>
          <div style={{ position: "absolute", left: 0, top: 0, padding: "0 12px", height: 32, borderRadius: 10, background: C.mintSoft, color: C.mint, fontSize: 20, lineHeight: "32px", whiteSpace: "nowrap", opacity: done, ...mono }}>Siap tayang</div>
        </div>
        <div style={{ position: "absolute", left: 20, top: 64, fontSize: 23, fontWeight: 600, whiteSpace: "nowrap" }}>Poster Webinar</div>
        <div style={{ position: "absolute", left: 20, top: 104, width: 194, height: 112, borderRadius: 16, background: C.blue, overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 16, top: 20, width: 110, height: 14, borderRadius: 7, background: C.white }} />
          <div style={{ position: "absolute", left: 16, top: 44, width: 84, height: 14, borderRadius: 7, background: C.white, opacity: 0.85 }} />
          <div style={{ position: "absolute", left: 16, top: 72, width: 62, height: 22, borderRadius: 11, background: C.mint }} />
          <div style={{ position: "absolute", right: -30, top: -34, width: 96, height: 96, borderRadius: 48, background: C.mint }} />
        </div>
        <div style={{ position: "absolute", left: 20, top: 240, width: 82, height: 50, borderRadius: 25, boxShadow: `inset 0 0 0 2px ${C.lineStrong}`, color: C.ink, fontSize: 20, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", opacity: 1 - done * 0.5 }}>
          Revisi
        </div>
        <div
          style={{
            position: "absolute",
            left: 110,
            top: 240,
            width: 104,
            height: 50,
            borderRadius: 25,
            background: interpolateColors(done, [0, 1], [C.mint, C.mintSoft]),
            color: interpolateColors(done, [0, 1], [C.onBlock, C.mint]),
            fontSize: 20,
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            transform: `scale(${1 - press * 0.08})`,
          }}
        >
          <div style={{ width: 22 * done, overflow: "hidden", display: "flex" }}>
            <Tick size={22} color={C.mint} progress={done} />
          </div>
          Setujui
        </div>
      </div>

      <Cursor
        frame={frame}
        visible={ramp(frame, 8, 16) * k}
        taps={[TAP]}
        path={[
          [0, 700, 390],
          [20, 700, 390],
          [58, 630, 284],
          [80, 630, 284],
          [112, 704, 390],
        ]}
      />
    </Stage>
  );
};
