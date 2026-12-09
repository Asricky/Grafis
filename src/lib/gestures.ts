import { useRef, type PointerEvent } from "react";

/**
 * A horizontal swipe on touch screens. Pair the element with `touch-pan-y` so vertical
 * scrolling stays native: the browser cancels the gesture when it scrolls, and a sideways
 * drag reaches pointerup. Mouse pointers are ignored, so text selection on desktop still works.
 */
export function useSwipe({ onLeft, onRight, threshold = 56 }: { onLeft?: () => void; onRight?: () => void; threshold?: number }) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.pointerType === "mouse") return;
      start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const s = start.current;
      start.current = null;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) onLeft?.();
      else onRight?.();
    },
    onPointerCancel() {
      start.current = null;
    },
  };
}
