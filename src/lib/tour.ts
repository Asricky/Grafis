import { useSyncExternalStore } from "react";
import type { Policy } from "../../shared/policy";

/**
 * The onboarding tour for PJ accounts: six coach marks on Home, each pointing at one control
 * with a short Remotion clip (motion/src/tour). This file holds what can be tested without a
 * browser: the steps, where the card goes, whether this person has seen the tour, and the
 * small store that opens and closes it. src/components/Tour.tsx draws it.
 */

// ---------------------------------------------------------------------------
// Steps

export interface TourStep {
  id: string;
  /** The `data-tour` value of the control the step points at; null puts the card in the middle. */
  target: string | null;
  /** File name in public/motion, without the extension. */
  clip: string;
  /** What the clip shows, for screen readers. */
  clipLabel: string;
  title: string;
  body: string;
}

/** The scheduling rules the copy quotes, from the admin's settings. */
export type TourPolicy = Pick<Policy, "leadWorkdays" | "weeklyCap" | "weeklyMode">;

export function tourSteps({ leadWorkdays, weeklyCap, weeklyMode }: TourPolicy): TourStep[] {
  const quota = weeklyMode === "off" ? "" : ` Divisimu bisa mengajukan sampai ${weeklyCap} konten per minggu.`;
  return [
    {
      id: "welcome",
      target: null,
      clip: "tour-welcome",
      clipLabel: "Animasi: kartu request berjalan dari Brief, Dicek DCM, Didesain, Kamu cek, sampai Tayang.",
      title: "Selamat datang di DCM Workspace",
      body: "Di sini kamu minta desain ke tim DCM dan memantau prosesnya sampai tayang. Ikuti enam langkah singkat ini, atau tutup kapan saja.",
    },
    {
      id: "new",
      target: "new",
      clip: "tour-create",
      clipLabel: "Animasi: form Buat request. Memilih Feed carousel, mengisi judul dan tanggal tayang, menulis brief, lalu menekan Kirim request.",
      title: "Buat request di sini",
      body: `Ketuk + untuk memilih format, tanggal tayang, dan menulis brief. Kirim paling lambat ${leadWorkdays} hari kerja sebelum tanggal tayang.`,
    },
    {
      id: "status",
      target: "status",
      clip: "tour-status",
      clipLabel: "Animasi: kartu status di Beranda dan desain yang menunggu kamu. Setujui ditekan, Perlu tindakan turun dari dua ke satu, Berjalan naik ke empat.",
      title: "Pantau request kamu",
      body: "Angka di Beranda menunjukkan request yang perlu tindakanmu, yang sedang berjalan, dan yang sudah selesai. Kalau desain siap, kamu yang menyetujui atau minta revisi.",
    },
    {
      id: "calendar",
      target: "calendar",
      clip: "tour-calendar",
      clipLabel: "Animasi: halaman Kalender. Semua divisi menambah jadwal divisi lain, lalu tanggal 16 dipilih dan request yang tayang hari itu muncul.",
      title: "Cek jadwal tayang",
      body: `Kalender menunjukkan tanggal tayang divisimu dan divisi lain, jadi kamu bisa memilih tanggal yang masih longgar.${quota}`,
    },
    {
      id: "bell",
      target: "bell",
      clip: "tour-notif",
      clipLabel: "Animasi: lonceng berbunyi dan tiga kabar dari Tim DCM masuk ke daftar Notifikasi.",
      title: "Kabar terbaru ada di lonceng",
      body: "Lonceng memberi tahu kalau desain siap kamu cek, brief perlu dilengkapi, atau request kamu sudah tayang.",
    },
    {
      id: "profile",
      target: "profile",
      clip: "tour-account",
      clipLabel: "Animasi: halaman Akun, tema berganti terang lalu gelap, dan tombol Putar tur lagi ditekan.",
      title: "Atur akun kamu",
      body: "Di Akun kamu bisa ganti tema, pasang aplikasi di HP, dan memutar tur ini lagi.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Placement

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Side = "bottom" | "top" | "right" | "left" | "center";

export interface Placement {
  side: Side;
  /** Top-left corner of the card, in viewport pixels. */
  x: number;
  y: number;
}

export interface PlaceOptions {
  /** Space between the highlighted control and the card. */
  gap?: number;
  /** Space the card keeps from the viewport's edges. */
  margin?: number;
  /** Sides to try, in order. */
  order?: Exclude<Side, "center">[];
  /**
   * Heights of the bars stuck to the top and bottom of the screen (the top bar, the bottom nav).
   * The card may sit over them, but they would show through the spotlight, so the scroll keeps
   * the control clear of them.
   */
  bars?: { top: number; bottom: number };
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/**
 * Where the card goes. It tries the sides in `order` (below, above, right, left unless told
 * otherwise) and takes the first where it fits whole; along that side it centres on the control
 * and stays inside the viewport. With no control it sits in the middle. When no side has room,
 * which happens with a tall block on a short phone, it goes below or above, wherever there is
 * more room, and may cover part of the control.
 */
export function placeCard(target: Box | null, card: { width: number; height: number }, view: { width: number; height: number }, options: PlaceOptions = {}): Placement {
  const gap = options.gap ?? 14;
  const margin = options.margin ?? 12;
  const order = options.order ?? ["bottom", "top", "right", "left"];
  const maxX = view.width - margin - card.width;
  const maxY = view.height - margin - card.height;
  if (!target) return { side: "center", x: clamp((view.width - card.width) / 2, margin, maxX), y: clamp((view.height - card.height) / 2, margin, maxY) };

  const midX = clamp(target.x + target.width / 2 - card.width / 2, margin, maxX);
  const midY = clamp(target.y + target.height / 2 - card.height / 2, margin, maxY);
  const below = target.y + target.height + gap;
  const above = target.y - gap - card.height;
  const right = target.x + target.width + gap;
  const left = target.x - gap - card.width;
  const fits: Record<Exclude<Side, "center">, Placement | null> = {
    // Both edges are checked: while the page scrolls, the control can be above or below the screen.
    bottom: below >= margin && below + card.height <= view.height - margin ? { side: "bottom", x: midX, y: below } : null,
    top: above >= margin && above + card.height <= view.height - margin ? { side: "top", x: midX, y: above } : null,
    right: right + card.width <= view.width - margin ? { side: "right", x: right, y: midY } : null,
    left: left >= margin ? { side: "left", x: left, y: midY } : null,
  };
  for (const side of order) {
    const p = fits[side];
    if (p) return p;
  }

  const roomBelow = view.height - (target.y + target.height);
  return roomBelow >= target.y ? { side: "bottom", x: midX, y: clamp(below, margin, maxY) } : { side: "top", x: midX, y: clamp(above, margin, maxY) };
}

/**
 * How far to scroll the page before showing a step, in pixels (0 to stay put). The page moves
 * when the control is cut off or under a bar, or when the card would have to cover it. Then the
 * control and the card are centred together, card below or else above, if they fit on screen at
 * once, with the control clear of the bars or as close to clear as the room allows.
 */
export function scrollDelta(target: Box, card: { width: number; height: number }, view: { width: number; height: number }, options: PlaceOptions = {}): number {
  const gap = options.gap ?? 14;
  const margin = options.margin ?? 12;
  const clearTop = (options.bars?.top ?? 0) + margin;
  const clearBottom = view.height - (options.bars?.bottom ?? 0) - margin;
  const h = target.height;
  const p = placeCard(target, card, view, options);
  const covers = p.x < target.x + target.width && p.x + card.width > target.x && p.y < target.y + h && p.y + card.height > target.y;
  const hidden = target.y < clearTop || target.y + h > clearBottom;
  if (!covers && !hidden) return 0;

  const group = h + gap + card.height;
  const centred = (view.height - group) / 2;
  const spots = [
    { want: centred, min: margin, max: view.height - margin - group },
    { want: centred + card.height + gap, min: margin + card.height + gap, max: view.height - margin - h },
  ];
  let best: { y: number; under: number } | null = null;
  for (const s of spots) {
    if (s.min > s.max) continue;
    const y = Math.min(Math.max(clamp(s.want, clearTop, clearBottom - h), s.min), s.max);
    const under = Math.max(0, clearTop - y) + Math.max(0, y + h - clearBottom);
    if (!best || under < best.under) best = { y, under };
  }
  if (best) return Math.round(target.y - best.y);
  // Too tall to sit beside the card: show the control itself between the bars.
  if (!hidden) return 0;
  return Math.round(target.y - (h <= clearBottom - clearTop ? (clearTop + clearBottom - h) / 2 : clearTop));
}

// ---------------------------------------------------------------------------
// Seen on this device

export type TourOutcome = "finished" | "closed";

export const tourKey = (userId: string) => `dcm-tour:pj:v1:${userId}`;

export function tourSeen(userId: string): boolean {
  try {
    return localStorage.getItem(tourKey(userId)) !== null;
  } catch {
    // Storage turned off: treat it as seen, so the tour does not open on every visit.
    return true;
  }
}

export function markTourSeen(userId: string, outcome: TourOutcome) {
  try {
    localStorage.setItem(tourKey(userId), outcome);
  } catch {
    // Storage turned off: nothing to remember it in.
  }
}

// ---------------------------------------------------------------------------
// Open, step and close

export interface TourState {
  open: boolean;
  step: number;
}

const CLOSED: TourState = { open: false, step: 0 };
let state: TourState = CLOSED;
const listeners = new Set<() => void>();

function set(next: TourState) {
  state = next;
  listeners.forEach((l) => l());
}

export const startTour = () => set({ open: true, step: 0 });
export const closeTour = () => set(CLOSED);
export const goToStep = (step: number) => set({ open: true, step });
export const tourState = () => state;

export function useTour(): TourState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    tourState,
    () => CLOSED,
  );
}
