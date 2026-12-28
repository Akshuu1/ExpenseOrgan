import { BookOpen, Car, Clapperboard, HeartPulse, House, Package, Plane, Receipt, ShoppingBag, ShoppingBasket, Sofa, Utensils, Zap, Laptop, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";

const PINK = "bg-pink text-on-pink", SUN = "bg-yellow text-on-yellow", SKY = "bg-sky text-on-sky", INK = "bg-ink text-paper";
const BY_GROUP: Record<string, [LucideIcon, string]> = {
  "shopping-fashion": [ShoppingBag, PINK], "electronics-appliances": [Laptop, INK], "grocery-household": [ShoppingBasket, SUN], "food-dining": [Utensils, PINK], "home-furniture": [Sofa, SKY],
  "transport-vehicles": [Car, SKY], "bills-utilities": [Zap, SUN], "health-personal-care": [HeartPulse, PINK], education: [BookOpen, SKY], travel: [Plane, SKY], "home-living": [House, INK], "entertainment-subscriptions": [Clapperboard, INK], other: [Package, SUN],
};

/** A quick visual cue beside a name. Decoration only: the category is always written out too. */
export function CategoryBadge({ id, small }: { id: string; small?: boolean }) {
  const [Icon, look] = BY_GROUP[id.split("/")[0]] ?? [Receipt, SKY];
  return <span aria-hidden className={cx("grid shrink-0 place-items-center", look, small ? "size-8 rounded-lg" : "size-11 rounded-xl")}><Icon size={small ? 17 : 21} /></span>;
}

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A tear-off calendar leaf. */
export function DateLeaf({ date, late }: { date: string; late?: boolean }) {
  return (
    <span aria-hidden className={cx("w-14 shrink-0 overflow-hidden rounded-xl text-center", late ? "bg-yellow text-on-yellow" : "bg-sky text-on-sky")}>
      <span className="block bg-field py-0.5 text-sm font-semibold text-on-field">{M[Number(date.slice(5, 7)) - 1]}</span>
      <span className="num block py-1 text-2xl leading-tight font-extrabold">{Number(date.slice(8))}</span>
    </span>
  );
}
