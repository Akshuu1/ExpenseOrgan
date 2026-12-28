"use client";
import { AirVent, Armchair, Bike, Camera, Headphones, Laptop, Package, Refrigerator, Shirt, Smartphone, Tablet, Tv, WashingMachine, Microwave, type LucideIcon } from "lucide-react";
import { useDB } from "@/lib/store";
import type { Product } from "@/lib/types";
import { cx, useFileUrl } from "./ui";

const ICONS: [string, LucideIcon][] = [["refrigerators", Refrigerator], ["laptops", Laptop], ["smartphones", Smartphone], ["tablets", Tablet], ["televisions", Tv], ["washing", WashingMachine], ["air-cond", AirVent], ["cameras", Camera], ["headphones", Headphones], ["kitchen", Microwave], ["furniture", Armchair], ["vehicle", Bike], ["fashion", Shirt]];

/** The user's own photo, or a plain symbol. Never a stock picture that might be the wrong model. */
export function ProductPhoto({ product, className }: { product: Product; className?: string }) {
  const db = useDB();
  const doc = db.links.filter((l) => l.entity === "product" && l.entityId === product.id).map((l) => db.docs.find((d) => d.id === l.docId)).find((d) => d?.mime.startsWith("image/"));
  const file = useFileUrl(doc?.id);
  const Icon = ICONS.find(([k]) => product.categoryId.includes(k))?.[1] ?? Package;
  return (
    <span className={cx("grid place-items-center overflow-hidden bg-pink text-on-pink", className)}>
      {file
        // eslint-disable-next-line @next/next/no-img-element -- a private local file
        ? <img src={file.url} alt="" className="size-full object-cover" />
        : <Icon size={72} strokeWidth={1.25} aria-hidden />}
    </span>
  );
}
