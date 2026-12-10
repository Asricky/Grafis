import type { ReactNode } from "react";
import { Link } from "react-router";
import { useSession } from "../app/session";
import { useScrolled } from "../lib/useScrolled";
import { NotificationBell } from "./Notifications";
import { PageTitle, TopGlow } from "./PageKit";
import { Avatar, cx } from "./ui";

/**
 * Header for the four tab pages, in Home's layout: your photo on the left, round buttons on the
 * right with the bell last, so they sit in the same place on every tab, on a phone and on a laptop.
 * Below 1024px the row sticks to the top and frosts once the page scrolls.
 *
 * With a `title`, the page gets Home's colour field and its title set large and centred under the
 * row (`PageTitle`), with `subtitle`, `lead` and `children` around it. `bare` is Home itself, which
 * draws its own field and greeting. `hideAvatar` drops the photo, for Akun, which shows it large.
 */
export function TopBar({
  title,
  subtitle,
  lead,
  action,
  tight,
  bare,
  hideAvatar,
  className,
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
  tight?: boolean;
  bare?: boolean;
  hideAvatar?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const { me } = useSession();
  const scrolled = useScrolled();
  const name = me.name || me.email;
  const first = name.split(/\s+/)[0] || name;
  const onField = bare || title !== undefined;
  const row = (
    <header
      className={cx(
        "sticky top-0 z-30 -mx-5 -mt-[calc(env(safe-area-inset-top)+16px)] header-fade flex items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-2 sm:-mx-6 sm:px-6",
        // On the colour field the row sits inside the rounded panel from 1024px, in line with the page under it.
        onField ? "lg:static lg:mx-0 lg:mt-0 lg:min-h-12 lg:px-0 lg:pt-5 lg:pb-0" : "lg:static lg:mx-0 lg:mt-0 lg:min-h-12 lg:px-0 lg:py-0",
        tight ? "mb-3 lg:mb-2" : onField ? "mb-1 lg:mb-2" : "mb-4 lg:mb-6",
        className,
      )}
      data-scrolled={scrolled || undefined}
    >
      {!hideAvatar && (
        <Link to="/profile" viewTransition aria-label="Buka akun" title="Akun" className="press shrink-0 rounded-full">
          <Avatar name={name} src={me.avatarUrl} size={44} />
        </Link>
      )}
      {onField ? (
        <div className="flex-1" />
      ) : (
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-title font-medium text-ink-soft lg:text-h2">
            Halo, <span className="font-semibold text-ink">{first}</span>!
          </h1>
          {me.department && <p className="truncate font-mono text-label text-muted">{me.department}</p>}
        </div>
      )}
      {action}
      <NotificationBell />
    </header>
  );
  if (title === undefined) return row;
  return (
    <>
      <TopGlow size="tab" />
      {row}
      <PageTitle title={title} subtitle={subtitle} lead={lead}>
        {children}
      </PageTitle>
    </>
  );
}
