"use client";
import { useDB } from "@/lib/store";
import type { Product } from "@/lib/types";
import { ProductArt } from "./art";
import { cx, useFileUrl } from "./ui";

/** The user's own photo, or a drawing of the kind of thing it is. Never a stock picture that might be the wrong model. */
export function ProductPhoto({ product, className }: { product: Product; className?: string }) {
  const db = useDB();
  const doc = db.links.filter((l) => l.entity === "product" && l.entityId === product.id).map((l) => db.docs.find((d) => d.id === l.docId)).find((d) => d?.mime.startsWith("image/") && d.mime !== "image/heic");
  const file = useFileUrl(doc?.id);
  return (
    <span className={cx("grid place-items-center overflow-hidden bg-[#ffcfe0]", className)}>
      {file
        // eslint-disable-next-line @next/next/no-img-element -- a private local file
        ? <img src={file.url} alt="" className="size-full object-cover" />
        : <ProductArt categoryId={product.categoryId} className="w-[72%] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-2" />}
    </span>
  );
}
