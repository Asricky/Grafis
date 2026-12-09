import type { ReactNode } from "react";
import { Link } from "react-router";
import { useSession } from "../app/session";
import { useScrolled } from "../lib/useScrolled";
import { NotificationBell } from "./Notifications";
import { Avatar, cx } from "./ui";

/**
 * Header for the four tab pages, after the reference: on Home your photo and a greeting; on the
 * other tabs the page title, condensed and uppercase. Round white buttons sit top right, with the
 * bell last, so it is in the same place on a phone and on a laptop. Below 1024px it sticks to the
 * top and frosts once the page scrolls, so the bell and search stay one tap away.
 * `tight` leaves less room under it, for Home, where the first card is the point of the page.
 */
export function TopBar({
  title,
  subtitle,
  action,
  tight,
  className,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  tight?: boolean;
  className?: string;
}) {
  const { me } = useSession();
  const scrolled = useScrolled();
  const name = me.name || me.email;
  const first = name.split(/\s+/)[0] || name;
  return (
    <header
      className={cx(
        "sticky top-0 z-30 -mx-5 -mt-[calc(env(safe-area-inset-top)+16px)] header-fade flex items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-2 sm:-mx-6 sm:px-6",
        "lg:static lg:mx-0 lg:mt-0 lg:min-h-12 lg:px-0 lg:py-0",
        tight ? "mb-3 lg:mb-2" : "mb-4 lg:mb-6",
        className,
      )}
      data-scrolled={scrolled || undefined}
    >
      {title === undefined ? (
        <>
          <Link to="/profile" viewTransition aria-label="Buka akun" title="Akun" className="press shrink-0 rounded-full">
            <Avatar name={name} src={me.avatarUrl} size={44} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-title font-medium text-ink-soft lg:text-h2">
              Halo, <span className="font-semibold text-ink">{first}</span>!
            </h1>
            {me.department && <p className="truncate font-mono text-label text-muted">{me.department}</p>}
          </div>
        </>
      ) : (
        <div className="min-w-0 flex-1">
          <h1 className="title-page truncate">{title}</h1>
          {subtitle && <p className="mt-1 truncate text-meta text-muted">{subtitle}</p>}
        </div>
      )}
      {action}
      <NotificationBell />
    </header>
  );
}
