import { existsSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

const { build = "", engine = "" } = existsSync("public/version.json") ? JSON.parse(readFileSync("public/version.json", "utf8")) : {};

// The app has no server code, so it builds to plain files that any static host can serve.
// GitHub Pages serves it from /<repo-name>, so the workflow passes that in as the base path.
const nextConfig: NextConfig = {
  output: "export",
  env: { NEXT_PUBLIC_BUILD: build, NEXT_PUBLIC_ENGINE: engine },
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "",
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
