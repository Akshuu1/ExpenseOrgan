import type { NextConfig } from "next";

// The app has no server code, so it builds to plain files that any static host can serve.
// GitHub Pages serves it from /<repo-name>, so the workflow passes that in as the base path.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "",
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
