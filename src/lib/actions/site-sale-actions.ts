"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { explainFolioError } from "@/lib/actions/folio-actions";
import { explainDiscountError, readManualDiscount, resolveDiscounts } from "@/lib/coworking/discounts";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";
import { looksLikeUuid } from "@/lib/coworking/resolve";

/**
 * Walk-in sales (20261201230000): goods and services sold at the front
 * office without a booking.
 *
 *   createSiteSale      front office (site.reservations). Unpaid.
 *   voidSiteSale        front office or finance, while unpaid only.
 *   settleSiteSale      finance (site.billing): settle_site_sale_payment posts
 *                       cash / revenue_sales once, in one transaction.
 *   listSiteSales       either of them.
 *
 * Every price comes from the catalog row in the database, never from the
 * form: the form sends item ids and quantities. A catalog item belongs to
 * this site or to every site (site_id null); anything else is refused.
 */

export interface SaleLine {
  id: string;
  name: string;
  unit: string;
  qty: number;
  sell_price: number;
  /** 0 unless the viewer may see cost prices (site.catalog, site.revenue). */
  cost_price: number;
}

export interface SaleRow {
  id: string;
  sale_code: string;
  buyer: string;
  site_member_id: string | null;
  total: number;
  /** Taken off the lines (20261205090000); total is already net of it. */
  discount_amount: number;
  discount_note: string | null;
  payment_method: string | null;
  /** charged: on a member folio (20261202090000), paid through it. */
  status: "unpaid" | "charged" | "paid" | "void";
  notes: string | null;
  created_at: string;
  paid_at: string | null;
  void_reason: string | null;
  lines: SaleLine[];
}

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};

const used = new Set<string>();
/** PJ-YYYYMMDD-XXXX (penjualan). The UNIQUE key is the real guard. */
function newSaleCode(): string {
  for (;;) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).replace(/-/g, "");
    const code = `PJ-${day}-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "0")}`;
    if (!used.has(code)) { used.add(code); return code; }
  }
}

async function slugOf(siteId: string) {
  const { data } = await createAdminClient().from("sites").select("slug").eq("id", siteId).maybeSingle();
  return (data?.slug as string | undefined) ?? siteId;
}

async function refresh(siteId: string) {
  const slug = await slugOf(siteId);
  revalidatePath(`/site/${slug}/front-office`);
  revalidatePath(`/site/${slug}/finance`);
}

/**
 * Record a sale. Form fields: buyer_name, site_member_id (optional), notes,
 * and lines as JSON: [{ "item_id": "…", "qty": 2 }, { "bundle_id": "…", "qty": 1 }, …].
 * A bundle (20261201235000) is one line at the bundle's price; only a bundle
 * without a unit is sold here — one with a unit is a booking.
 *
 * folio = "member" | "group" (20261202090000) puts the sale on the member's
 * folio, or their group's: charge_sale_to_folio posts it at once
 * (receivable / revenue_sales) and the sale becomes 'charged'. Over the
 * credit limit, nothing is kept.
 */
export async function createSiteSale(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.reservations");
    const admin = createAdminClient();

    let raw: unknown;
    try { raw = JSON.parse(String(fd.get("lines") ?? "[]")); } catch { return { error: "Isi penjualan tidak terbaca." }; }
    if (!Array.isArray(raw)) return { error: "Isi penjualan tidak terbaca." };
    const wanted = new Map<string, number>();
    const wantedBundles = new Map<string, number>();
    for (const l of raw) {
      const itemId = String((l as { item_id?: unknown })?.item_id ?? "");
      const bundleId = String((l as { bundle_id?: unknown })?.bundle_id ?? "");
      const qty = Number((l as { qty?: unknown })?.qty);
      if (!itemId && !bundleId) continue;
      if (!Number.isFinite(qty) || qty <= 0 || qty > 10000 || Math.round(qty * 100) !== qty * 100) {
        return { error: "Jumlah tiap item harus lebih dari 0." };
      }
      if (bundleId) wantedBundles.set(bundleId, (wantedBundles.get(bundleId) ?? 0) + qty);
      else wanted.set(itemId, (wanted.get(itemId) ?? 0) + qty);
    }
    if (wanted.size === 0 && wantedBundles.size === 0) return { error: "Tambahkan minimal satu item." };

    const { data: items } = wanted.size
      ? await admin.from("items").select("id, site_id, name, unit, sell_price, cost_price, status").in("id", [...wanted.keys()])
      : { data: [] };
    const byId = new Map((items ?? []).map((i) => [i.id as string, i]));
    for (const id of wanted.keys()) {
      const i = byId.get(id);
      // Another site's item reads the same as no item at all.
      if (!i || (i.site_id !== null && i.site_id !== siteId) || i.status !== "active") {
        return { error: "Not found." };
      }
    }

    // Bundles: this site's, active, without a unit. Cost is the items' cost
    // plus extra_cost (amenity costs and extra lines, 20261206090000).
    const bundleLines: { bundle_id: string; name: string; unit: string; qty: number; sell_price: number; cost_price: number }[] = [];
    if (wantedBundles.size) {
      const { data: bundles } = await admin
        .from("site_bundles")
        .select("id, site_id, name, price, status, extra_cost, site_bundle_items(qty, items(cost_price)), site_bundle_units(id)")
        .in("id", [...wantedBundles.keys()]);
      const bById = new Map((bundles ?? []).map((b) => [b.id as string, b]));
      for (const [id, qty] of wantedBundles) {
        const b = bById.get(id);
        if (!b || b.site_id !== siteId || b.status !== "active") return { error: "Not found." };
        if ((b.site_bundle_units ?? []).length > 0) return { error: `${b.name} berisi sewa unit. Jual lewat Sewa ruangan.` };
        const cost = ((b.site_bundle_items ?? []) as { qty: number; items: unknown }[]).reduce((n, c) => {
          const it = (Array.isArray(c.items) ? c.items[0] : c.items) as { cost_price: number } | null;
          return n + Number(c.qty) * Number(it?.cost_price ?? 0);
        }, 0);
        bundleLines.push({ bundle_id: id, name: `Paket: ${b.name}`, unit: "paket", qty, sell_price: Number(b.price), cost_price: Math.round(cost + Number(b.extra_cost ?? 0)) });
      }
    }

    // A member, if named, must belong to this site (the FK holds this too).
    const siteMemberId = txt(fd, "site_member_id");
    const folio = txt(fd, "folio");
    if (folio && folio !== "member" && folio !== "group") return { error: "Folio tidak dikenal." };
    if (folio && !siteMemberId) return { error: "Pilih member untuk ditagihkan ke folio." };
    let folioGroup: string | null = null;
    let buyer = txt(fd, "buyer_name");
    if (siteMemberId) {
      const { data: m } = await admin
        .from("site_members").select("id, user_id, group_id")
        .eq("id", siteMemberId).eq("site_id", siteId).maybeSingle();
      if (!m) return { error: "Not found." };
      // site_members has two keys into users (user_id, added_by): read the person directly.
      const { data: u } = await admin.from("users").select("name, email").eq("id", m.user_id).maybeSingle();
      buyer = buyer ?? u?.name ?? u?.email ?? null;
      if (folio === "group") {
        if (!m.group_id) return { error: "Member ini tidak tergabung dalam team." };
        folioGroup = m.group_id as string;
      }
    }
    if (folio) {
      // Charging posts revenue at once: refused at a site run for someone
      // else, like every other payment there (§20.7).
      const { data: site } = await admin.from("sites").select("owner_id").eq("id", siteId).maybeSingle();
      if (site?.owner_id) return { error: "Site ini milik pihak lain. Tagihan folio belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
    }

    const lines: { item_id?: string; bundle_id?: string; name: string; unit: string; qty: number; sell_price: number; cost_price: number }[] = [
      ...[...wanted].map(([id, qty]) => {
        const i = byId.get(id)!;
        return {
          item_id: id, name: i.name as string, unit: (i.unit as string) || "pcs", qty,
          sell_price: Number(i.sell_price), cost_price: Number(i.cost_price),
        };
      }),
      ...bundleLines,
    ];
    const gross = Math.round(lines.reduce((n, l) => n + l.qty * l.sell_price, 0));

    // Voucher and manual discount (20261205090000). Net is what is billed.
    const manual = readManualDiscount(fd);
    if (manual && "error" in manual) return { error: manual.error };
    const disc = await resolveDiscounts(admin, {
      siteId, scope: "sales", base: gross,
      voucherCode: txt(fd, "voucher_code"), manual,
      canManual: hasSitePermission(access.perms, "site.billing"),
    });
    if ("error" in disc) return { error: disc.error };
    const total = disc.net;
    if (folio && total === 0) return { error: "Total setelah diskon Rp0 — tidak ada yang perlu ditagihkan ke folio." };

    const { data: sale, error } = await admin.from("site_sales").insert({
      site_id: siteId, sale_code: newSaleCode(), buyer_name: buyer, site_member_id: siteMemberId,
      total, notes: txt(fd, "notes"), created_by: access.actor.userId,
      discount_amount: disc.discount, discount_note: disc.note, voucher_id: disc.voucherId,
    }).select("id, sale_code").single();
    if (error || !sale) return { error: (error && explainDiscountError(error.message)) ?? error?.message ?? "Penjualan gagal disimpan." };

    const { error: le } = await admin.from("site_sale_items").insert(lines.map((l) => ({ ...l, sale_id: sale.id })));
    if (le) {
      // Nothing was posted yet; take the empty sale back out.
      await admin.from("site_sales").delete().eq("id", sale.id);
      return { error: le.message };
    }

    if (folio) {
      const { error: fe } = await admin.rpc("charge_sale_to_folio", {
        p_sale_id: sale.id,
        p_site_member_id: folio === "member" ? siteMemberId : null,
        p_group_id: folio === "group" ? folioGroup : null,
        p_actor: access.actor.userId,
      });
      if (fe) {
        // Nothing was posted (the function is one transaction): drop the sale.
        await admin.from("site_sales").delete().eq("id", sale.id);
        return { error: await explainFolioError(fe.message) };
      }
    }

    await refresh(siteId);
    return { success: true as const, code: sale.sale_code as string, total, discount: disc.discount, folio: !!folio };
  });
}

/** Sales at one site, newest first. Cost prices only for site.catalog / site.revenue. */
export async function listSiteSales(
  siteId: string,
  opts: { status?: SaleRow["status"]; limit?: number } = {},
): Promise<SaleRow[]> {
  const access = await requireSiteAccess(siteId, ["site.reservations", "site.billing"]);
  const seeCost = hasSitePermission(access.perms, ["site.catalog", "site.revenue"]);
  const admin = createAdminClient();
  let q = admin
    .from("site_sales")
    .select("id, sale_code, buyer_name, site_member_id, total, discount_amount, discount_note, payment_method, status, notes, created_at, paid_at, void_reason, site_sale_items(id, name, unit, qty, sell_price, cost_price, created_at)")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.status) q = q.eq("status", opts.status);
  const { data } = await q;
  return (data ?? []).map((s) => ({
    id: s.id, sale_code: s.sale_code, buyer: s.buyer_name ?? "Pembeli umum",
    site_member_id: s.site_member_id, total: Number(s.total),
    discount_amount: Number(s.discount_amount ?? 0), discount_note: s.discount_note ?? null,
    payment_method: s.payment_method ?? null,
    status: s.status as SaleRow["status"], notes: s.notes, created_at: s.created_at,
    paid_at: s.paid_at, void_reason: s.void_reason,
    lines: ((s.site_sale_items ?? []) as { id: string; name: string; unit: string; qty: number; sell_price: number; cost_price: number; created_at: string }[])
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((l) => ({
        id: l.id, name: l.name, unit: l.unit, qty: Number(l.qty),
        sell_price: Number(l.sell_price), cost_price: seeCost ? Number(l.cost_price) : 0,
      })),
  }));
}

/**
 * Mark a sale paid (the whole total). site.billing, like every other payment.
 * A site run for a third party is refused until the revenue share is decided
 * (§20.7), as bookings are.
 */
export async function settleSiteSale(saleId: string, channelId: string) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("sale", saleId, "site.billing");
    if (!looksLikeUuid(String(channelId ?? ""))) return { error: "Pilih kanal pembayaran." };
    const admin = createAdminClient();
    const { data: site } = await admin.from("sites").select("owner_id").eq("id", access.siteId).maybeSingle();
    if (site?.owner_id) {
      return { error: "Site ini milik pihak lain. Pembayaran belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
    }
    const { error } = await admin.rpc("settle_site_sale_payment_via", { p_channel_id: channelId, p_sale_id: saleId, p_actor: access.actor.userId });
    if (error) {
      const m = error.message;
      if (/already_paid/.test(m)) return { error: "Penjualan ini sudah lunas." };
      if (/sale_void/.test(m)) return { error: "Penjualan ini sudah dibatalkan." };
      if (/nothing_to_pay/.test(m)) return { error: "Total penjualan ini Rp0, tidak ada yang perlu dibayar." };
      return { error: explainPaymentChannelError(m) ?? explainDiscountError(m) ?? m };
    }
    await refresh(access.siteId);
    return { success: true as const };
  });
}

/** Cancel an unpaid sale. Nothing was posted, so nothing is reversed. */
export async function voidSiteSale(saleId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("sale", saleId, ["site.reservations", "site.billing"]);
    const admin = createAdminClient();
    // Conditional on still being unpaid: a payment landing at the same moment wins.
    const { data, error } = await admin
      .from("site_sales")
      .update({ status: "void", voided_at: new Date().toISOString(), voided_by: access.actor.userId, void_reason: txt(fd, "reason") })
      .eq("id", saleId).eq("status", "unpaid")
      .select("id");
    if (error) return { error: error.message };
    if (!data || data.length === 0) {
      return { error: "Hanya penjualan yang belum lunas yang bisa dibatalkan. Refund penjualan belum tersedia." };
    }
    await refresh(access.siteId);
    return { success: true as const };
  });
}
