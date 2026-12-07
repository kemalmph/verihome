"use client";

import type { PaymentChannelOption } from "@/lib/coworking/payment-channels";

/**
 * The payment channel of a payment (20261215090000): the site's active
 * manual channels, in its order, the first chosen. Controlled when
 * value/onChange are given, otherwise a plain form field named
 * payment_channel_id. With no channel at all it says where to make one.
 */
export function PaymentChannelSelect({
  channels, value, onChange, name = "payment_channel_id", className = "", label = "Kanal pembayaran",
}: {
  channels: PaymentChannelOption[];
  value?: string;
  onChange?: (v: string) => void;
  name?: string;
  className?: string;
  label?: string | null;
}) {
  const select = channels.length === 0 ? (
    <span className="block text-xs text-ink-3" data-no-payment-channel>
      Belum ada kanal pembayaran aktif. Atur di Dashboard site → Kanal pembayaran.
    </span>
  ) : (
    <select
      name={name}
      aria-label={label ?? "Kanal pembayaran"}
      {...(value !== undefined ? { value, onChange: (e) => onChange?.(e.target.value) } : { defaultValue: channels[0]?.id })}
      className="w-full border border-line-strong rounded-lg px-3 py-2 text-sm text-ink bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
    >
      {channels.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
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
