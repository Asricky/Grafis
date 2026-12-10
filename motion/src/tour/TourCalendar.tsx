import { interpolate, interpolateColors, useCurrentFrame } from "remotion";
import { C, Cursor, Icon, Stage, cardStyle, display, keep, mono, pop, ramp } from "./kit";

/**
 * Step 4, the calendar page: the division filter, December 2026 with a dot under each publish
 * date (coloured by status, as in the app), and the selected day as a poster. Semua divisi adds
 * the other divisions' dates; then the 16th is picked and its request shows beside the month.
 */

const ALL = 34;
const PICK = 74;

// December 2026 from Monday; null marks days of the months around it.
const WEEKS: (number | null)[][] = [
  [null, 1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12, 13],
  [14, 15, 16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25, 26, 27],
  [28, 29, 30, 31, null, null, null],
];
const AROUND = [[30], [], [], [], [1, 2, 3]];
const OWN: Record<number, string> = { 13: C.mint, 16: C.sky, 20: C.amber, 23: C.mint, 28: "#c4ccc9" };
const OTHER: Record<number, string> = { 5: C.mint, 9: C.sky, 12: C.mint, 17: "#c4ccc9", 19: C.mint, 26: C.sky, 30: C.amber };

const CARD = { left: 20, top: 80, width: 410, height: 262 };
const colX = (c: number) => CARD.left + 16 + c * 54;
const rowY = (r: number) => CARD.top + 82 + r * 34;

export const TourCalendar: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame);
  const all = ramp(frame, ALL + 2, ALL + 10) * k;
  const picked = ramp(frame, PICK + 2, PICK + 14) * k;
  const item = ramp(frame, PICK + 10, PICK + 22) * k;
  const pillX = interpolate(picked, [0, 1], [colX(3), colX(2)]);
  const pillY = interpolate(picked, [0, 1], [rowY(1), rowY(2)]);
  let other = 0;

  return (
    <Stage>
      {/* The division filter. */}
      <div style={{ position: "absolute", left: 20, top: 18, width: 110, height: 46, borderRadius: 23, background: interpolateColors(all, [0, 1], [C.mint, C.raised]), boxShadow: `inset 0 0 0 2px ${C.line}`, color: interpolateColors(all, [0, 1], [C.onBlock, C.ink]), fontSize: 21, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>
        Risdik
      </div>
      <div style={{ position: "absolute", left: 140, top: 18, width: 176, height: 46, borderRadius: 23, background: interpolateColors(all, [0, 1], [C.raised, C.mint]), boxShadow: `inset 0 0 0 2px ${C.line}`, color: interpolateColors(all, [0, 1], [C.ink, C.onBlock]), fontSize: 21, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>
        Semua divisi
      </div>
      <div style={{ position: "absolute", right: 22, top: 30, fontSize: 20, color: C.muted, ...mono }}>Kuota minggu ini 2/4</div>

      {/* The month. */}
      <div style={cardStyle({ ...CARD, borderRadius: 28 })}>
        <div style={{ position: "absolute", left: 22, top: 16, fontSize: 22, fontWeight: 600 }}>Desember 2026</div>
        <Icon name="chevronLeft" size={26} color={C.ink} style={{ position: "absolute", right: 64, top: 16 }} />
        <Icon name="chevronRight" size={26} color={C.ink} style={{ position: "absolute", right: 22, top: 16 }} />
      </div>
      {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d, c) => (
        <div key={d} style={{ position: "absolute", left: colX(c), top: CARD.top + 54, width: 54, textAlign: "center", fontSize: 18, color: C.muted }}>
          {d}
        </div>
      ))}
      {/* The selected day: today at first, then the 16th; today keeps a ring once it is not selected. */}
      <div style={{ position: "absolute", left: colX(3) + 5, top: rowY(1) - 2, width: 44, height: 34, borderRadius: 17, boxShadow: `inset 0 0 0 2px ${C.mint}`, opacity: picked }} />
      <div style={{ position: "absolute", left: pillX + 5, top: pillY - 2, width: 44, height: 34, borderRadius: 17, background: C.mint }} />
      {WEEKS.map((week, r) =>
        week.map((day, c) => {
          const around = day === null ? (r === 0 ? AROUND[0]![c] : AROUND[4]![c - 4]) : null;
          const sel = day === 10 ? 1 - picked : day === 16 ? picked : 0;
          const dot = day !== null ? (OWN[day] ?? null) : null;
          const otherDot = day !== null ? (OTHER[day] ?? null) : null;
          const delay = otherDot ? other++ * 3 : 0;
          const show = otherDot ? Math.min(pop(frame, ALL + 4 + delay, 200), 1.15) * k : 1;
          return (
            <div key={`${r}-${c}`} style={{ position: "absolute", left: colX(c), top: rowY(r), width: 54, height: 34 }}>
              <div style={{ textAlign: "center", fontSize: 20, lineHeight: "24px", fontWeight: 600, color: around ? C.muted : interpolateColors(sel, [0, 1], [C.ink, C.onBlock]), opacity: around ? 0.5 : 1 }}>{day ?? around}</div>
              {(dot || otherDot) && (
                <div
                  style={{
                    position: "absolute",
                    left: 24,
                    top: 25,
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    background: interpolateColors(sel, [0, 1], [dot ?? otherDot!, C.onBlock]),
                    transform: `scale(${dot ? 1 : show})`,
                  }}
                />
              )}
            </div>
          );
        }),
      )}

      {/* The selected day as a poster, and what goes live on it. */}
      <div style={{ position: "absolute", left: 446, top: 80, width: 254, height: 140, borderRadius: 28, background: C.mint, color: C.onBlock, overflow: "hidden" }}>
        {[
          { day: "10", week: "Kam", on: 1 - picked },
          { day: "16", week: "Rab", on: picked },
        ].map((p) => (
          <div key={p.day} style={{ position: "absolute", inset: 0, opacity: p.on, transform: `translateY(${(p.day === "16" ? 1 - picked : -picked) * 24}px)` }}>
            <div style={{ position: "absolute", left: 22, top: 18, fontSize: 104, lineHeight: "104px", ...display }}>{p.day}</div>
            <div style={{ position: "absolute", left: 148, top: 30, fontSize: 34, lineHeight: "36px", ...display }}>Des</div>
            <div style={{ position: "absolute", left: 148, top: 72, fontSize: 22, ...mono }}>{p.week}</div>
          </div>
        ))}
      </div>
      <div style={cardStyle({ left: 446, top: 232, width: 254, height: 110, borderRadius: 24 })}>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, color: C.muted, opacity: 1 - item }}>Belum ada jadwal tayang</div>
        <div style={{ position: "absolute", inset: 0, opacity: item, transform: `translateY(${(1 - item) * 14}px)` }}>
          <div style={{ position: "absolute", left: 18, top: 16, padding: "0 12px", height: 32, borderRadius: 10, background: C.skySoft, color: C.sky, fontSize: 20, lineHeight: "32px", ...mono }}>Review</div>
          <div style={{ position: "absolute", left: 18, top: 60, fontSize: 22, fontWeight: 600, whiteSpace: "nowrap" }}>Story Lomba Esai</div>
        </div>
      </div>

      <Cursor
        frame={frame}
        visible={ramp(frame, 8, 16) * k}
        taps={[ALL, PICK]}
        path={[
          [0, 700, 390],
          [10, 700, 390],
          [28, 230, 44],
          [44, 230, 44],
          [66, 172, 246],
          [86, 172, 246],
          [116, 704, 390],
        ]}
      />
    </Stage>
  );
};
