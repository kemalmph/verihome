/** "Marketplace" — a booking made on the site's public page (Tahap 3). */
export function MarketplaceBadge({ small = false }: { small?: boolean }) {
  return (
    <span data-marketplace-badge
      className={`inline-flex items-center gap-1 rounded-full bg-brand-soft text-brand-ink border border-brand-light font-semibold ${small ? "text-[10px] px-1.5 py-0" : "text-xs px-2.5 py-1"}`}>
      <span aria-hidden className={`material-symbols-outlined ${small ? "text-[11px]" : "text-sm"}`}>storefront</span>
      Marketplace
    </span>
  );
}
