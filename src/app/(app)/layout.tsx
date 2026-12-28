import { Suspense } from "react";
import { Shell } from "@/components/shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Suspense: pages read ?id= from the address, which is only known in the browser.
  return <Shell><Suspense>{children}</Suspense></Shell>;
}
