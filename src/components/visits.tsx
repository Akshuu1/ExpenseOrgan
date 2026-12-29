"use client";
import { useEffect } from "react";
import { SITE } from "@/lib/site";

type Visit = { type: string; url: string };
type Queue = { va?: (...args: unknown[]) => void; vaq?: unknown[][] };

/**
 * Counts page visits with Vercel Web Analytics, so we know how many people use the app. It sets no cookie.
 * Only the name of the page goes out: record numbers and searches in the address are cut off first.
 */
export function Visits() {
  useEffect(() => {
    const w = window as Window & Queue;
    const no = navigator as Navigator & { globalPrivacyControl?: boolean };
    // Not on a test machine, not for a robot, and not for someone who asked their browser for no tracking.
    if (location.origin !== new URL(SITE).origin || no.webdriver || no.globalPrivacyControl || no.doNotTrack === "1" || w.va) return;
    w.va = (...args) => { (w.vaq ??= []).push(args); };
    w.va("beforeSend", (v: Visit) => ({ ...v, url: v.url.split(/[?#]/)[0] }));
    const script = document.createElement("script");
    script.src = "/_vercel/insights/script.js";
    script.defer = true;
    document.head.append(script);
  }, []);
  return null;
}
