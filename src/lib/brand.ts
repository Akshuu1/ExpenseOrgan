// Change the name here and it changes everywhere people can see it (public/preview.png is a picture, so remake that too).
// The app was first called Ownly. The database, caches and backup files still use "ownly" inside:
// renaming those would hide the bills people already saved, and old backups would no longer open.
export const BRAND = "KeepKaro";

/** "" at the root of a domain, "/repo-name" on GitHub Pages. */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH?.trim() ?? "";

/** The address shown on the privacy page. Leave it empty to show no contact line. */
export const CONTACT: string = "akshatag.official14@gmail.com";
