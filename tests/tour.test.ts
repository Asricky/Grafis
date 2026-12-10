import { afterEach, describe, expect, it, vi } from "vitest";
import { closeTour, goToStep, markTourSeen, placeCard, scrollDelta, startTour, tourKey, tourSeen, tourState, tourSteps } from "../src/lib/tour";

const phone = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const card = { width: 366, height: 420 };

describe("placeCard", () => {
  it("centres the card when the step has no control", () => {
    expect(placeCard(null, card, phone)).toEqual({ side: "center", x: 12, y: 212 });
  });

  it("puts the card under a control at the top, like the bell", () => {
    const bell = { x: 326, y: 20, width: 60, height: 60 };
    const p = placeCard(bell, card, phone);
    expect(p.side).toBe("bottom");
    expect(p.y).toBe(20 + 60 + 14);
    // Centred on the bell would run off the right edge, so it stops at the margin.
    expect(p.x).toBe(390 - 12 - 366);
  });

  it("puts the card over a control at the bottom, like the + in the tab bar", () => {
    const plus = { x: 163, y: 760, width: 64, height: 64 };
    const p = placeCard(plus, card, phone);
    expect(p.side).toBe("top");
    expect(p.y).toBe(760 - 14 - 420);
    expect(p.y + card.height).toBeLessThanOrEqual(plus.y);
  });

  it("goes beside the desktop rail when asked to try the right first", () => {
    const avatar = { x: 26, y: 820, width: 60, height: 60 };
    const p = placeCard(avatar, card, desktop, { order: ["right", "bottom", "top", "left"] });
    expect(p.side).toBe("right");
    expect(p.x).toBe(26 + 60 + 14);
    // Held inside the viewport rather than centred on an avatar near the bottom.
    expect(p.y + card.height).toBeLessThanOrEqual(900 - 12);
  });

  it("stays on screen when a tall block leaves no room on any side", () => {
    // 150px free above it and 94px below: the card goes on the roomier side, overlapping the block.
    const block = { x: 12, y: 150, width: 366, height: 600 };
    const p = placeCard(block, card, phone);
    expect(p.side).toBe("top");
    expect(p.x).toBeGreaterThanOrEqual(12);
    expect(p.y).toBeGreaterThanOrEqual(12);
    expect(p.y + card.height).toBeLessThanOrEqual(844 - 12);
  });

  it("keeps the card on screen while the control is scrolled out of view", () => {
    for (const y of [-400, -60, 900, 1400]) {
      const p = placeCard({ x: 12, y, width: 366, height: 188 }, card, phone);
      expect(p.y).toBeGreaterThanOrEqual(12);
      expect(p.y + card.height).toBeLessThanOrEqual(844 - 12);
    }
  });

  it("keeps to the margin on a screen narrower than the card", () => {
    const p = placeCard(null, { width: 400, height: 300 }, { width: 320, height: 640 });
    expect(p.x).toBe(12);
  });
});

describe("scrollDelta", () => {
  it("stays put when the card fits beside the control", () => {
    expect(scrollDelta({ x: 163, y: 760, width: 64, height: 64 }, card, phone)).toBe(0);
  });

  it("scrolls a mid-page block up so the card fits under it instead of covering it", () => {
    // The Home status block on a phone: 188px tall at y 300, no side has room for the card.
    const block = { x: 12, y: 300, width: 366, height: 188 };
    const delta = scrollDelta(block, card, phone);
    expect(delta).toBe(300 - (844 - (188 + 14 + 420)) / 2);
    const moved = { ...block, y: block.y - delta };
    const p = placeCard(moved, card, phone);
    expect(p.side).toBe("bottom");
    expect(p.y).toBeGreaterThanOrEqual(moved.y + moved.height);
  });

  it("keeps the block clear of a sticky top bar", () => {
    // Centred with the card, the block would sit at 80, under a 72px top bar.
    const block = { x: 12, y: 300, width: 366, height: 250 };
    const bars = { top: 72, bottom: 88 };
    const moved = { ...block, y: block.y - scrollDelta(block, card, phone, { bars }) };
    expect(moved.y).toBe(72 + 12);
    expect(placeCard(moved, card, phone).side).toBe("bottom");
  });

  it("puts the card above when only that keeps the block clear of the bars", () => {
    const block = { x: 12, y: 300, width: 366, height: 300 };
    const moved = { ...block, y: block.y - scrollDelta(block, card, phone, { bars: { top: 110, bottom: 0 } }) };
    expect(moved.y).toBeGreaterThanOrEqual(110 + 12);
    expect(moved.y + moved.height).toBeLessThanOrEqual(844 - 12);
    expect(placeCard(moved, card, phone).side).toBe("top");
  });

  it("brings a control below the fold into view", () => {
    expect(scrollDelta({ x: 12, y: 1200, width: 366, height: 120 }, card, phone)).toBeGreaterThan(0);
  });
});

describe("seen on this device", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is kept per person under a versioned key", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    });
    expect(tourKey("u-1")).toBe("dcm-tour:pj:v1:u-1");
    expect(tourSeen("u-1")).toBe(false);
    markTourSeen("u-1", "closed");
    expect(tourSeen("u-1")).toBe(true);
    expect(data.get("dcm-tour:pj:v1:u-1")).toBe("closed");
    expect(tourSeen("u-2")).toBe(false);
  });

  it("counts as seen when storage is off, so the tour does not open on every visit", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(tourSeen("u-1")).toBe(true);
    expect(() => markTourSeen("u-1", "finished")).not.toThrow();
  });
});

describe("tour store", () => {
  it("opens at the first step, moves, and closes", () => {
    startTour();
    expect(tourState()).toEqual({ open: true, step: 0 });
    goToStep(3);
    expect(tourState()).toEqual({ open: true, step: 3 });
    closeTour();
    expect(tourState().open).toBe(false);
    startTour();
    expect(tourState().step).toBe(0);
    closeTour();
  });
});

describe("tourSteps", () => {
  const policy = { leadWorkdays: 7, weeklyCap: 4, weeklyMode: "warn" as const };
  const steps = tourSteps(policy);

  it("walks the PJ flow in six steps", () => {
    expect(steps.map((s) => s.id)).toEqual(["welcome", "new", "status", "calendar", "bell", "profile"]);
    expect(steps[0]!.target).toBeNull();
    expect(steps.slice(1).every((s) => s.target === s.id)).toBe(true);
  });

  it("quotes the lead time and weekly quota from the settings", () => {
    expect(tourSteps({ ...policy, leadWorkdays: 5 })[1]!.body).toContain("5 hari kerja");
    expect(steps[3]!.body).toContain("4 konten per minggu");
    expect(tourSteps({ ...policy, weeklyMode: "off" })[3]!.body).not.toContain("per minggu");
  });

  it("has a clip, a clip description and copy without dashes for every step", () => {
    for (const s of steps) {
      expect(s.clip).toMatch(/^tour-[a-z]+$/);
      expect(s.clipLabel.length).toBeGreaterThan(20);
      expect(`${s.title} ${s.body} ${s.clipLabel}`).not.toMatch(/[—–]/);
    }
  });
});
