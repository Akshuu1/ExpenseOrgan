import type { Metadata, Viewport } from "next";
import { BASE, BRAND } from "@/lib/brand";
import "./globals.css";

// Link previews need a full address. Vercel fills this in while building; the fallback is the current site.
const SITE = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "ownly-gold.vercel.app"}`;
const preview = { url: `${SITE}${BASE}/preview.png`, width: 1200, height: 630, alt: "A bill, the fridge it paid for, and a reminder that the warranty is ending" };

export const metadata: Metadata = {
  title: { default: `${BRAND}: every bill, purchase and warranty in one place`, template: `%s | ${BRAND}` },
  description: "Snap a bill, check what was read, and keep your spending, warranties and repairs organised. Works offline, and your bills stay on your device.",
  openGraph: { type: "website", siteName: BRAND, locale: "en_IN", images: [preview] },
  twitter: { card: "summary_large_image", images: [preview] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2336d9" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
