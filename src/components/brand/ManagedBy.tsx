import { Logo } from "./Logo";

/**
 * A quiet credit on pages a site's own visitors see (the signup form, its QR
 * poster): the site is the brand there, Cosystem only runs it.
 */
export function ManagedBy({ className = "" }: { className?: string }) {
  return (
    <p className={`inline-flex items-center gap-1.5 text-[11px] text-ink-3 ${className}`} data-managed-by>
      <span>Managed by</span>
      <Logo height={13} className="opacity-70" />
    </p>
  );
}
