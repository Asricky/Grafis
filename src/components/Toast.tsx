import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { cx } from "./ui";

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  leaving: boolean;
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const push = useCallback((message: string, tone: ToastTone = "success") => {
    const id = ++seq.current;
    setItems((list) => [...list.slice(-2), { id, message, tone, leaving: false }]);
    const stay = tone === "error" ? 5200 : 3200;
    window.setTimeout(() => setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))), stay);
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), stay + 180);
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[60] flex flex-col items-center gap-2 px-4"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              // Flash messages: a solid block, so a finished action is impossible to miss.
              "pointer-events-auto flex max-w-md items-center gap-3 rounded-[20px] py-3 pr-5 pl-3 text-sm font-semibold shadow-float",
              t.leaving ? "animate-pop-out" : "animate-toast-in",
              t.tone === "success" ? "bg-block-mint text-on-block" : t.tone === "error" ? "bg-coral text-white [.theme-night_&]:text-on-block" : "bg-raised text-ink ring-1 ring-line",
            )}
          >
            <span aria-hidden className={cx("inline-flex size-8 shrink-0 items-center justify-center rounded-full", t.tone === "info" ? "bg-ice text-orbit-deep" : "bg-white/45")}>
              {t.tone === "success" ? <CircleCheck className="size-5" /> : t.tone === "error" ? <CircleAlert className="size-5" /> : <Info className="size-5" />}
            </span>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
