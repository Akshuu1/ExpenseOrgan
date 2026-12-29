/** What one narrow slice of the picture may show: each likely letter, and how likely. "" is "nothing here". */
export type Slice = Record<string, number>;
/** A chance smaller than this is not worth keeping. */
export const UNLIKELY = 1e-4;
