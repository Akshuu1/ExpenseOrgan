import type { Metadata, Viewport } from "next";
import { BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${BRAND}: every bill, purchase and warranty in one place`, template: `%s | ${BRAND}` },
  description: "Snap a bill, check what was read, and keep your spending, warranties and repairs organised. Works offline, and your bills stay on your device.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2336d9" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
