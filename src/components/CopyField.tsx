import { Copy } from "lucide-react";
import { useToast } from "./Toast";
import { cx } from "./ui";

/** A value the user has to paste somewhere else (the e-mail to share a sheet with), shown in full. */
export function CopyField({ value, copied = "Disalin", className }: { value: string; copied?: string; className?: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast(copied);
    } catch {
      toast("Tidak bisa menyalin otomatis. Pilih teksnya lalu salin.", "error");
    }
  };
  // An e-mail address breaks after the @ first: each half is its own inline block, and a half
  // only wraps inside itself when it is wider than the field.
  const at = value.indexOf("@");
  const parts = at > 0 ? [value.slice(0, at + 1), value.slice(at + 1)] : [value];
  return (
    <div className={cx("flex items-center gap-2 rounded-tile bg-mist py-1.5 pr-1.5 pl-4", className)}>
      <span className="min-w-0 flex-1 text-sm font-semibold select-all">
        {parts.map((part) => (
          <span key={part} className="inline-block max-w-full wrap-anywhere">
            {part}
          </span>
        ))}
      </span>
      <button
        type="button"
        onClick={() => void copy()}
        className="press relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-meta font-semibold text-orbit-deep after:absolute after:-inset-1 after:content-[''] hover:bg-ice"
      >
        <Copy className="size-3.5" aria-hidden />
        Salin
      </button>
    </div>
  );
}
