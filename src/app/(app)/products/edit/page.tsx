"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Files } from "@/components/record-form";
import { Amount, Area, Button, CategoryPick, Check, Page, Pick, say, Text, useBusy } from "@/components/ui";
import { addDays, addMonths, today } from "@/lib/dates";
import { blankTransaction } from "@/lib/import";
import { attachOps } from "@/lib/intake";
import { toInput, toPaise } from "@/lib/money";
import { currencyOf, commit, newId, settingsOf, useDB, type Op } from "@/lib/store";
import type { Product } from "@/lib/types";

export default function EditProduct() {
  const id = useSearchParams().get("id");
  const p = useDB().products.find((x) => x.id === id);
  return <Page narrow title={p ? "Edit product" : "Add a product"}><ProductForm key={id} p={p} /></Page>;
}

function ProductForm({ p }: { p?: Product }) {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const [f, setF] = useState(() => ({ name: p?.name ?? "", brand: p?.brand ?? "", model: p?.model ?? "", serial: p?.serial ?? "", categoryId: p?.categoryId ?? "", purchaseDate: p?.purchaseDate ?? today(), seller: p?.seller ?? "", status: p?.status ?? "owned", notes: p?.notes ?? "" }));
  const [price, setPrice] = useState(toInput(p?.price ?? 0));
  const [months, setMonths] = useState("");
  const [spend, setSpend] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [tried, setTried] = useState(false);
  const up = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const paise = price.trim() ? toPaise(price) : 0;
  const err = { name: f.name.trim() ? "" : "Give it a name.", price: Number.isNaN(paise) || paise < 0 ? "Use numbers only." : "" };

  const currency = p ? currencyOf(db, p) : settingsOf(db).currency;

  const save = () => run(async () => {
    setTried(true);
    if (err.name || err.price) return say("A few things need fixing first.");
    const id = p?.id ?? newId();
    const ops: Op[] = [];
    let transactionId = p?.transactionId ?? "", itemId = p?.itemId ?? "";
    const categoryId = f.categoryId || "other/miscellaneous";
    if (!p && spend && paise > 0) {
      transactionId = newId();
      itemId = newId();
      ops.push({ table: "transactions", put: { ...blankTransaction(settingsOf(db).currency), id: transactionId, type: "purchase", title: f.name.trim(), merchant: f.seller.trim(), date: f.purchaseDate || today(), categoryId, subtotal: paise, total: paise, amountPaid: paise } });
      ops.push({ table: "items", put: { id: itemId, transactionId, line: 1, description: f.name.trim(), kind: "product", categoryId, qty: 1, unit: "", unitPrice: paise, discount: 0, tax: 0, total: paise } });
    }
    ops.push({ table: "products", put: { ...f, name: f.name.trim(), categoryId, id, price: paise, currency, transactionId, itemId, status: f.status as Product["status"], createdAt: p?.createdAt ?? new Date().toISOString() } });
    if (!p && Number(months) > 0 && f.purchaseDate) ops.push({ table: "warranties", put: { id: newId(), productId: id, provider: f.brand || f.seller, type: "manufacturer", start: f.purchaseDate, end: addDays(addMonths(f.purchaseDate, Number(months)), -1), coverage: "", exclusions: "", verified: false, remindDays: [30, 7, 0] } });
    ops.push(...(await attachOps(files, "product", id)));
    say(p ? "Changes saved" : "Product added", await commit(ops));
    router.replace(`/products/view?id=${id}`);
  });

  return (
    <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Text wrap="sm:col-span-2" label="Product name" value={f.name} onChange={up("name")} error={tried ? err.name : ""} placeholder="Washing machine 7kg" />
      <Text label="Brand" value={f.brand} onChange={up("brand")} />
      <Text label="Model" value={f.model} onChange={up("model")} />
      <CategoryPick value={f.categoryId} onChange={up("categoryId")} />
      <Text label="Serial number" value={f.serial} onChange={up("serial")} />
      <Text label="Bought on" type="date" value={f.purchaseDate} onChange={up("purchaseDate")} />
      <Text label="Bought from" value={f.seller} onChange={up("seller")} />
      <Amount currency={currency} label="Price" value={price} onChange={setPrice} error={tried ? err.price : ""} />
      {!p && <Text label="Warranty, in months" inputMode="numeric" value={months} onChange={(v) => setMonths(v.replace(/\D/g, "").slice(0, 3))} hint="Leave empty if there is none." />}
      {p && <Pick label="Status" value={f.status} onChange={up("status")} options={[["owned", "I own it"], ["sold", "Sold"], ["disposed", "Thrown away or given away"]]} hint="Reminders stop once you no longer own it." />}
      <Area wrap="sm:col-span-2" label="Notes" value={f.notes} onChange={up("notes")} />
      {!p && paise > 0 && <div className="sm:col-span-2"><Check label="Also add the price to my spending" checked={spend} onChange={setSpend} /></div>}
      <div className="sm:col-span-2"><Files files={files} onChange={setFiles} label="Add a photo, bill or manual" /></div>
      <div className="mt-2 flex gap-2 sm:col-span-2"><Button look="main" type="submit" disabled={busy}>{busy ? "Saving" : p ? "Save changes" : "Add product"}</Button><Button onClick={() => router.back()}>Cancel</Button></div>
    </form>
  );
}
