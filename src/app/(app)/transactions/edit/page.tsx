"use client";
import { useSearchParams } from "next/navigation";
import { RecordForm } from "@/components/record-form";
import { Empty, LinkButton, Page } from "@/components/ui";
import { useDB } from "@/lib/store";

export default function EditTransaction() {
  const db = useDB();
  const id = useSearchParams().get("id");
  const t = db.transactions.find((x) => x.id === id);
  if (!t) return <Page title="Edit"><Empty title="This record is not here" action={<LinkButton href="/transactions">All bills</LinkButton>}>It may have been deleted.</Empty></Page>;
  const items = db.items.filter((i) => i.transactionId === id).sort((a, b) => a.line - b.line);
  return <Page narrow title="Edit record"><RecordForm key={t.id} initial={t} items={items} isNew={false} /></Page>;
}
