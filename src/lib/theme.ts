import { useLayoutEffect, useSyncExternalStore } from "react";

/** Night is the black theme from the references and the default; day is the original light theme. */
export type Theme = "night" | "day";

// Keep the key and the bar colours in step with public/theme-boot.js, which runs before the app.
const THEME_KEY = "dcm.theme";
const BAR: Record<Theme, string> = { night: "#183f31", day: "#f4f7fa" };
const listeners = new Set<() => void>();
let forced = 0;

export function storedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "day" ? "day" : "night";
  } catch {
    return "night";
  }
}

/** Puts a theme on <html>, the browser canvas and the phone's status bar. */
export function paintTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("theme-night", theme === "night");
  root.style.colorScheme = theme === "night" ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = BAR[theme];
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage turned off: the choice holds until the page reloads.
  }
  if (!forced) paintTheme(theme);
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    storedTheme,
    () => "night",
  );
}

/**
 * Sign-in screens are always night, whatever the user picked. A layout effect runs before
 * paint, so the other theme never flashes in between; leaving puts the user's choice back.
 */
export function useNightTheme() {
  useLayoutEffect(() => {
    forced += 1;
    paintTheme("night");
    return () => {
      forced -= 1;
      if (!forced) paintTheme(storedTheme());
    };
  }, []);
}

// Whether this browser was signed out last time. The session cookie is httpOnly, so the
// loading screen reads this hint to pick the sign-in look before the server answers.
const AUTH_HINT = "dcm.auth";

export function rememberSignedIn(signedIn: boolean) {
  try {
    localStorage.setItem(AUTH_HINT, signedIn ? "in" : "out");
  } catch {
    // Private mode or storage turned off: the loading screen falls back to the app look.
  }
}

export function wasSignedOut(): boolean {
  try {
    return localStorage.getItem(AUTH_HINT) === "out";
  } catch {
    return false;
  }
}
