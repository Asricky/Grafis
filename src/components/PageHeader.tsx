import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft } from "lucide-react";
import { canGoBack } from "../lib/transitions";
import { useScrolled } from "../lib/useScrolled";
import { TopGlow } from "./PageKit";
import { cx, IconButton } from "./ui";

/**
 * Title row for inner pages, after the reference detail screen: a round back button,
 * the title, then actions, on Home's colour field. On phones it sticks to the top and frosts once
 * the page scrolls, so "back" stays one tap away in an installed app that has no browser bar.
 */
export function PageHeader({ title, subtitle, back, actions, className }: { title: ReactNode; subtitle?: ReactNode; back?: string | true; actions?: ReactNode; className?: string }) {
  const navigate = useNavigate();
  const scrolled = useScrolled();
  return (
    <>
      <TopGlow />
      <header
        className={cx(
          "sticky top-0 z-30 -mx-5 -mt-[calc(env(safe-area-inset-top)+16px)] header-fade mb-5 flex items-center gap-3 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-2 sm:-mx-6 sm:px-6",
          // From 1024px the row sits inside the colour field's rounded panel.
          "lg:static lg:mx-0 lg:mt-0 lg:mb-8 lg:px-0 lg:pt-5 lg:pb-0",
          className,
        )}
        data-scrolled={scrolled || undefined}
      >
        {back && (
          <IconButton
            label="Kembali"
            variant="glass"
            onClick={() => {
              if (back === true || canGoBack()) navigate(-1);
              else navigate(back, { viewTransition: true });
            }}
          >
            <ChevronLeft className="size-5" />
          </IconButton>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[26px] leading-8 font-semibold uppercase lg:text-[34px] lg:leading-10">{title}</h1>
          {subtitle && <p className="truncate text-meta text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
    </>
  );
}
