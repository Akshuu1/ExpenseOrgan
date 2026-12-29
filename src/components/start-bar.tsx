"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "./ui";

/** On a phone, keeps "Get started" under the thumb whenever no other start button is on screen. */
export function StartBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const eye = new IntersectionObserver((list) => {
      for (const e of list) if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
      setShow(!seen.size);
    });
    document.querySelectorAll("[data-start]").forEach((el) => eye.observe(el));
    return () => eye.disconnect();
  }, []);
  return (
    <div inert={!show} className={cx("fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-out sm:hidden", !show && "translate-y-full")}>
      <Link href="/home" className="btn btn-main min-h-13 w-full text-lg">Get started</Link>
    </div>
  );
}
