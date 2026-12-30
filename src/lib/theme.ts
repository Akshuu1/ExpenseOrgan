/** Light, dark, or whatever the phone is set to. Kept per device, so it is not part of the records or a backup. */
export type Theme = "auto" | "light" | "dark";
const KEY = "ownly-theme";
const BAR = { light: "#f5f5f9", dark: "#171716" }; // the browser's own bar, the same as --canvas

export function currentTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : "auto";
}

export function setTheme(t: Theme) {
  try {
    if (t === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch { /* the browser refuses storage: the choice lasts until the tab is closed */ }
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => { m.content = BAR[t === "auto" ? (m.media.includes("dark") ? "dark" : "light") : t]; });
  window.dispatchEvent(new Event(KEY));
}

export function onTheme(changed: () => void) {
  window.addEventListener(KEY, changed);
  return () => window.removeEventListener(KEY, changed);
}

/**
 * Runs before the first paint, so a dark page never flashes white. It must stand alone: nothing else has loaded yet.
 * It also adds the two tags that colour the browser's bar. If Next made them, it would put its own back on every page change.
 */
export const THEME_SCRIPT = `(function(){var t="";try{t=localStorage.getItem("${KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t="";if(t)document.documentElement.dataset.theme=t;[["light","${BAR.light}"],["dark","${BAR.dark}"]].forEach(function(x){var m=document.createElement("meta");m.name="theme-color";m.media="(prefers-color-scheme: "+x[0]+")";m.content=t?(t==="dark"?"${BAR.dark}":"${BAR.light}"):x[1];document.head.append(m)})})()`;
