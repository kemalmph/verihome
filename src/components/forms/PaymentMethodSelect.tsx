"use client";

import { PAYMENT_METHODS } from "@/lib/coworking/payment-methods";

/**
 * The payment method of a payment (20261205090000): only the methods the
 * site accepts, the first of them chosen. Controlled when value/onChange are
 * given, otherwise a plain form field named payment_method.
 */
export function PaymentMethodSelect({
  methods, value, onChange, name = "payment_method", className = "", label = "Metode bayar",
}: {
  methods: string[];
  value?: string;
  onChange?: (v: string) => void;
  name?: string;
  className?: string;
  label?: string | null;
}) {
  const options = PAYMENT_METHODS.filter((m) => methods.includes(m.value));
  const select = (
    <select
      name={name}
      aria-label={label ?? "Metode bayar"}
      {...(value !== undefined ? { value, onChange: (e) => onChange?.(e.target.value) } : { defaultValue: options[0]?.value })}
      className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
    >
      {options.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
    </select>
  );
  if (label === null) return <span className={className}>{select}</span>;
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs font-medium text-ink mb-1">{label}</span>
      {select}
    </label>
  );
}
