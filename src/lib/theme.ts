/**
 * Theme constants shared by the pre-paint script in layout.tsx and React.
 */

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "portfolio-theme";

/** Light on first visit, per spec, rather than following prefers-color-scheme. */
export const DEFAULT_THEME: Theme = "light";

/**
 * Applies the stored theme before first paint. Without this the page renders
 * light and then snaps to dark on hydration.
 *
 * A string because it has to run before any bundle loads.
 */
export const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    document.documentElement.setAttribute(
      'data-theme',
      stored === 'dark' || stored === 'light' ? stored : '${DEFAULT_THEME}'
    );
  } catch (e) {
    // localStorage can throw in private browsing.
    document.documentElement.setAttribute('data-theme', '${DEFAULT_THEME}');
  }
})();
`;
