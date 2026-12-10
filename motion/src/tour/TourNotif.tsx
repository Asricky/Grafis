import { useCurrentFrame } from "remotion";
import { C, Icon, Stage, cardStyle, keep, mono, pop, ramp } from "./kit";

/**
 * Step 5, notifications: the bell is the white chip in the app's header. Each time Tim DCM does
 * something to a request, the bell swings, its badge counts up and a row slides in at the top of
 * the Notifikasi sheet: who did what, to which request, and when.
 */

const ROWS = [
  { at: 30, action: "menandai konten sudah tayang", title: "Feed Hari Guru", when: "1 hari lalu" },
  { at: 50, action: "mengembalikan brief", title: "Story Lomba Esai", when: "2 jam lalu" },
  { at: 70, action: "mengirim hasil desain", title: "Poster Webinar Literasi", when: "Baru saja" },
];
const ROW_H = 80;

export const TourNotif: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame);
  // A damped swing each time a notification arrives.
  const swing = (at: number) => {
    const t = frame - at;
    if (t < 0 || t > 26) return 0;
    return Math.sin(t * 0.9) * 22 * Math.exp(-t / 8);
  };
  const rotate = ROWS.reduce((acc, r) => acc + swing(r.at - 4), 0);
  const count = ROWS.filter((r) => frame >= r.at).length;
  const badge = pop(frame, ROWS[0]!.at, 200) * k;

  return (
    <Stage>
      {/* The bell, a white chip as in the header. */}
      <div style={{ position: "absolute", left: 62, top: 118, width: 120, height: 120, borderRadius: 60, background: C.white, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 16px 36px rgba(0,0,0,0.3)" }}>
        <div style={{ rotate: `${rotate}deg`, transformOrigin: "50% 8%", display: "flex" }}>
          <Icon name="bell" size={56} color={C.chipInk} width={2.2} />
        </div>
        <div
          style={{
            position: "absolute",
            right: -4,
            top: -4,
            minWidth: 44,
            height: 44,
            borderRadius: 22,
            background: C.alert,
            color: C.white,
            boxShadow: `0 0 0 4px ${C.page}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            ...mono,
            fontSize: 23,
            transform: `scale(${badge})`,
          }}
        >
          {Math.max(count, 1)}
        </div>
      </div>

      {/* The sheet: newest on top, the older rows slide down a slot when a new one arrives. */}
      <div style={cardStyle({ left: 228, top: 14, width: 472, height: 380 })}>
        <div style={{ position: "absolute", left: 212, top: 10, width: 48, height: 5, borderRadius: 3, background: C.lineStrong }} />
        <div style={{ position: "absolute", left: 24, top: 26, fontSize: 25, fontWeight: 700 }}>Notifikasi</div>
        <div style={{ position: "absolute", left: 24, top: 60, fontSize: 20, color: C.muted, whiteSpace: "nowrap" }}>Kabar terbaru dari request kamu.</div>
        {ROWS.map((r, i) => {
          const enter = ramp(frame, r.at, r.at + 12) * k;
          const shift = ROWS.slice(i + 1).reduce((acc, o) => acc + ramp(frame, o.at, o.at + 12), 0) * ROW_H;
          return (
            <div key={r.title} style={{ position: "absolute", left: 0, right: 0, top: 100, height: ROW_H, opacity: enter, transform: `translate(${(1 - enter) * 50}px, ${shift}px)` }}>
              <div style={{ position: "absolute", left: 24, top: 8, width: 50, height: 50, borderRadius: 25, background: C.mintSoft, color: C.orbitDeep, fontSize: 18, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>TD</div>
              <div style={{ position: "absolute", left: 90, top: 2, right: 16, fontSize: 19, lineHeight: "26px", whiteSpace: "nowrap", color: C.inkSoft }}>
                <span style={{ fontWeight: 700, color: C.ink }}>Tim DCM</span> {r.action}
              </div>
              <div style={{ position: "absolute", left: 90, top: 28, fontSize: 20, lineHeight: "26px", fontWeight: 600, whiteSpace: "nowrap", color: C.orbitDeep }}>{r.title}</div>
              <div style={{ position: "absolute", left: 90, top: 54, fontSize: 18, lineHeight: "22px", color: C.muted }}>{r.when}</div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};
