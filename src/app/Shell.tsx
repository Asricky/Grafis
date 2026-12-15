import { useEffect, useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { CalendarDays, ClipboardList, FileUp, House, Plus, Settings, UserRound, Users, WifiOff } from "lucide-react";
import { applyUpdate, usePwa } from "../lib/pwa";
import { BrandMark } from "../components/AuthChrome";
import { Avatar, Button, cx } from "../components/ui";
import { TourHost } from "../components/Tour";
import { PushHost } from "../components/PushPrompt";
import { useSession } from "./session";

type Icon = ComponentType<{ className?: string; strokeWidth?: number }>;
interface NavItem {
  to: string;
  label: string;
  icon: Icon;
}

function mainNav(isAdmin: boolean): NavItem[] {
  return [
    { to: "/", label: "Beranda", icon: House },
    { to: "/requests", label: isAdmin ? "Antrean" : "Request", icon: ClipboardList },
    { to: "/calendar", label: "Kalender", icon: CalendarDays },
    { to: "/profile", label: "Akun", icon: UserRound },
  ];
}

function activeIndex(path: string): number {
  if (path === "/") return 0;
  if (path.startsWith("/requests")) return 1;
  if (path.startsWith("/calendar")) return 2;
  if (path.startsWith("/profile") || path.startsWith("/admin")) return 3;
  return -1;
}

/** Pages with their own bottom bar (wizard, detail, edit) hide the tab bar. */
function hidesNav(path: string): boolean {
  return /^\/requests\/[^/]+(\/edit)?\/?$/.test(path);
}

const supportsViewTransitions = typeof document !== "undefined" && typeof document.startViewTransition === "function";

/** Where the tab bar puts each tab: two on each side of the +. */
const SLOT = [0, 1, 3, 4];

/** The onboarding tour (components/Tour.tsx) points at these tabs. */
const TOUR_TARGET: Record<string, string | undefined> = { "/calendar": "calendar", "/profile": "profile" };

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <NavLink
      to={item.to}
      data-tour={TOUR_TARGET[item.to]}
      end={item.to === "/"}
      viewTransition
      aria-label={item.label}
      title={item.label}
      aria-current={active ? "page" : undefined}
      className={cx(
        "press relative z-10 flex h-14 items-center justify-center transition-colors duration-200",
        active ? "text-on-block" : "text-white/70 hover:text-white",
      )}
    >
      <item.icon className="size-[22px]" strokeWidth={active ? 2.3 : 1.9} />
    </NavLink>
  );
}

/**
 * Phone and tablet navigation, after the reference: a dark pill that floats over the page, a
 * mint tile under the current tab that slides between tabs, and the blue + in the middle. The
 * pill is dark in both themes; it is frosted, so cards stay readable as they scroll under it.
 */
function BottomNav({ items, active }: { items: NavItem[]; active: number }) {
  const slot = active < 0 ? -1 : SLOT[active];
  return (
    <nav aria-label="Navigasi utama" className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden">
      {/* The view-transition name sits on the glass itself: on an ancestor it would make that ancestor the backdrop root, and the blur would see nothing behind the bar. */}
      <div className="vt-bottom-nav glass-dark mx-auto max-w-[420px] rounded-[26px] p-1.5 shadow-float ring-1 ring-white/10">
        <div className="relative grid h-14 grid-cols-5">
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-1/5 px-1.5 transition-[transform,opacity] duration-300 ease-[var(--ease-out-soft)]"
            style={{ transform: `translateX(${Math.max(slot, 0) * 100}%)`, opacity: slot < 0 ? 0 : 1 }}
          >
            <span className="block size-full rounded-[18px] bg-brand-mint" />
          </span>
          {items.slice(0, 2).map((it, i) => (
            <TabLink key={it.to} item={it} active={i === active} />
          ))}
          <div className="flex items-center justify-center">
            <Link
              to="/requests/new"
              viewTransition
              data-tour="new"
              aria-label="Buat request"
              title="Buat request"
              className="press inline-flex size-12 items-center justify-center rounded-full bg-brand-blue text-white shadow-fab transition-colors duration-200 hover:bg-accent-hover"
            >
              <Plus className="size-6" strokeWidth={2.4} aria-hidden />
            </Link>
          </div>
          {items.slice(2).map((it, i) => (
            <TabLink key={it.to} item={it} active={i + 2 === active} />
          ))}
        </div>
      </div>
    </nav>
  );
}

/** Admin pages get their own places on the desktop rail; on a phone they sit under Akun. */
const ADMIN_NAV: NavItem[] = [
  { to: "/admin/users", label: "Pengguna", icon: Users },
  { to: "/admin/import", label: "Impor", icon: FileUp },
  { to: "/admin/settings", label: "Pengaturan", icon: Settings },
];

const railItem = (isActive: boolean) =>
  cx(
    "press flex h-[58px] w-[68px] flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] leading-none font-semibold transition-colors duration-200",
    isActive ? "bg-brand-mint text-on-block" : "text-white/65 hover:bg-white/8 hover:text-white",
  );

function RailLink({ item, end }: { item: NavItem; end?: boolean }) {
  return (
    <NavLink to={item.to} end={end} viewTransition data-tour={TOUR_TARGET[item.to]} className={({ isActive }) => railItem(isActive)}>
      {({ isActive }) => (
        <>
          <item.icon className="size-[21px]" strokeWidth={isActive ? 2.3 : 1.9} />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

/**
 * Desktop navigation, from `lg` up: the reference's dark rail down the left edge, with the brand
 * at the head, the blue + and the destinations centred, and you at the foot. Admins also get their three admin pages
 * here, which a phone keeps under Akun.
 */
function SideRail({ items, isAdmin }: { items: NavItem[]; isAdmin: boolean }) {
  const { me, settings } = useSession();
  const name = me.name || me.email;
  return (
    <aside className="vt-side-rail glass-dark fixed inset-y-3 left-3 z-40 hidden w-[88px] flex-col items-center rounded-[28px] py-4 shadow-float ring-1 ring-white/10 lg:flex">
      <Link to="/" viewTransition aria-label={`DCM Workspace, ${settings.org.name}`} title="DCM Workspace" className="press shrink-0 rounded-full">
        <BrandMark size={44} />
      </Link>
      {/* The + and the destinations sit as one group in the middle; the logo and you hold the ends. */}
      <div className="no-scrollbar flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto py-3">
        <div className="my-auto flex flex-col items-center">
          <Link
            to="/requests/new"
            viewTransition
            data-tour="new"
            aria-label="Buat request"
            title="Buat request"
            className="press mb-3 inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-blue text-white shadow-fab transition-colors duration-200 hover:bg-accent-hover"
          >
            <Plus className="size-6" strokeWidth={2.4} aria-hidden />
          </Link>
          <nav aria-label="Navigasi utama" className="flex flex-col items-center gap-1">
            {items.slice(0, 3).map((it) => (
              <RailLink key={it.to} item={it} end={it.to === "/"} />
            ))}
            {isAdmin && (
              <>
                <span aria-hidden className="my-2 h-px w-10 shrink-0 bg-white/12" />
                {ADMIN_NAV.map((it) => (
                  <RailLink key={it.to} item={it} />
                ))}
              </>
            )}
          </nav>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-center">
        <NavLink to="/profile" viewTransition data-tour="profile" aria-label="Akun" title="Akun" className={({ isActive }) => cx("press mt-1 rounded-full", isActive && "ring-2 ring-brand-mint ring-offset-2 ring-offset-block-ink")}>
          <Avatar name={name} src={me.avatarUrl} size={44} />
        </NavLink>
      </div>
    </aside>
  );
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

function StatusBanners() {
  const online = useOnline();
  const pwa = usePwa();
  if (online && !pwa.updateReady) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+10px)] z-50 flex justify-center px-4 lg:top-6 lg:pl-[100px]">
      {!online ? (
        <div role="status" className="pointer-events-auto flex items-center gap-2 rounded-full bg-raised px-4 py-2.5 text-meta font-semibold text-ink shadow-float ring-1 ring-line animate-toast-in">
          <WifiOff className="size-4 shrink-0 text-amber" aria-hidden />
          Kamu sedang offline. Perubahan belum bisa disimpan.
        </div>
      ) : (
        <div role="status" className="pointer-events-auto flex items-center gap-3 rounded-full bg-raised py-1.5 pr-1.5 pl-4 text-meta font-semibold shadow-float ring-1 ring-line animate-toast-in">
          Versi baru sudah siap.
          <Button size="sm" onClick={applyUpdate}>
            Muat ulang
          </Button>
        </div>
      )}
    </div>
  );
}

export function Shell() {
  const { isAdmin, me } = useSession();
  const { pathname } = useLocation();
  const items = mainNav(isAdmin);
  const active = activeIndex(pathname);
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-full focus:bg-raised focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-float"
      >
        Lompat ke konten
      </a>
      <SideRail items={items} isAdmin={isAdmin} />
      {/* From lg up the rail takes the left 100px; the page is centred in what is left. */}
      <div className="lg:pl-[100px]">
        <main id="main" className="mx-auto w-full max-w-[1180px] px-5 pt-[calc(env(safe-area-inset-top)+16px)] safe-bottom sm:px-6 lg:px-8 lg:pt-8">
          {/* With View Transitions the browser animates the swap; without them the page rises in. */}
          <div key={pathname} className={supportsViewTransitions ? undefined : "animate-page-in"}>
            <Outlet />
          </div>
        </main>
      </div>
      {!hidesNav(pathname) && <BottomNav items={items} active={active} />}
      <StatusBanners />
      <TourHost />
      <PushHost me={me} />
      <ScrollRestoration />
    </div>
  );
}
