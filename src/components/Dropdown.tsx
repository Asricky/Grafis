import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";

const join = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Draws a divider above this option, as the reference sets Sign out apart. */
  separated?: boolean;
  /** A number after the label, such as how many briefs wait behind a shortcut. Hidden at 0. */
  count?: number;
}

/**
 * A select drawn by the app instead of the browser, after the reference menu: a raised panel in
 * the current theme (white by day, charcoal at night), an icon per option, a tinted row under
 * the pointer and a check on the chosen one.
 *
 * It follows the select-only combobox pattern: focus stays on the button, arrow keys move the
 * highlight (`aria-activedescendant`), Enter or Space picks, Escape closes, and typing a letter
 * jumps to the next option that starts with it. The panel is portalled to the nearest <dialog>
 * (or <body>) with fixed coordinates, so a sheet's scroll area never clips it, and it opens
 * upwards when there is no room below.
 */
export function Dropdown<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  label,
  labelledBy,
  describedBy,
  invalid,
  disabled,
  icon,
  triggerClassName,
  id,
}: {
  value: T | "";
  onChange: (value: T) => void;
  options: DropdownOption<T>[];
  /** Shown on the button while nothing is chosen. */
  placeholder?: string;
  /** Accessible name when no visible label points at the button. */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Leading icon on the button. */
  icon?: ReactNode;
  triggerClassName: string;
  id?: string;
}) {
  const autoId = useId();
  const buttonId = id ?? `${autoId}-button`;
  const listId = `${autoId}-list`;
  const optionId = (i: number) => `${autoId}-opt-${i}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [host, setHost] = useState<Element | null>(null);
  const typed = useRef({ text: "", at: 0 });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const show = (at: number) => {
    if (disabled || !options.length) return;
    setHost(trigger.current?.closest("dialog") ?? document.body);
    setActive(at >= 0 ? at : 0);
    setOpen(true);
  };
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);
  const pick = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    close();
  };

  // Place the panel under the button, or above it when the space below is short; keep it
  // inside the viewport on both sides.
  const place = useCallback(() => {
    const t = trigger.current;
    const p = panel.current;
    if (!t || !p) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    p.style.minWidth = `${Math.round(r.width)}px`;
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const gap = 8;
    const edge = 12;
    let left = r.left;
    if (left + w > vw - edge) left = r.right - w;
    left = Math.max(edge, Math.min(left, vw - w - edge));
    const below = vh - r.bottom - gap - edge;
    const above = r.top - gap - edge;
    const up = h > below && above > below;
    p.style.left = `${Math.round(left)}px`;
    p.style.top = `${Math.round(up ? Math.max(edge, r.top - gap - h) : r.bottom + gap)}px`;
    p.style.transformOrigin = up ? "bottom left" : "top left";
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place, options.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panel.current?.contains(target) || trigger.current?.contains(target)) return;
      close(false);
    };
    const onMove = () => place();
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, close, place]);

  // Keep the highlighted option in view while the arrow keys move it.
  useEffect(() => {
    if (open && active >= 0) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // optionId only depends on autoId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const jump = (key: string) => {
    const now = Date.now();
    typed.current = { text: now - typed.current.at < 700 ? typed.current.text + key : key, at: now };
    const q = typed.current.text.toLowerCase();
    const start = open ? active : selectedIndex;
    for (let k = 1; k <= options.length; k++) {
      const i = (Math.max(start, -1) + k) % options.length;
      if (options[i]!.label.toLowerCase().startsWith(q)) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show(e.key === "ArrowUp" && selectedIndex < 0 ? last : selectedIndex);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const i = jump(e.key);
        if (i >= 0) onChange(options[i]!.value);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => Math.min(last, a + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (e.altKey) pick(active);
        else setActive((a) => Math.max(0, a - 1));
        break;
      case "Home":
      case "PageUp":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
      case "PageDown":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        pick(active);
        break;
      case "Escape":
        // Close the menu, not the sheet it sits in.
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const i = jump(e.key);
          if (i >= 0) setActive(i);
        }
    }
  };

  return (
    <>
      <button
        ref={trigger}
        id={buttonId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy ? `${labelledBy} ${buttonId}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show(selectedIndex))}
        onKeyDown={onKeyDown}
        className={join("relative flex items-center text-left", triggerClassName)}
      >
        {icon && (
          <span className="pointer-events-none mr-2.5 inline-flex shrink-0" aria-hidden>
            {icon}
          </span>
        )}
        <span className={join("min-w-0 flex-1 truncate", !selected && "text-muted")}>{selected?.label ?? placeholder ?? ""}</span>
        {selected?.count !== undefined && (
          <span className="ml-2 shrink-0 rounded-full bg-current/10 px-2 py-0.5 font-mono text-label font-medium tabular">{selected.count}</span>
        )}
        <svg className={join("ml-2 size-4 shrink-0 transition-transform duration-200", open && "rotate-180")} viewBox="0 0 16 16" fill="none" aria-hidden>
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open &&
        host &&
        createPortal(
          <ul
            ref={panel}
            id={listId}
            role="listbox"
            aria-labelledby={labelledBy ?? buttonId}
            tabIndex={-1}
            className="fixed z-[70] max-h-[min(360px,55dvh)] w-max max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-[22px] bg-raised p-2 text-ink shadow-float ring-1 ring-line-strong animate-pop-in"
          >
            {options.map((o, i) => {
              const isSelected = i === selectedIndex;
              return (
                <li key={o.value || `empty-${i}`} role="presentation">
                  {o.separated && <span aria-hidden className="mx-3 my-1.5 block h-px bg-line" />}
                  <div
                    id={optionId(i)}
                    role="option"
                    aria-selected={isSelected}
                    onPointerMove={() => setActive(i)}
                    // Keep focus on the button, so the keyboard keeps working after a click.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(i)}
                    className={join(
                      "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-body transition-colors duration-150 select-none",
                      i === active ? "bg-ice text-ink" : "text-ink-soft",
                      isSelected && "font-semibold text-ink",
                    )}
                  >
                    {o.icon && (
                      <span className={join("inline-flex size-5 shrink-0 items-center justify-center", isSelected ? "text-orbit-deep" : "text-muted")} aria-hidden>
                        {o.icon}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate pr-2">{o.label}</span>
                    {!!o.count && <span className="rounded-full bg-gray-soft px-2 py-0.5 font-mono text-label font-medium tabular text-ink-soft">{o.count}</span>}
                    <Check className={join("size-4 shrink-0 text-orbit-deep", !isSelected && "invisible")} strokeWidth={2.4} aria-hidden />
                  </div>
                </li>
              );
            })}
          </ul>,
          host,
        )}
    </>
  );
}
