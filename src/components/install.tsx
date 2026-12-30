"use client";
import { useState, useSyncExternalStore } from "react";
import { BRAND } from "@/lib/brand";
import { askInstall, installWay, onInstall, type InstallWay } from "@/lib/install";
import { useDB } from "@/lib/store";
import { Dialog, LinkButton, Notice, say } from "./ui";

export const useInstallWay = () => useSyncExternalStore(onInstall, installWay, () => "installed" as InstallWay);

const STEPS: Record<"iphone" | "menu", string[]> = {
  iphone: ["Open this page in Safari.", "Tap the Share button.", "Choose “Add to Home Screen”, then “Add”."],
  menu: ["Open this page in Chrome.", "Open the browser menu, the three dots.", "Choose “Install app” or “Add to Home screen”."],
};

/** Gives the click handler for any "install" button, and the instructions to draw when the browser has no button of its own. */
export function useInstall() {
  const way = useInstallWay();
  const [help, setHelp] = useState(false);
  const db = useDB();
  const start = async () => {
    if (way !== "button") return setHelp(true);
    if (await askInstall()) say(`${BRAND} is on your home screen.`);
  };
  const guide = help && (way === "iphone" || way === "menu") && (
    <Dialog title={`Put ${BRAND} on your phone`} onClose={() => setHelp(false)}>
      <ol className="space-y-3">{STEPS[way].map((s, i) => <li key={s} className="flex items-center gap-3.5"><span className="num grid size-9 shrink-0 place-items-center rounded-full bg-sky font-bold text-on-sky">{i + 1}</span>{s}</li>)}</ol>
      {/* On an iPhone the home screen app has a store of its own, apart from Safari's. */}
      {way === "iphone" && (db.transactions.length + db.products.length > 0) && <div className="mt-5"><Notice>The app on your home screen starts empty. Download a backup here first, then restore it there. <LinkButton look="text" href="/settings#backup" onClick={() => setHelp(false)}>Go to Backup</LinkButton></Notice></div>}
    </Dialog>
  );
  return { way, start, guide };
}
