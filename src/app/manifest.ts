import type { MetadataRoute } from "next";
import { BASE, BRAND } from "@/lib/brand";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND,
    short_name: BRAND,
    description: "Bills, spending, warranties and repairs in one place.",
    start_url: `${BASE}/home/`,
    display: "standalone",
    background_color: "#f5f5f9",
    theme_color: "#f5f5f9",
    icons: [
      { src: `${BASE}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BASE}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Puts the app in Android's share menu: open a bill in WhatsApp, Share, done.
    share_target: {
      action: `${BASE}/share/`,
      method: "post",
      enctype: "multipart/form-data",
      params: { files: [{ name: "bills", accept: ["application/pdf", "image/*"] }] },
    },
  };
}
