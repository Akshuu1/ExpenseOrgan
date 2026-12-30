import { BASE } from "./brand";

/** Link previews and search engines need a full address. Vercel fills this in while building; the fallback is the current site. */
export const SITE = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "keep-karo.vercel.app"}${BASE}`;
