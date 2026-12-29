import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

/** Only the front page. The screens behind it are empty until someone adds their own records. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE}/` }];
}
