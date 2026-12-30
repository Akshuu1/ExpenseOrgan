"use client";
import { Check } from "lucide-react";
import { useSyncExternalStore } from "react";
import { currentTheme, onTheme, setTheme, type Theme } from "@/lib/theme";
import { cx, Section } from "./ui";

const CHOICES: [Theme, string, string][] = [["auto", "Auto", "Like your device"], ["light", "Light", "White paper"], ["dark", "Dark", "Easy at night"]];

/** A tiny drawing of the app in one theme. Its colours are fixed, because it shows a theme that may not be the one in use. */
function Mini({ dark, className }: { dark?: boolean; className?: string }) {
  const [page, sheet, text] = dark ? ["bg-[#171716]", "bg-[#242423]", "bg-[#f3f2ee]"] : ["bg-[#f5f5f9]", "bg-[#fff]", "bg-[#14152b]"];
  return (
    <span className={cx("absolute inset-0 block px-3 pt-3", page, className)}>
      <span className={cx("block h-2 w-10 rounded-full", text)} />
      <span className="mt-2 flex gap-1.5"><span className="h-6 flex-1 rounded-md bg-[#3549e8]" /><span className="h-6 flex-1 rounded-md bg-[#ffe55c]" /></span>
      <span className={cx("mt-1.5 block h-10 rounded-md p-1.5", sheet)}><span className={cx("block h-1.5 w-3/4 rounded-full opacity-60", text)} /><span className={cx("mt-1.5 block h-1.5 w-1/2 rounded-full opacity-30", text)} /></span>
    </span>
  );
}

export function Appearance() {
  const theme = useSyncExternalStore(onTheme, currentTheme, () => "auto" as Theme);
  return (
    <Section card title="Appearance">
      <div role="group" aria-label="Appearance" className="grid grid-cols-3 gap-3 sm:gap-4">
        {CHOICES.map(([id, name, note]) => (
          <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)} className="group self-start rounded-2xl text-left">
            <span aria-hidden className={cx("relative block h-22 overflow-hidden rounded-2xl border border-line outline-2 outline-offset-2", theme === id ? "outline-ink" : "outline-transparent group-hover:outline-edge")}>
              <Mini dark={id === "dark"} />
              {id === "auto" && <Mini dark className="[clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]" />}
            </span>
            <span className="mt-2.5 flex items-center gap-1.5 font-semibold">{name}{theme === id && <Check size={17} strokeWidth={3} aria-hidden />}</span>
            <span className="block text-sm text-soft">{note}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}
