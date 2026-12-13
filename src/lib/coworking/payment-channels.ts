/**
 * Payment channels (20261215090000): where a site's money comes in — a bank
 * account, the cash drawer, a static QRIS, an EDC. Made by the operator; each
 * manual channel has one method (payment-methods.ts), copied onto every
 * payment recorded against it. Safe for client components.
 */
import { paymentMethodLabel } from "@/lib/coworking/payment-methods";

/** A channel as a payment form offers it: active and manual only. */
export interface PaymentChannelOption {
  id: string;
  label: string;
  method: string;
}

/** A channel as the settings panel shows it. */
export interface PaymentChannel extends PaymentChannelOption {
  kind: "manual" | "cosystem";
  bank_name: string | null;
  account_number: string | null;
  account_holder: string | null;
  instructions: string | null;
  show_on_invoice: boolean;
  /** A member may send proof of a payment through it (20261230090000). */
  accepts_proof: boolean;
  is_active: boolean;
  sort_order: number;
}

/** What to call the channel a payment came through: its name, else its method. */
export function paymentChannelText(label: string | null | undefined, method: string | null | undefined): string {
  return label?.trim() ? label : paymentMethodLabel(method);
}

/** The readable message for the database's refusal. */
export function explainPaymentChannelError(message: string): string | null {
  if (/payment_channel_not_accepted/.test(message)) {
    return "Kanal pembayaran ini tidak aktif atau bukan milik site ini. Pilih kanal lain, atau atur di Back office → Payment Methods.";
  }
  return null;
}
