"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import {
  LayoutDashboard,
  FolderOpen,
  ListTodo,
  Users,
  Settings2,
  FileText,
  Bell,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Building2,
  ClipboardList,
  CalendarDays,
} from "lucide-react";
import type { Profile } from "@/lib/domain";
import { logout } from "@/app/actions";
export default function Shell({
  profile,
  unread,
  demo,
  children,
}: {
  profile: Profile;
  unread: number;
  demo: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const nodes = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>("a,button") ?? [],
      ).filter((n) => n.getClientRects().length);
    nodes()[0]?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab") {
        const all = nodes(),
          first = all[0],
          last = all.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [open]);
  const staff = profile.role !== "requester";
  const superAdmin = profile.role === "super_admin";
  const links = [
    ...(staff
      ? [
          {
            href: superAdmin ? "/admin/overview" : "/dcm/dashboard",
            label: superAdmin ? "Overview" : "Dashboard",
            icon: LayoutDashboard,
          },
          { href: "/dcm/requests", label: "Semua Request", icon: FolderOpen },
          { href: "/dcm/tasks", label: "Tugas Saya", icon: ListTodo },
          { href: "/calendar", label: "Kalender", icon: CalendarDays },
          {
            href: "/dcm/team",
            label: superAdmin ? "Tim & KPI" : "Tim",
            icon: Users,
          },
        ]
      : []),
    { href: "/requests", label: "Request Saya", icon: FileText },
    ...(!staff
      ? [{ href: "/calendar", label: "Kalender", icon: CalendarDays }]
      : []),
    ...(superAdmin
      ? [
          { href: "/admin/users", label: "Pengguna", icon: ShieldCheck },
          { href: "/admin/departments", label: "Departemen", icon: Building2 },
          { href: "/admin/templates", label: "Templates", icon: ClipboardList },
          { href: "/admin/settings", label: "Pengaturan", icon: Settings2 },
          {
            href: "/admin/import",
            label: "Workbook Dry-run",
            icon: ClipboardList,
          },
          { href: "/admin/programs", label: "Program Kerja", icon: Building2 },
          { href: "/admin/liaisons", label: "Liaison", icon: Users },
          { href: "/admin/policies", label: "Kebijakan", icon: ClipboardList },
        ]
      : []),
  ];
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-content">
        Lewati navigasi
      </a>
      <aside
        ref={sidebarRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label="Navigasi workspace"
        className={open ? "sidebar glass-chrome open" : "sidebar glass-chrome"}
      >
        <div className="sidebar-brand">
          <img
            src="/brand/eskalasi-logo.webp"
            width={38}
            height={38}
            alt="Eskalasi"
          />
          <Link href="/requests" className="wordmark">
            GRAFIS<span>.</span>
          </Link>
          <button
            className="icon-button mobile-only"
            aria-label="Tutup navigasi"
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={path === l.href ? "nav-link active" : "nav-link"}
              onClick={() => setOpen(false)}
            >
              <l.icon size={19} />
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <strong>Eskalasi Edition</strong>
          <span className="muted">GenBI Telkom University</span>
        </div>
      </aside>
      {open && (
        <button
          className="nav-backdrop"
          aria-label="Tutup navigasi"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="workspace" inert={open}>
        <header className="topbar glass-chrome">
          <div className="topbar-left">
            <button
              className="icon-button mobile-only"
              aria-label="Buka navigasi"
              onClick={() => setOpen(true)}
              ref={menuRef}
              aria-expanded={open}
            >
              <Menu size={22} />
            </button>
            <span className="muted">Workspace</span>
            <span className="slash">/</span>
            <span>
              {links.find((l) => l.href === path)?.label ?? "Detail request"}
            </span>
          </div>
          <div className="topbar-actions">
            <Link
              className="notification-button icon-button"
              href="/notifications"
              aria-label={`Notifikasi, ${unread} belum dibaca`}
            >
              <Bell size={20} />
              {unread > 0 && (
                <span className="badge-count">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link href="/profile" className="profile-link">
              <span className="avatar">
                {profile.full_name.slice(0, 2).toUpperCase()}
              </span>
              <span className="profile-text">
                <strong>{profile.full_name}</strong>
                <small>
                  {superAdmin
                    ? "Super admin"
                    : staff
                      ? "Admin DCM"
                      : "Requester"}
                </small>
              </span>
            </Link>
            <form action={logout}>
              <button
                title="Keluar"
                aria-label="Keluar"
                className="icon-button"
              >
                <LogOut size={18} />
              </button>
            </form>
          </div>
        </header>
        <main id="workspace-content" tabIndex={-1} className="main-content">
          {demo && (
            <p className="demo-banner">
              Lingkungan uji lokal · akun dan data sintetis
            </p>
          )}
          {children}
        </main>
        <footer className="workspace-footer">
          GRAFIS <span>GenBI Request and Flow Information System</span>
        </footer>
      </div>
      <nav
        className="mobile-bottom-nav glass-chrome"
        aria-label="Navigasi utama"
      >
        {(staff
          ? links.slice(0, 3)
          : [
              { href: "/requests", label: "Request Saya", icon: FileText },
              { href: "/requests/new", label: "Buat", icon: FolderOpen },
              { href: "/calendar", label: "Kalender", icon: CalendarDays },
              { href: "/profile", label: "Profil", icon: Users },
            ]
        ).map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={path === l.href ? "page" : undefined}
          >
            <l.icon size={20} />
            <span>{l.label}</span>
          </Link>
        ))}
        {staff && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Lainnya"
          >
            <Menu size={20} />
            <span>Lainnya</span>
          </button>
        )}
      </nav>
    </div>
  );
}
