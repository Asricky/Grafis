import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { cx, IconButton } from "./ui";

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const isPhone = () => window.matchMedia?.("(max-width: 639px)").matches ?? false;

/**
 * Bottom sheet on phones, centred dialog from `sm` up. Built on <dialog> so focus trapping,
 * Escape and the inert background come from the browser. On phones the handle and header
 * drag the sheet down to close it; every close plays a short exit before the dialog closes.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [shown, setShown] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const openRef = useRef(open);
  const skipExit = useRef(false);
  const drag = useRef<{ id: number; y: number; t: number; dy: number } | null>(null);
  openRef.current = open;

  const finish = () => {
    skipExit.current = false;
    setLeaving(false);
    setShown(false);
    const d = ref.current;
    if (d?.open) d.close();
    document.documentElement.style.overflow = "";
  };

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      setLeaving(false);
      setShown(true);
      if (!d.open) {
        d.showModal();
        document.documentElement.style.overflow = "hidden";
      }
      return;
    }
    if (!d.open) return;
    if (skipExit.current || prefersReducedMotion()) {
      finish();
      return;
    }
    setLeaving(true);
    // animationend normally finishes the close; this covers a tab that stopped painting.
    const t = window.setTimeout(finish, 360);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(
    () => () => {
      document.documentElement.style.overflow = "";
    },
    [],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isPhone() || e.button !== 0 || (e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    drag.current = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (panel.current) panel.current.style.transition = "none";
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !panel.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    panel.current.style.transform = `translateY(${d.dy}px)`;
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const p = panel.current;
    if (!d || d.id !== e.pointerId || !p) return;
    drag.current = null;
    const speed = d.dy / Math.max(1, performance.now() - d.t);
    p.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
    if (d.dy > 96 || (d.dy > 24 && speed > 0.6)) {
      skipExit.current = true;
      p.style.transform = "translateY(100%)";
      window.setTimeout(onClose, 200);
    } else {
      p.style.transform = "";
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        document.documentElement.style.overflow = "";
        setShown(false);
        if (openRef.current) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx(
        "m-0 mt-auto max-h-none w-full max-w-none bg-transparent p-0 text-ink",
        "backdrop:bg-scrim",
        leaving ? "backdrop:animate-fade-out" : "open:backdrop:animate-fade-in",
        "sm:m-auto sm:w-[calc(100%-2rem)]",
        wide ? "sm:max-w-2xl" : "sm:max-w-lg",
      )}
    >
      {shown && (
        <div
          ref={panel}
          onAnimationEnd={(e) => {
            if (leaving && e.target === panel.current) finish();
          }}
          className={cx(
            "flex max-h-[92dvh] flex-col rounded-t-sheet bg-raised shadow-float sm:max-h-[86dvh] sm:rounded-sheet",
            leaving ? "animate-sheet-down sm:animate-pop-out" : "animate-sheet-up sm:animate-pop-in",
          )}
        >
          <div className="shrink-0 touch-none sm:touch-auto" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden />
            <header className="flex items-start gap-3 px-5 pt-3 pb-2 sm:px-6 sm:pt-6">
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="text-title font-bold">
                  {title}
                </h2>
                {description && <div className="mt-1 text-sm text-muted">{description}</div>}
              </div>
              <IconButton label="Tutup" variant="soft" size={36} onClick={onClose}>
                <X className="size-4" />
              </IconButton>
            </header>
          </div>
          {children ? <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5 sm:px-6">{children}</div> : <div className="h-3" aria-hidden />}
          {footer && (
            <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+14px)] sm:flex-row sm:justify-end sm:px-6 sm:pb-5">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
