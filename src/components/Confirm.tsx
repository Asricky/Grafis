import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Button, cx } from "./ui";

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  /** The confirm button names the action again: "Ya, tolak request". */
  confirmLabel: string;
  cancelLabel?: string;
  /** Danger for what can't be undone or ends something (reject, cancel, block). */
  tone?: "danger" | "primary";
}

type Ask = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(async () => true);

/**
 * A second step before an action that changes a request's status, someone's account, or the
 * data: the button that started it can't finish it, so a stray tap never does. Focus starts on
 * "Batal", so pressing Enter twice doesn't confirm by accident either. Built on <dialog>, so it
 * stacks over an open sheet and the browser traps focus and handles Escape.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const ask = useCallback<Ask>(
    (opts) =>
      new Promise<boolean>((resolve) => {
        setCurrent({ ...opts, resolve });
      }),
    [],
  );

  useEffect(() => {
    const d = ref.current;
    if (!d || !current) return;
    if (!d.open) d.showModal();
    cancelRef.current?.focus();
  }, [current]);

  const settle = (ok: boolean) => {
    current?.resolve(ok);
    ref.current?.close();
    setCurrent(null);
  };

  const value = useMemo(() => ask, [ask]);
  const danger = current?.tone === "danger";

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <dialog
        ref={ref}
        role="alertdialog"
        aria-labelledby={titleId}
        aria-describedby={current?.body ? bodyId : undefined}
        onCancel={(e) => {
          e.preventDefault();
          settle(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) settle(false);
        }}
        className="m-auto w-[min(420px,calc(100vw-32px))] max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-scrim"
      >
        {current && (
          <div className="rounded-sheet bg-raised p-6 shadow-float ring-1 ring-line animate-pop-in">
            <span
              aria-hidden
              className={cx("inline-flex size-12 items-center justify-center rounded-[16px] text-on-block", danger ? "bg-block-amber" : "bg-block-mint")}
            >
              {danger ? <TriangleAlert className="size-6" strokeWidth={2.2} /> : <CircleCheck className="size-6" strokeWidth={2.2} />}
            </span>
            <h2 id={titleId} className="title-block mt-4">
              {current.title}
            </h2>
            {current.body && (
              <div id={bodyId} className="mt-2 text-sm text-ink-soft">
                {current.body}
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button ref={cancelRef} variant="secondary" onClick={() => settle(false)}>
                {current.cancelLabel ?? "Batal"}
              </Button>
              <Button variant={danger ? "danger" : "primary"} onClick={() => settle(true)}>
                {current.confirmLabel}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  return useContext(ConfirmContext);
}
