/**
 * Payment methods (20261205090000). Mirrors sites_payment_methods_check and
 * the *_method_check constraints on every payment table — change both
 * together. Every method still debits `cash` in the ledger; the method is
 * what the money came in as, for reconciliation, not a separate account.
 *
 * Staff no longer pick a method: they pick a payment channel
 * (payment-channels.ts, 20261215090000), and the channel's method is copied.
 */
export const PAYMENT_METHODS = [
  { value: "cash",     label: "Tunai" },
  { value: "transfer", label: "Transfer bank" },
  { value: "qris",     label: "QRIS" },
  { value: "card",     label: "Kartu debit/kredit" },
  { value: "ewallet",  label: "E-wallet" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export const ALL_PAYMENT_METHODS: PaymentMethod[] = PAYMENT_METHODS.map((m) => m.value);

export function paymentMethodLabel(v: string | null | undefined): string {
  if (!v || v === "unrecorded") return "Tidak dicatat";
  return PAYMENT_METHODS.find((m) => m.value === v)?.label ?? v;
}

export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return typeof v === "string" && (ALL_PAYMENT_METHODS as string[]).includes(v);
}
