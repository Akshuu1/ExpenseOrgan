import type { Metadata, Viewport } from "next";
import { Visits } from "@/components/visits";
import { BRAND } from "@/lib/brand";
import { THEME_SCRIPT } from "@/lib/theme";
import { SITE } from "@/lib/site";
import "./globals.css";

const preview = { url: `${SITE}/preview.png`, width: 1200, height: 630, alt: "A paper bill beside the app that keeps it" };

export const metadata: Metadata = {
  title: { default: `${BRAND}: every bill, purchase and warranty in one place`, template: `%s | ${BRAND}` },
  description: "Snap a bill, check what was read, and keep your spending, warranties and repairs organised. Works offline, and your bills stay on your device.",
  openGraph: { type: "website", siteName: BRAND, locale: "en_IN", images: [preview] },
  twitter: { card: "summary_large_image", images: [preview] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />{children}<Visits /></body>
    </html>
  );
}
