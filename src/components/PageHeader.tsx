import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft } from "lucide-react";
import { canGoBack } from "../lib/transitions";
import { cx, IconButton } from "./ui";

function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [threshold]);
  return scrolled;
}

/**
 * Title row for inner pages, after the reference detail screen: a round back button,
 * the title, then actions. On phones it sticks to the top and frosts once the page scrolls,
 * so "back" stays one tap away in an installed app that has no browser bar.
 */
export function PageHeader({
  title,
  subtitle,
  back,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: string | true;
  actions?: ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();
  const scrolled = useScrolled();
  return (
    <header
      className={cx(
        "sticky top-0 z-30 -mx-4 -mt-[calc(env(safe-area-inset-top)+16px)] mb-4 flex items-center gap-3 border-b px-4 pt-[calc(env(safe-area-inset-top)+8px)] pb-2 transition-colors duration-200 sm:-mx-6 sm:px-6",
        "lg:static lg:mx-0 lg:mt-0 lg:mb-6 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-filter-none",
        scrolled ? "glass border-line" : "border-transparent",
        className,
      )}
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
  );
}
