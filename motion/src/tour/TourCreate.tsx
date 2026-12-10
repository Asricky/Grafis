import { interpolate, interpolateColors, useCurrentFrame } from "remotion";
import { C, Cursor, Icon, Stage, Tick, Typed, cardStyle, display, keep, mono, pop, ramp } from "./kit";

/**
 * Step 2, Buat request: the app's four-step form. Jenis (Feed carousel is picked), Detail (a title
 * is typed and a date chosen), Brief (two lines typed), Kirim (the request is sent and a toast
 * says so). Each Lanjut slides the form on; at the reset it slides on once more to an empty form,
 * which is frame 0.
 */

export const CREATE_FRAMES = 210;

const STEPS = ["Jenis", "Detail", "Brief", "Kirim"];
// The Lanjut taps that move the form on, then the send.
const NEXT = [40, 100, 148];
const SEND = 170;

const BODY_TOP = 142;
const BUTTON = { left: 486, top: 296, width: 210, height: 52 };
const FORMATS = [
  { label: "Feed carousel", icon: "grid" },
  { label: "Single feed", icon: "image" },
  { label: "Story", icon: "phone" },
] as const;

const linear = (frame: number, from: number, to: number) => interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

function Label({ children, left, top }: { children: string; left: number; top: number }) {
  return <div style={{ position: "absolute", left, top, fontSize: 21, fontWeight: 600, color: C.ink }}>{children}</div>;
}

function Field({ left, top, width, height, focus, children }: { left: number; top: number; width: number; height: number; focus: number; children?: React.ReactNode }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        height,
        borderRadius: 18,
        background: C.page,
        boxShadow: `inset 0 0 0 ${2 + focus}px ${interpolateColors(focus, [0, 1], [C.lineStrong, C.mint])}`,
        padding: "0 18px",
        display: "flex",
        alignItems: "center",
        fontSize: 22,
        color: C.ink,
      }}
    >
      {children}
    </div>
  );
}

/** Jenis: three format tiles; `sel` picks Feed carousel. */
function Formats({ sel }: { sel: number }) {
  return (
    <>
      <div style={{ position: "absolute", left: 24, top: 0, fontSize: 26, color: C.ink, ...display }}>Format</div>
      {FORMATS.map((f, i) => {
        const on = i === 0 ? sel : 0;
        return (
          <div
            key={f.label}
            style={cardStyle({
              left: 24 + i * 230,
              top: 38,
              width: 212,
              height: 108,
              borderRadius: 24,
              boxShadow: `inset 0 0 0 ${2 + on}px ${interpolateColors(on, [0, 1], [C.line, C.mint])}`,
            })}
          >
            <div style={{ position: "absolute", left: 16, top: 14, width: 46, height: 46, borderRadius: 23, background: C.mint, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name={f.icon} size={24} color={C.onBlock} />
            </div>
            <div style={{ position: "absolute", left: 16, top: 70, fontSize: 22, fontWeight: 600, whiteSpace: "nowrap" }}>{f.label}</div>
            <div style={{ position: "absolute", right: 12, top: 12, width: 30, height: 30, borderRadius: 15, background: C.mint, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${on})` }}>
              <Tick size={22} color={C.onBlock} progress={on} />
            </div>
          </div>
        );
      })}
    </>
  );
}

export const TourCreate: React.FC = () => {
  const frame = useCurrentFrame();
  const k = keep(frame, CREATE_FRAMES);
  const reset = 1 - k;
  // Which step the form is on: 0 to 3, then on to 4 (an empty form again) while the loop resets.
  const step = NEXT.reduce((s, t) => s + ramp(frame, t + 2, t + 14), 0) + reset;
  const shown = Math.round(step) % 4;
  const sel = Math.min(pop(frame, 22, 180), 1);
  const send = step > 2.5 && step < 3.5;
  const press = (t: number) => ramp(frame, t, t + 3) * (1 - ramp(frame, t + 3, t + 9));
  const buttonPress = Math.max(...NEXT.map(press), press(SEND));
  const toast = pop(frame, SEND + 3, 170) * k;
  const back = Math.min(step, 1) - Math.min(Math.max(step - 3, 0), 1);
  // The bar's later steps empty out as the form slides on to the empty one.
  const unfill = Math.min(Math.max((step - 3.2) * 2, 0), 1);

  return (
    <Stage>
      {/* Header: back, the form's title and where it is. */}
      <div style={{ position: "absolute", left: 24, top: 18, width: 52, height: 52, borderRadius: 26, background: C.white, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="chevronLeft" size={28} color={C.chipInk} width={2.4} />
      </div>
      <div style={{ position: "absolute", left: 92, top: 14, fontSize: 34, lineHeight: "36px", ...display }}>Buat request</div>
      <div style={{ position: "absolute", left: 92, top: 50, fontSize: 20, color: C.muted, whiteSpace: "nowrap" }}>
        Langkah {shown + 1} dari 4: {STEPS[shown]}
      </div>

      {/* The step bar. */}
      {STEPS.map((label, i) => {
        const fill = i === 0 ? 1 : Math.min(Math.max(step - i + 1, 0), 1) * (1 - unfill);
        return (
          <div key={label}>
            <div style={{ position: "absolute", left: 24 + i * 172, top: 90, width: 156, height: 8, borderRadius: 4, background: C.track }} />
            <div style={{ position: "absolute", left: 24 + i * 172, top: 90, width: 156, height: 8, borderRadius: 4, background: C.mint, transformOrigin: "left", transform: `scaleX(${fill})` }} />
            <div style={{ position: "absolute", left: 24 + i * 172, top: 106, fontSize: 20, fontWeight: 600, whiteSpace: "nowrap", color: interpolateColors(fill, [0, 1], [C.muted, C.ink]) }}>
              <span style={{ ...mono, marginRight: 8 }}>{i + 1}</span>
              {label}
            </div>
          </div>
        );
      })}

      {/* The form's steps side by side; the row slides one width per step. */}
      <div style={{ position: "absolute", left: 0, top: BODY_TOP, width: 720, height: 148, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 720 * 5, height: 148, transform: `translateX(${-step * 720}px)` }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 720, height: 148 }}>
            <Formats sel={sel} />
          </div>

          <div style={{ position: "absolute", left: 720, top: 0, width: 720, height: 148 }}>
            <Label left={24} top={4}>
              Judul konten
            </Label>
            <Field left={24} top={36} width={412} height={58} focus={ramp(frame, 54, 58) * (1 - ramp(frame, 82, 86))}>
              <Typed progress={linear(frame, 58, 80)}>Webinar literasi keuangan</Typed>
            </Field>
            <Label left={456} top={4}>
              Tanggal tayang
            </Label>
            <Field left={456} top={36} width={240} height={58} focus={ramp(frame, 84, 88) * (1 - ramp(frame, 100, 104))}>
              <div style={{ position: "relative", flex: 1, height: 30 }}>
                <span style={{ position: "absolute", left: 0, top: 0, color: C.muted, opacity: 1 - ramp(frame, 86, 92) }}>hh/bb/tttt</span>
                <span style={{ position: "absolute", left: 0, top: 0, opacity: ramp(frame, 86, 92) }}>23/12/2026</span>
              </div>
              <Icon name="calendar" size={24} color={C.muted} />
            </Field>
            <div style={{ position: "absolute", left: 456, top: 106, fontSize: 20, color: C.muted, whiteSpace: "nowrap" }}>Paling cepat 21 Des</div>
          </div>

          <div style={{ position: "absolute", left: 720 * 2, top: 0, width: 720, height: 148 }}>
            <Label left={24} top={4}>
              Brief
            </Label>
            <Field left={24} top={36} width={672} height={104} focus={ramp(frame, 114, 118) * (1 - ramp(frame, 146, 150))}>
              <div style={{ position: "relative", height: 70, flex: 1 }}>
                <Typed progress={linear(frame, 116, 130)} style={{ position: "absolute", top: 2 }}>
                  Poster ajakan daftar webinar,
                </Typed>
                <Typed progress={linear(frame, 130, 142)} style={{ position: "absolute", top: 36 }}>
                  sertakan link pendaftaran.
                </Typed>
              </div>
            </Field>
          </div>

          <div style={{ position: "absolute", left: 720 * 3, top: 0, width: 720, height: 148 }}>
            <Label left={24} top={4}>
              Cek lagi, lalu kirim
            </Label>
            <div style={cardStyle({ left: 24, top: 38, width: 672, height: 104, borderRadius: 24 })}>
              <div style={{ position: "absolute", left: 20, top: 24, width: 56, height: 56, borderRadius: 28, background: C.mint, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name="grid" size={28} color={C.onBlock} />
              </div>
              <div style={{ position: "absolute", left: 96, top: 20, fontSize: 24, fontWeight: 600 }}>Webinar literasi keuangan</div>
              <div style={{ position: "absolute", left: 96, top: 56, fontSize: 20, color: C.muted }}>Feed carousel, tayang 23 Des 2026</div>
            </div>
          </div>

          <div style={{ position: "absolute", left: 720 * 4, top: 0, width: 720, height: 148 }}>
            <Formats sel={0} />
          </div>
        </div>
      </div>

      {/* The bar under the form: Batal or Kembali, and the main button. */}
      <div style={{ position: "absolute", left: 30, top: 309, fontSize: 21, fontWeight: 600, color: C.muted, opacity: 1 - back }}>Batal</div>
      <div style={{ position: "absolute", left: 30, top: 309, fontSize: 21, fontWeight: 600, color: C.ink, opacity: back, display: "flex", alignItems: "center", gap: 8 }}>
        <Icon name="arrowLeft" size={22} color={C.ink} />
        Kembali
      </div>
      <div
        style={{
          position: "absolute",
          ...BUTTON,
          borderRadius: BUTTON.height / 2,
          background: C.mint,
          color: C.onBlock,
          fontSize: 21,
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          transform: `scale(${1 - buttonPress * 0.06})`,
        }}
      >
        {send ? "Kirim request" : "Lanjut"}
        {!send && <Icon name="arrowRight" size={22} color={C.onBlock} />}
      </div>

      {/* The toast once it is sent. */}
      <div
        style={{
          position: "absolute",
          left: 210,
          top: -72 + toast * 86,
          width: 300,
          height: 58,
          borderRadius: 29,
          background: C.mint,
          color: C.onBlock,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          fontSize: 22,
          fontWeight: 600,
          boxShadow: "0 14px 30px rgba(0,0,0,0.35)",
        }}
      >
        <div style={{ width: 34, height: 34, borderRadius: 17, background: C.onBlock, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Tick size={24} color={C.mint} progress={ramp(frame, SEND + 8, SEND + 16) * k} />
        </div>
        Request terkirim
      </div>

      <Cursor
        frame={frame}
        visible={ramp(frame, 2, 10) * k}
        taps={[22, NEXT[0]!, 54, 84, NEXT[1]!, NEXT[2]!, SEND]}
        path={[
          [0, 690, 390],
          [14, 130, 232],
          [24, 130, 232],
          [34, 591, 324],
          [44, 591, 324],
          [52, 230, 206],
          [78, 250, 206],
          [82, 574, 206],
          [92, 574, 206],
          [98, 591, 324],
          [108, 591, 324],
          [114, 330, 230],
          [140, 360, 238],
          [146, 591, 324],
          [172, 591, 324],
          [192, 700, 390],
        ]}
      />
    </Stage>
  );
};
