import type { Payment, Transaction } from "./types";

// A bill can be paid in parts: ₹30,000 by UPI today, the rest by card next week. The list of payments is
// the truth. How much is paid, the status and the method shown in lists are always worked out from it.

export const METHODS = ["UPI", "Card", "Cash", "Net banking", "Wallet", "Cheque"];

export const sumOf = (list: Pick<Payment, "amount">[]) => list.reduce((a, p) => a + p.amount, 0);

/** Every payment on a bill. Older or simple records have no list, only one amount and one method. */
export function paymentsOf(t: Transaction): Payment[] {
  if (t.payments?.length) return t.payments;
  if (t.amountPaid <= 0) return [];
  // Nobody wrote down when a part payment was made, so do not pretend to know.
  return [{ amount: t.amountPaid, method: t.payMethod, date: t.payStatus === "partial" ? "" : t.date }];
}

/** Payments worth carrying to a new version of a bill: ones the user recorded, not a plain "Paid". */
export const recordedPayments = (t: Transaction): Payment[] | undefined => t.payments ?? (t.payStatus === "partial" ? paymentsOf(t) : undefined);

/** The same bill with these payments, and everything that follows from them. */
export function withPayments(t: Transaction, list: Payment[]): Transaction {
  const payments = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const amountPaid = sumOf(payments);
  return {
    ...t, payments, amountPaid,
    payStatus: amountPaid <= 0 ? "unpaid" : amountPaid < t.total ? "partial" : "paid",
    payMethod: [...new Set(payments.map((p) => p.method).filter(Boolean))].join(" + "),
  };
}

/** What each method paid. The parts always add up to the bill, with anything still owed as its own part. */
export function byPart(t: Transaction): { method: string; amount: number; unpaid?: boolean }[] {
  let left = t.total;
  const parts = paymentsOf(t).map((p) => {
    const amount = Math.min(left, p.amount);
    left -= amount;
    return { method: p.method, amount };
  }).filter((p) => p.amount > 0);
  return left > 0 ? [...parts, { method: "", amount: left, unpaid: true }] : parts;
}
