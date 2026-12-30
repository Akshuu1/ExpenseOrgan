/** Putting the app on a phone's home screen. Chrome and Edge can ask for it with a button; Safari only lets people do it by hand. */
type InstallEvent = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
export type InstallWay = "installed" | "button" | "iphone" | "menu";

const CHANGED = "install-changed";
let offer: InstallEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as InstallEvent; window.dispatchEvent(new Event(CHANGED)); });
  window.addEventListener("appinstalled", () => { offer = null; window.dispatchEvent(new Event(CHANGED)); });
}

export function installWay(): InstallWay {
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "installed";
  if (offer) return "button";
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iphone" : "menu";
}

export function onInstall(changed: () => void) {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
}

/** True when the person said yes. The browser lets each offer be used only once. */
export async function askInstall() {
  const e = offer;
  offer = null;
  window.dispatchEvent(new Event(CHANGED));
  return (await e?.prompt())?.outcome === "accepted";
}
