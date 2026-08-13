"use client";

/**
 * Reads and switches the colour theme.
 *
 * The theme lives on `<html data-theme>`, written by the blocking script in
 * `layout.tsx` before React runs. That makes it *external* state as far as
 * React is concerned, so it is read with `useSyncExternalStore` rather than
 * copied into `useState` inside an effect: the latter causes a cascading
 * re-render on every mount and can tear during concurrent rendering.
 *
 * Subscribing also gets cross-tab sync for free: changing the theme in one tab
 * updates any other tab through the `storage` event.
 */

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY, type Theme } from "@/lib/theme";

/** Fired locally on theme change; `storage` only fires in *other* tabs. */
const THEME_CHANGE_EVENT = "portfolio-theme-change";

/** Subscribes to theme changes from this tab and from others. */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Reads the theme currently applied to the document. */
function getSnapshot(): Theme {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

/**
 * The theme assumed while server-rendering.
 *
 * Must match the `data-theme` seeded on `<html>` in layout.tsx, or the first
 * client render would disagree with the server's markup.
 */
function getServerSnapshot(): Theme {
  return DEFAULT_THEME;
}

/** Provides the active theme and a toggle. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = useCallback((next: Theme) => {
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private browsing can refuse writes; the theme still applies for this
      // session, it just will not be remembered.
    }
    // `storage` does not fire in the tab that made the change, so tell this
    // tab's subscribers directly.
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(getSnapshot() === "dark" ? "light" : "dark");
  }, [setTheme]);

  return { theme, setTheme, toggleTheme };
}
