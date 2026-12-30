// Every amount in the app is an integer number of paise (₹1 = 100), never a float.

export type TxType = "purchase" | "expense" | "refund" | "credit";
export type PayStatus = "paid" | "partial" | "unpaid";
export type ItemKind = "product" | "consumable" | "food" | "service" | "fee" | "utility" | "other";

export type Category = { id: string; name: string; parentId: string | null; custom?: boolean };

/** One payment towards a bill. The date is "" when nobody recorded it. */
export type Payment = { amount: number; method: string; date: string };

export type Transaction = {
  id: string;
  type: TxType;
  title: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  gstin: string;
  invoiceNo: string;
  categoryId: string;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  charges: number;
  roundOff: number;
  total: number;
  amountPaid: number;
  payStatus: PayStatus;
  payMethod: string; // several are joined, "UPI + Card"
  payments?: Payment[]; // only when paid in parts or with a recorded date: see payments.ts
  dueDate: string;
  period: string; // billing period, as printed on the bill
  notes: string;
  recurringId: string;
  refundOf: string;
  createdAt: string;
  chosenAt?: number; // when the user picked the category by hand: see learned.ts
};

export type Item = {
  id: string;
  transactionId: string;
  line: number;
  description: string;
  kind: ItemKind;
  categoryId: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discount: number;
  tax: number;
  total: number;
  chosenAt?: number; // when the user picked the category by hand
  notOwned?: boolean; // the user does not want this one in Products
};

export type Doc = {
  id: string;
  name: string;
  mime: string;
  size: number;
  hash: string;
  uploadedAt: string;
  status: "review" | "saved"; // review = read, waiting for the user to confirm
  extraction: Extraction | null; // what the reader found; never overwritten by corrections
  replaces?: string; // a saved record being read again; it goes when this one is saved
};

/** One document can support many records, and one record can have many documents. */
export type DocLink = {
  id: string;
  docId: string;
  entity: "transaction" | "product" | "warranty";
  entityId: string;
};

export type Product = {
  id: string;
  name: string;
  brand: string;
  model: string;
  serial: string;
  categoryId: string;
  purchaseDate: string;
  price: number;
  currency?: string; // missing on older ones: see currencyOf
  seller: string;
  transactionId: string;
  itemId: string;
  status: "owned" | "sold" | "disposed";
  notes: string;
  createdAt: string;
};

export type Warranty = {
  id: string;
  productId: string;
  provider: string;
  type: "manufacturer" | "extended" | "seller" | "other";
  start: string;
  end: string;
  coverage: string;
  exclusions: string;
  verified: boolean;
  remindDays: number[];
};

export type Claim = {
  id: string;
  warrantyId: string;
  reference: string;
  date: string;
  description: string;
  status: "pending" | "resolved" | "rejected";
  resolvedOn: string;
};

export type Repair = {
  id: string;
  productId: string;
  transactionId: string; // the cost lives on this transaction, so it is counted once
  date: string;
  provider: string;
  problem: string;
  work: string;
  parts: string;
};

export type Maintenance = {
  id: string;
  productId: string;
  title: string;
  everyMonths: number; // 0 = one time
  nextDue: string; // "" once a one-time task is done
  remindDays: number;
  history: { date: string; note: string; transactionId: string }[];
};

export type Frequency = "weekly" | "monthly" | "quarterly" | "halfyearly" | "yearly" | "custom";

export type Recurring = {
  id: string;
  title: string;
  merchant: string;
  categoryId: string;
  amount: number;
  currency?: string; // missing means the main currency
  frequency: Frequency;
  customDays: number;
  start: string;
  nextDue: string;
  remindDays: number;
  active: boolean;
};

export type Settings = {
  id: "me";
  name: string;
  currency: string;
  onboarded: boolean;
  learning?: boolean; // false: do not learn from my bills
  stepsHidden?: boolean; // the "Try next" list on Home was put away
};

export type Field = "merchant" | "date" | "total" | "invoiceNo" | "tax" | "discount" | "dueDate";
/** labelled = printed next to its label; guess = inferred; missing = not found. */
export type Certainty = "labelled" | "guess" | "missing";

export type ExtractedItem = {
  description: string;
  kind: ItemKind;
  categoryId: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  tax?: number; // already inside the total, on bills that print it on each row
  serial: string;
  warrantyMonths: number;
  check: boolean; // the numbers on this row did not multiply out
};

export type Extraction = {
  engine: "pdf-text" | "ocr" | "none";
  text: string;
  reader?: number; // which version of the reader made this; missing on the first ones
  language?: string; // key of LANGUAGES in words.ts
  currency?: string; // printed on the bill; "" or missing when it does not say
  refund?: boolean; // a credit note or refund slip: money coming back
  corrects?: string; // the invoice number this corrected invoice replaces
  payments?: Payment[]; // how the bill says it was split, when the parts add up to the total
  paid?: number; // an advance already paid, when the bill also prints the balance
  refundFor?: string; // the invoice number it says it refunds
  problem?: string; // what a repair bill says was wrong
  repairWarranty?: { months: number; covers: string }; // a warranty the repair shop gives on its work
  docType: string;
  merchant: string;
  gstin: string;
  invoiceNo: string;
  date: string;
  dayMonth?: string; // "05-31" when the year is cut off or unreadable, so the person picks it
  dueDate: string;
  period: string;
  subtotal: number;
  discount: number;
  tax: number;
  roundOff: number;
  total: number;
  payMethod: string;
  categoryId: string;
  items: ExtractedItem[];
  certainty: Record<Field, Certainty>;
  maybe?: Record<string, string[]>; // for a misread Hindi word: the words the picture may show
  issues: string[];
};
