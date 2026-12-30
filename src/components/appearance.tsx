"use client";
import { Moon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { currentTheme, onTheme, setTheme, type Theme } from "@/lib/theme";
import { Line } from "./setting-rows";
import { Tabs } from "./ui";

export function Appearance() {
  const theme = useSyncExternalStore(onTheme, currentTheme, () => "auto" as Theme);
  return (
    <div className="flex min-h-18 flex-wrap items-center gap-x-3.5 gap-y-2 py-3">
      <span className="flex min-w-44 flex-1 items-center gap-3.5"><Line icon={Moon} title="Appearance" note={theme === "auto" ? "Same as your device" : theme === "dark" ? "Always dark" : "Always light"} /></span>
      <div className="max-sm:ml-13.5"><Tabs small label="Appearance" value={theme} onChange={setTheme} options={[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]} /></div>
    </div>
  );
}
