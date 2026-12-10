import { interpolateColors, useCurrentFrame } from "remotion";
import { C, Cursor, Icon, Stage, display, keep, mono, ramp } from "./kit";

/**
 * Step 6, Akun: the photo and name on the colour field, then the Tampilan card (Terang turns the
 * whole page light, Gelap brings it back) and the Tur aplikasi card, whose Putar tur lagi is
 * pressed and its arrow turns once.
 */

const LIGHT = 26;
const DARK = 60;
const REPLAY = 100;

// Night and day values of the tokens the page uses.
const NIGHT = { page: C.page, raised: C.raised, surface: C.surface, ink: C.ink, muted: C.muted, line: C.line, strong: C.lineStrong, soft: C.soft, avatar: C.mintSoft, avatarInk: C.mint };
const DAY = { page: "#eef2f1", raised: "#ffffff", surface: "#ffffff", ink: "#111518", muted: "#545e64", line: "rgba(17,21,24,0.08)", strong: "#c9d1cf", soft: "#e9eeec", avatar: "rgba(43,181,122,0.16)", avatarInk: "#1d7a52" };

export const TourAccount: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame);
  const day = ramp(frame, LIGHT + 2, LIGHT + 12) * (1 - ramp(frame, DARK + 2, DARK + 12));
  const t = Object.fromEntries(Object.keys(NIGHT).map((key) => [key, interpolateColors(day, [0, 1], [NIGHT[key as keyof typeof NIGHT], DAY[key as keyof typeof DAY]])])) as Record<keyof typeof NIGHT, string>;
  const press = (at: number) => ramp(frame, at, at + 3) * (1 - ramp(frame, at + 3, at + 9));
  const spin = ramp(frame, REPLAY + 2, REPLAY + 20) * k;
  const card = (top: number, height: number) =>
    ({ position: "absolute", left: 296, top, width: 404, height, borderRadius: 30, background: t.raised, boxShadow: `inset 0 0 0 2px ${t.line}, 0 14px 32px rgba(0,0,0,${0.3 - day * 0.22})` }) as const;

  return (
    <Stage day={day} style={{ background: t.page, color: t.ink }}>
      {/* The photo and name, centred on the colour field. */}
      <div style={{ position: "absolute", left: 82, top: 30, width: 116, height: 116, borderRadius: 58, background: t.avatar, color: t.avatarInk, boxShadow: `0 0 0 3px ${t.strong}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 700 }}>PC</div>
      <div style={{ position: "absolute", left: 0, top: 164, width: 280, textAlign: "center", fontSize: 42, lineHeight: "44px", ...display }}>PJ Contoh</div>
      <div style={{ position: "absolute", left: 0, top: 222, width: 280, display: "flex", justifyContent: "center", gap: 10 }}>
        {["PJ", "Risdik"].map((chip) => (
          <div key={chip} style={{ padding: "0 14px", height: 36, borderRadius: 18, background: t.raised, boxShadow: `inset 0 0 0 2px ${t.line}`, color: t.ink, fontSize: 20, lineHeight: "36px", ...mono }}>
            {chip}
          </div>
        ))}
      </div>

      {/* Tampilan. */}
      <div style={card(18, 156)}>
        <div style={{ position: "absolute", left: 22, top: 16, fontSize: 28, lineHeight: "30px", ...display }}>Tampilan</div>
        <div style={{ position: "absolute", left: 22, top: 50, fontSize: 20, color: t.muted }}>Berlaku di perangkat ini saja.</div>
        <div style={{ position: "absolute", left: 22, top: 90, width: 360, height: 50, borderRadius: 25, background: t.soft }}>
          <div style={{ position: "absolute", left: 4 + day * 176, top: 4, width: 176, height: 42, borderRadius: 21, background: C.white, boxShadow: "0 3px 10px rgba(0,0,0,0.18)" }} />
          {[
            { label: "Gelap", icon: "moon" as const, on: 1 - day },
            { label: "Terang", icon: "sun" as const, on: day },
          ].map((o, i) => {
            const ink = interpolateColors(o.on, [0, 1], [t.muted, C.chipInk]);
            return (
              <div key={o.label} style={{ position: "absolute", left: 4 + i * 176, top: 4, width: 176, height: 42, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 20, fontWeight: 600, color: ink }}>
                <Icon name={o.icon} size={20} color={ink} />
                {o.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tur aplikasi. */}
      <div style={card(188, 156)}>
        <div style={{ position: "absolute", left: 22, top: 20, width: 44, height: 44, borderRadius: 14, background: C.mint, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="sparkles" size={22} color={C.onBlock} />
        </div>
        <div style={{ position: "absolute", left: 80, top: 18, fontSize: 28, lineHeight: "30px", ...display }}>Tur aplikasi</div>
        <div style={{ position: "absolute", left: 80, top: 50, fontSize: 20, color: t.muted }}>Enam langkah singkat.</div>
        <div
          style={{
            position: "absolute",
            left: 22,
            top: 92,
            width: 196,
            height: 48,
            borderRadius: 24,
            background: t.surface,
            boxShadow: `inset 0 0 0 2px ${t.strong}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            fontSize: 20,
            fontWeight: 600,
            transform: `scale(${1 - press(REPLAY) * 0.06})`,
          }}
        >
          <Icon name="rotate" size={20} color={t.ink} style={{ transform: `rotate(${-spin * 360}deg)` }} />
          Putar tur lagi
        </div>
      </div>

      <Cursor
        frame={frame}
        visible={ramp(frame, 4, 12) * k}
        taps={[LIGHT, DARK, REPLAY]}
        path={[
          [0, 700, 390],
          [18, 592, 134],
          [34, 592, 134],
          [52, 414, 134],
          [70, 414, 134],
          [92, 410, 304],
          [108, 410, 304],
          [128, 704, 390],
        ]}
      />
    </Stage>
  );
};
