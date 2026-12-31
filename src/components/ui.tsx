import {
  useId,
  useState,
  type ComponentProps,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { Link, type LinkProps } from "react-router";
import { Check, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { STATUS_INFO, type Status, type Tone } from "../../shared/constants";
import { initials } from "../lib/format";
import { Dropdown, type DropdownOption } from "./Dropdown";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Stretches a small control's hit area to 44px without changing how it looks. */
const HIT = "relative after:absolute after:-inset-1 after:content-['']";

// ---------------------------------------------------------------------------
// Buttons. Anything you can press is fully round; information uses 8px corners.

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger" | "glass" | "light" | "flare" | "chip" | "dark";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "bg-surface text-ink ring-1 ring-line-strong hover:bg-surface-hover",
  soft: "bg-ice text-orbit-deep hover:bg-ice-strong",
  ghost: "text-ink-soft hover:bg-gray-soft",
  danger: "bg-coral text-white hover:bg-coral/90 [.theme-night_&]:text-on-block",
  // Kept for older call sites; it is a plain white button now, glass stays on the tab bar.
  glass: "bg-chip text-on-chip hover:bg-chip/85",
  light: "bg-white text-on-block hover:bg-white/90",
  flare: "bg-accent text-on-accent hover:bg-accent-hover",
  // The reference's white pills: dropdowns and quiet actions on the charcoal page.
  chip: "bg-chip text-on-chip hover:bg-chip/85",
  dark: "bg-block-ink text-white hover:bg-block-ink/85",
};

const SIZE: Record<Size, string> = {
  sm: cx("h-9 px-3.5 text-meta gap-1.5", HIT),
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-12 px-6 text-body gap-2",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", block = false, className = ""): string {
  return cx(
    "press inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-semibold",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    VARIANT[variant],
    SIZE[size],
    block && "w-full",
    className,
  );
}

interface ButtonOwnProps {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  block?: boolean;
}

export function Button({
  variant,
  size,
  icon,
  iconRight,
  loading,
  block,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonOwnProps & ComponentProps<"button">) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, block, className)} {...rest}>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
}

export function ButtonLink({ variant, size, icon, iconRight, block, className, children, viewTransition = true, ...rest }: Omit<ButtonOwnProps, "loading"> & LinkProps) {
  return (
    <Link className={buttonClass(variant, size, block, className)} viewTransition={viewTransition} {...rest}>
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

const ICON_VARIANT = {
  glass: "bg-chip text-on-chip ring-1 ring-black/5 hover:bg-chip/85",
  white: "bg-chip text-on-chip ring-1 ring-black/5 hover:bg-chip/85",
  surface: "bg-surface text-ink ring-1 ring-line hover:bg-surface-hover",
  soft: "bg-ice text-orbit-deep hover:bg-ice-strong",
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  ghost: "text-ink-soft hover:bg-gray-soft",
  onDark: "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25",
  onBlock: "bg-white text-on-block hover:bg-white/85",
} as const;

type IconSize = 36 | 40 | 44 | 48 | 52;

function iconClass(variant: keyof typeof ICON_VARIANT, size: IconSize, className?: string) {
  return cx("press inline-flex shrink-0 items-center justify-center rounded-full disabled:opacity-50", size < 44 && HIT, ICON_VARIANT[variant], className);
}

export function IconButton({
  label,
  variant = "white",
  size = 44,
  className,
  children,
  type = "button",
  ...rest
}: { label: string; variant?: keyof typeof ICON_VARIANT; size?: IconSize } & ComponentProps<"button">) {
  return (
    <button type={type} aria-label={label} title={label} className={iconClass(variant, size, className)} style={{ width: size, height: size }} {...rest}>
      {children}
    </button>
  );
}

export function IconLink({
  label,
  variant = "white",
  size = 44,
  className,
  children,
  viewTransition = true,
  ...rest
}: { label: string; variant?: keyof typeof ICON_VARIANT; size?: IconSize } & LinkProps) {
  return (
    <Link aria-label={label} title={label} className={iconClass(variant, size, className)} style={{ width: size, height: size }} viewTransition={viewTransition} {...rest}>
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx("animate-spin text-orbit", className ?? "size-5")} aria-label="Memuat" />;
}

// ---------------------------------------------------------------------------
// Surfaces and labels

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cx("card", className)} {...rest}>
      {children}
    </div>
  );
}

export const TONE: Record<Tone, { pill: string; dot: string; text: string }> = {
  slate: { pill: "bg-slate-soft text-slate", dot: "bg-slate", text: "text-slate" },
  amber: { pill: "bg-amber-soft text-amber", dot: "bg-amber", text: "text-amber" },
  cobalt: { pill: "bg-ice text-orbit-deep", dot: "bg-orbit", text: "text-orbit-deep" },
  teal: { pill: "bg-teal-soft text-teal", dot: "bg-teal", text: "text-teal" },
  mint: { pill: "bg-mint-soft text-mint", dot: "bg-mint", text: "text-mint" },
  coral: { pill: "bg-coral-soft text-coral", dot: "bg-coral", text: "text-coral" },
  gray: { pill: "bg-gray-soft text-muted", dot: "bg-muted", text: "text-muted" },
};

/** A static label. 8px corners so it never reads as a button. */
export function Pill({ tone = "slate", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1 rounded-tag px-2 font-mono text-label font-medium whitespace-nowrap", TONE[tone].pill, className)}>
      {children}
    </span>
  );
}

export function StatusPill({ status, full, className }: { status: Status; full?: boolean; className?: string }) {
  const info = STATUS_INFO[status];
  return (
    <Pill tone={info.tone} className={className}>
      {full ? info.label : info.short}
    </Pill>
  );
}

const AVATAR_TINTS = ["bg-ice text-orbit-deep", "bg-teal-soft text-teal", "bg-mint-soft text-mint", "bg-amber-soft text-amber", "bg-slate-soft text-slate"];

export function Avatar({ name, src, size = 40, className }: { name: string; src?: string; size?: number; className?: string }) {
  const tint = AVATAR_TINTS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_TINTS.length];
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (src) {
    return <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" className={cx("shrink-0 rounded-full object-cover ring-2 ring-raised", className)} style={style} />;
  }
  return (
    <span aria-hidden className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-raised", tint, className)} style={style}>
      {initials(name)}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function EmptyState({ icon, title, children, action, className }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center px-6 py-10 text-center animate-fade-in", className)}>
      <span className="mb-4 inline-flex size-14 items-center justify-center rounded-[18px] bg-block-mint text-on-block">{icon}</span>
      <h3 className="title-block text-[24px] leading-[26px]">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({ title, action, className, id }: { title: string; action?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={cx("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 id={id} className="title-block">
        {title}
      </h2>
      {action}
    </div>
  );
}

/** "Lihat semua" style link for section titles. */
export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} viewTransition className="press inline-flex h-10 items-center rounded-full bg-chip px-4 text-meta font-semibold text-on-chip ring-1 ring-black/5 hover:bg-chip/85">
      {children}
    </Link>
  );
}

export function Notice({ tone = "amber", icon, title, children, className }: { tone?: Tone; icon?: ReactNode; title?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex gap-3 rounded-tile p-4 text-sm", TONE[tone].pill, className)} role={tone === "coral" ? "alert" : undefined}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-ink-soft">{children}</div>}
      </div>
    </div>
  );
}

/**
 * A row of figures split by hairlines, after the reference's job facts row.
 * Labels sit under the numbers but come first in the markup, so screen readers hear the label first.
 */
export function InfoRow({
  items,
  className,
}: {
  items: Array<{ label: string; value: ReactNode; to?: string; tone?: string }>;
  className?: string;
}) {
  return (
    // Tiles like Home's figures: the value on top in mono, its label under it.
    <dl className={cx("grid gap-2", className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => {
        const body = (
          <>
            <dt className="truncate text-label leading-4 font-medium text-muted">{it.label}</dt>
            <dd className={cx("font-mono text-[17px] leading-6 font-medium tabular [overflow-wrap:anywhere]", it.tone ?? "text-ink")}>{it.value}</dd>
          </>
        );
        const tile = "flex min-w-0 flex-col-reverse justify-end gap-1.5 rounded-tile bg-surface px-3.5 py-3 ring-1 ring-line";
        return it.to ? (
          <Link key={it.label} to={it.to} viewTransition className={cx(tile, "press transition-colors hover:bg-surface-hover")}>
            {body}
          </Link>
        ) : (
          <div key={it.label} className={tile}>
            {body}
          </div>
        );
      })}
    </dl>
  );
}

// ---------------------------------------------------------------------------
// Form fields

interface FieldBase {
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
}

export function FieldShell({ id, labelId, label, hint, error, optional, className, children }: FieldBase & { id: string; labelId?: string; children: ReactNode }) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <label id={labelId} htmlFor={id} className="flex items-baseline gap-2 text-sm font-semibold text-ink">
        {label}
        {optional && <span className="text-label font-medium text-muted">Opsional</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-d`} className="text-meta font-medium text-coral animate-fade-in">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-d`} className="text-meta text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function inputClass(invalid = false, className = ""): string {
  // A width passed in replaces the full-width default. Two width utilities on one element
  // resolve by stylesheet order, not by the order they are written in.
  return cx(
    !/(^|\s)w-/.test(className) && "w-full",
    "rounded-tile bg-surface px-4 text-base text-ink ring-1 outline-none transition-shadow duration-200",
    "placeholder:text-muted focus:ring-2 disabled:bg-mist disabled:text-muted",
    invalid ? "ring-coral focus:ring-coral" : "ring-line-strong hover:ring-muted focus:ring-orbit",
    className,
  );
}

export function TextField({ label, hint, error, optional, className, ...input }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-d` : undefined}
        className={inputClass(!!error, "h-12")}
        {...input}
      />
    </FieldShell>
  );
}

export function TextAreaField({ label, hint, error, optional, className, rows = 4, ...input }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-d` : undefined}
        className={inputClass(!!error, "min-h-24 resize-y py-3 leading-relaxed [field-sizing:content]")}
        {...input}
      />
    </FieldShell>
  );
}

/** A password field with a show/hide button; the button keeps the 44px target inside the field. */
export function PasswordField({
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  autoComplete: string;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <FieldShell id={id} label={label} error={error} hint={hint}>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-d` : undefined}
          className={inputClass(!!error, "h-12 pr-14")}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
          aria-pressed={shown}
          className="press absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-ink"
        >
          {shown ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      </div>
    </FieldShell>
  );
}

/**
 * A labelled dropdown for forms, drawn by the app (see `Dropdown`). `onChange` receives an
 * event-like `{ target: { value } }`, so call sites read `e.target.value` as with a <select>.
 */
export function SelectField({
  label,
  hint,
  error,
  optional,
  className,
  options,
  placeholder,
  value,
  onChange,
  disabled,
  required,
}: FieldBase & {
  options: DropdownOption[];
  placeholder?: string;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
  /** Without it, the placeholder is also a choice that clears the field. */
  required?: boolean;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const all: DropdownOption[] = placeholder !== undefined && !required ? [{ value: "", label: placeholder }, ...options] : options;
  return (
    <FieldShell id={id} labelId={labelId} label={label} hint={hint} error={error} optional={optional} className={className}>
      <Dropdown
        id={id}
        labelledBy={labelId}
        describedBy={error || hint ? `${id}-d` : undefined}
        invalid={!!error}
        disabled={disabled}
        value={value}
        onChange={(v) => onChange({ target: { value: v } })}
        options={all}
        placeholder={placeholder}
        triggerClassName={inputClass(!!error, "h-12 pr-4 text-left disabled:cursor-not-allowed")}
      />
    </FieldShell>
  );
}

/** The same dropdown without a visible label, for rows of inputs such as the Settings tables. */
export function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: DropdownOption[];
  className?: string;
}) {
  return <Dropdown label={label} value={value} onChange={onChange} options={options} triggerClassName={inputClass(false, cx("h-11 pr-4", className))} />;
}

// ---------------------------------------------------------------------------
// Choice controls

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  hint?: string;
  count?: number;
  /** A shorter label for phones, where `Tabs` gives each option a third of the screen or less. */
  short?: string;
}

const chipBase = "press inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap";
const chipOff = "bg-surface text-ink-soft ring-1 ring-line hover:bg-surface-hover";
const chipOn = "bg-accent text-on-accent";

function ChipCount({ n, on }: { n: number; on: boolean }) {
  return (
    <span className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-label font-bold tabular", on ? "bg-on-accent/20 text-on-accent" : "bg-gray-soft text-ink-soft")}>{n}</span>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  scroll,
  invalid,
}: {
  options: ChoiceOption<T>[];
  value: T | "";
  onChange: (v: T) => void;
  label: string;
  className?: string;
  invalid?: boolean;
  scroll?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={invalid || undefined} className={cx("flex gap-2", scroll ? "rail -mx-5 px-5 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" : "flex-wrap", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)} className={cx(chipBase, on ? chipOn : chipOff)}>
            {o.icon}
            {o.label}
            {o.count !== undefined && <ChipCount n={o.count} on={on} />}
          </button>
        );
      })}
    </div>
  );
}

export function MultiChips<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: ChoiceOption<T>[];
  value: T[];
  onChange: (v: T[]) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cx(chipBase, on ? chipOn : chipOff)}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Two to four options on a grey track; the knob slides to the choice, as in the reference tabs. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = "md",
}: {
  options: ChoiceOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className={cx("relative grid rounded-full bg-gray-soft p-1", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-full bg-chip shadow-knob transition-transform duration-300 ease-[var(--ease-out-soft)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              "relative z-10 inline-flex min-w-0 items-center justify-center gap-1.5 rounded-full px-3 font-semibold transition-colors duration-200",
              size === "sm" ? cx("h-9 text-meta", HIT) : "h-11 text-sm",
              on ? "text-on-chip" : "text-muted hover:text-ink-soft",
            )}
          >
            {o.icon}
            <span className="truncate">{o.label}</span>
            {o.count !== undefined && o.count > 0 && <span className={cx("font-mono text-label font-medium tabular", on ? "text-on-chip" : "text-muted")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The same track and knob as Segmented, with tab semantics for switching views on one page.
 * Arrow keys, Home and End move between tabs, as screen reader users expect.
 */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  label,
  idBase,
  className,
}: {
  options: ChoiceOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  idBase: string;
  className?: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: options.length - 1 };
    if (!(e.key in target)) return;
    e.preventDefault();
    const next = (target[e.key] + options.length) % options.length;
    onChange(options[next].value);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("relative grid rounded-full bg-gray-soft p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-full bg-chip shadow-knob transition-transform duration-300 ease-[var(--ease-out-soft)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            id={`${idBase}-tab-${o.value}`}
            aria-selected={on}
            aria-controls={`${idBase}-panel`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              "relative z-10 inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold transition-colors duration-200 min-[400px]:px-3",
              on ? "text-on-chip" : "text-muted hover:text-ink-soft",
            )}
          >
            {o.icon}
            {o.short ? (
              <>
                <span className="truncate sm:hidden" aria-hidden>
                  {o.short}
                </span>
                <span className="truncate max-sm:sr-only">{o.label}</span>
              </>
            ) : (
              <span className="truncate">{o.label}</span>
            )}
            {o.count !== undefined && o.count > 0 && <span className={cx("font-mono text-label font-medium tabular", on ? "text-on-chip" : "text-muted")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && <p className="text-meta text-muted">{hint}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          "press relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 after:absolute after:-inset-2 after:content-['']",
          checked ? "bg-switch" : "bg-line-strong",
        )}
      >
        <span className={cx("absolute top-1 left-1 size-5 rounded-full bg-white shadow-knob transition-transform duration-200 ease-[var(--ease-spring)]", checked && "translate-x-5")} />
      </button>
    </div>
  );
}

/**
 * A compact on/off switch with its label beside it, for a setting inside a row (such as "Aktif" on a
 * division). The whole pill is the 44px target; the track matches Toggle's.
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx("press inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-full px-1 text-meta font-semibold disabled:pointer-events-none disabled:opacity-50", className)}
    >
      <span aria-hidden className={cx("relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-switch" : "bg-line-strong")}>
        <span className={cx("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-knob transition-transform duration-200 ease-[var(--ease-spring)]", checked && "translate-x-4")} />
      </span>
      <span className={cx("transition-colors duration-200", checked ? "text-ink" : "text-muted")}>{label}</span>
    </button>
  );
}

/** The tick box itself: a rounded square that fills with the accent and shows a tick when checked. */
export function CheckInput({ className, ...rest }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cx("relative grid size-5 shrink-0 place-items-center", className)}>
      <input
        type="checkbox"
        className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-[7px] bg-surface ring-1 ring-line-strong transition-colors duration-150 ring-inset checked:bg-accent checked:ring-accent hover:ring-ink-soft checked:hover:bg-accent-hover"
        {...rest}
      />
      <Check aria-hidden strokeWidth={3.25} className="pointer-events-none relative size-3.5 scale-50 text-on-accent opacity-0 transition duration-150 peer-checked:scale-100 peer-checked:opacity-100" />
    </span>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
      <CheckInput checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
      <span className="text-ink-soft">{children}</span>
    </label>
  );
}
