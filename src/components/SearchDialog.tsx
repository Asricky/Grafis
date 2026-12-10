import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Building2, CalendarDays, ClipboardList, FileUp, House, Inbox, Plus, Search, Settings2, TriangleAlert, UserRound, Users, X } from "lucide-react";
import { FORMATS, STATUS_INFO } from "../../shared/constants";
import { useSession } from "../app/session";
import { useRequests } from "../lib/hooks";
import { FormatIcon } from "./RequestBits";
import { cx } from "./ui";

type Group = "Menu" | "Buat request" | "Request";

interface Hit {
  key: string;
  group: Group;
  to: string;
  label: string;
  detail?: string;
  icon: ReactNode;
}

interface MenuEntry extends Omit<Hit, "key" | "group"> {
  /** Other words people type for this place. */
  words: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const ICON = "size-[18px]";

function menuEntries(isAdmin: boolean, department: string, pendingUsers: number): MenuEntry[] {
  const home: MenuEntry = { to: "/", label: "Beranda", icon: <House className={ICON} />, words: "home dashboard awal" };
  const create: MenuEntry = { to: "/requests/new", label: "Buat request", icon: <Plus className={ICON} />, words: "baru tambah brief kirim desain" };
  const calendar: MenuEntry = { to: "/calendar", label: "Kalender tayang", icon: <CalendarDays className={ICON} />, words: "jadwal tanggal bulan" };
  const account: MenuEntry = {
    to: "/profile",
    label: "Akun",
    detail: isAdmin ? "Kata sandi, tema, pasang aplikasi" : "Kata sandi, tema, pasang aplikasi, tur",
    icon: <UserRound className={ICON} />,
    words: "profil kata sandi password tema gelap terang pasang install aplikasi tur keluar logout",
  };
  if (isAdmin) {
    return [
      home,
      { to: "/requests", label: "Antrean", detail: "Semua request yang masih berjalan", icon: <ClipboardList className={ICON} />, words: "request daftar semua" },
      { to: "/requests?status=submitted", label: "Brief baru", icon: <Inbox className={ICON} />, words: "cek brief masuk baru" },
      { to: "/requests?status=attention", label: "Perlu perhatian", icon: <TriangleAlert className={ICON} />, words: "eskalasi terlambat telat" },
      create,
      calendar,
      {
        to: "/admin/users",
        label: "Pengguna dan peran",
        detail: pendingUsers ? `${pendingUsers} akun menunggu persetujuan` : undefined,
        icon: <Users className={ICON} />,
        words: "akun persetujuan setujui blokir admin pj anggota",
      },
      { to: "/admin/settings", label: "Pengaturan dan aturan", icon: <Settings2 className={ICON} />, words: "rules aturan divisi proker libur jam layanan link whatsapp" },
      { to: "/admin/import", label: "Impor Content Matrix", detail: "Impor dan sinkron", icon: <FileUp className={ICON} />, words: "sinkron matrix sheet xlsx spreadsheet" },
      account,
    ];
  }
  return [
    home,
    { to: "/requests", label: "Request saya", icon: <ClipboardList className={ICON} />, words: "daftar status riwayat" },
    { to: "/requests?status=action", label: "Perlu tindakan", detail: "Desain yang menunggu kamu cek", icon: <TriangleAlert className={ICON} />, words: "review revisi setujui cek brief" },
    ...(department
      ? [{ to: "/requests?scope=department", label: `Request divisi ${department}`, icon: <Building2 className={ICON} />, words: "divisi tim" }]
      : []),
    create,
    calendar,
    account,
  ];
}

/**
 * The search the round button in the header opens: menus first, then formats to start a request
 * with, then requests by title or code. A combobox: focus stays in the field, the arrow keys move
 * the highlight and Enter opens it. Sits near the top so a phone keyboard never covers the field.
 */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me, isAdmin, pendingUsers } = useSession();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const optionId = (i: number) => `${listId}-opt-${i}`;
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const requests = useRequests(isAdmin ? "all" : "mine", open);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setQ("");
      setActive(0);
      d.showModal();
      document.documentElement.style.overflow = "hidden";
      input.current?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  const menus = useMemo(() => menuEntries(isAdmin, me.department, pendingUsers ?? 0), [isAdmin, me.department, pendingUsers]);

  const hits = useMemo<Hit[]>(() => {
    const query = norm(q.trim());
    if (!query) return menus.map((m, i) => ({ ...m, key: `m${i}`, group: "Menu" }));
    const words = query.split(/\s+/);
    const has = (text: string) => {
      const t = norm(text);
      return words.every((w) => t.includes(w));
    };
    const out: Hit[] = menus.filter((m) => has(`${m.label} ${m.detail ?? ""} ${m.words}`)).map((m, i) => ({ ...m, key: `m${i}`, group: "Menu" }));
    for (const f of FORMATS) {
      if (has(f.label)) {
        out.push({ key: `f${f.code}`, group: "Buat request", to: `/requests/new?format=${f.code}`, label: f.label, icon: <FormatIcon format={f.code} className={ICON} /> });
      }
    }
    const found = (requests.data ?? []).filter((r) => has(`${r.title} ${r.code}`)).slice(0, 6);
    for (const r of found) {
      out.push({ key: `r${r.id}`, group: "Request", to: `/requests/${r.id}`, label: r.title, detail: `${r.code}, ${STATUS_INFO[r.status].label}`, icon: <FormatIcon format={r.format} className={ICON} /> });
    }
    out.push({ key: "all", group: "Request", to: `/requests?q=${encodeURIComponent(q.trim())}`, label: `Cari "${q.trim()}" di semua request`, icon: <Search className={ICON} /> });
    return out;
  }, [q, menus, requests.data]);

  const current = Math.min(active, hits.length - 1);

  const go = (hit: Hit | undefined) => {
    if (!hit) return;
    onClose();
    navigate(hit.to, { viewTransition: true });
  };

  // Keep the highlighted row in view while the arrow keys move it.
  useEffect(() => {
    if (open) document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
    // optionId only depends on listId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, current]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(Math.min(hits.length - 1, current + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(0, current - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(hits[current]);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-label="Cari"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        document.documentElement.style.overflow = "";
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-0 mx-auto mt-[calc(env(safe-area-inset-top)+12px)] max-h-none w-[calc(100%-24px)] max-w-[560px] bg-transparent p-0 text-ink backdrop:bg-scrim open:backdrop:animate-fade-in sm:mt-[12dvh]"
    >
      {open && (
        <div className="flex max-h-[min(620px,calc(100dvh-env(safe-area-inset-top)-24px))] flex-col overflow-hidden rounded-sheet bg-raised shadow-float ring-1 ring-line-strong animate-pop-in">
          <div className="flex items-center gap-2 border-b border-line p-2 pl-4">
            <Search className="size-5 shrink-0 text-muted" aria-hidden />
            <input
              ref={input}
              // Plain text: a search input draws its own clear button beside the close button.
              type="text"
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={hits.length ? optionId(current) : undefined}
              aria-autocomplete="list"
              aria-label="Cari menu, format, atau request"
              placeholder="Cari menu, format, atau request"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              enterKeyHint="go"
              className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pencarian"
              title="Tutup"
              className="press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-200 hover:bg-surface hover:text-ink"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ul id={listId} role="listbox" aria-label="Hasil pencarian" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {hits.map((hit, i) => (
              <li key={hit.key} role="presentation">
                {hit.group !== hits[i - 1]?.group && <p className="px-3 pt-2 pb-1.5 text-label font-medium text-muted">{hit.group}</p>}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === current}
                  onPointerMove={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(hit)}
                  className={cx(
                    "flex min-h-14 cursor-pointer items-center gap-3 rounded-[16px] px-2.5 py-2 transition-colors duration-150 select-none",
                    i === current ? "bg-ice" : "",
                  )}
                >
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-surface text-ink-soft ring-1 ring-line" aria-hidden>
                    {hit.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{hit.label}</span>
                    {hit.detail && <span className="block truncate text-meta text-muted">{hit.detail}</span>}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </dialog>
  );
}
