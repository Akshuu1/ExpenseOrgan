import { BookOpen, Car, Clapperboard, HeartPulse, House, Package, Plane, Receipt, ShoppingBag, ShoppingBasket, Sofa, Utensils, Zap, Laptop, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";

const ROSE = "bg-rose text-on-rose", SUN = "bg-sun text-on-sun", SKY = "bg-sky text-on-sky", MINT = "bg-mint text-on-mint", LILAC = "bg-lilac text-on-lilac";
const BY_GROUP: Record<string, [LucideIcon, string]> = {
  "shopping-fashion": [ShoppingBag, ROSE], "electronics-appliances": [Laptop, LILAC], "grocery-household": [ShoppingBasket, MINT], "food-dining": [Utensils, SUN], "home-furniture": [Sofa, LILAC],
  "transport-vehicles": [Car, SKY], "bills-utilities": [Zap, SUN], "health-personal-care": [HeartPulse, ROSE], education: [BookOpen, SKY], travel: [Plane, MINT], "home-living": [House, SKY], "entertainment-subscriptions": [Clapperboard, LILAC], other: [Package, SUN],
};

/** The icon and tint that stand for a category group. */
export const categoryLook = (id: string) => BY_GROUP[id.split("/")[0]] ?? [Receipt, SKY];

/** A quick visual cue beside a name. Decoration only: the category is always written out too. */
export function CategoryBadge({ id, small }: { id: string; small?: boolean }) {
  const [Icon, look] = categoryLook(id);
  return <span aria-hidden className={cx("grid shrink-0 place-items-center", look, small ? "size-8 rounded-lg" : "size-11 rounded-xl")}><Icon size={small ? 17 : 21} /></span>;
}

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A tear-off calendar leaf. */
export function DateLeaf({ date, late }: { date: string; late?: boolean }) {
  return (
    <span aria-hidden className={cx("w-14 shrink-0 overflow-hidden rounded-xl text-center", late ? "bg-rose text-red dark:text-on-rose" : "bg-sky text-on-sky")}>
      <span className="block pt-1.5 text-sm leading-tight font-semibold">{M[Number(date.slice(5, 7)) - 1]}</span>
      <span className="num block pb-1.5 text-2xl leading-tight font-extrabold">{Number(date.slice(8))}</span>
    </span>
  );
}
