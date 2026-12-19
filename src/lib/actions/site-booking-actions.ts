"use server";

import { markInquiryConverted } from "@/lib/marketplace/inquiries";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRecordAccess, siteGuard } from "@/lib/auth/site-access";
import { explainFolioError } from "@/lib/actions/folio-actions";
import { hasSitePermission } from "@/lib/auth/site-permissions";
import { explainDiscountError, readManualDiscount, resolveDiscounts } from "@/lib/coworking/discounts";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { splitByWeight } from "@/lib/coworking/bundle-cost";
import { guestTenant, resolveBookingGuest, type GuestRow } from "@/lib/coworking/guests";
import { passKind } from "@/lib/member/booking-rules";

/**
 * Front-office booking: a meeting room, a studio or a day at a hot desk,
 * taken at the desk or over the phone for someone who may have no account.
 *
 * Permission: site.reservations (front office, superstaff, site owner; global
 * sites.operate_all). Every action takes the site from the unit or the
 * reservation in the database; a site id from the client only narrows
 * (ROADMAP §7's rule for this feature).
 *
 * Only units let by the hour or by the day are booked here. A monthly or lease
 * unit is a contract with its own terms and instalments, and enters through
 * the register import — a lease typed into a short-booking form would carry
 * none of that.
 *
 * Nothing here touches the ledger. A new booking is pending and unpaid, which
 * posts nothing; taking payment (settle_unit_reservation_payment) is
 * site.billing work that is not built yet (ROADMAP §7).
 */

const txt = (fd: FormData, k: string) => {
  const v = ((fd.get(k) as string) ?? "").trim();
  return v === "" ? null : v;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** A Jakarta wall-clock time as an instant. The server runs in UTC. */
const jakarta = (ymd: string, hhmm: string) => `${ymd}T${hhmm}:00+07:00`;

/** The day after a YYYY-MM-DD, as YYYY-MM-DD. Calendar arithmetic, no zones. */
function nextDay(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The database's named refusals, in words an operator can act on. */
function explain(message: string, unitName: string): string {
  if (/unit_already_taken|no_overlap/.test(message)) return `${unitName} sudah dipesan pada jam itu.`;
  const cap = message.match(/unit_at_capacity: (\d+) of (\d+)/);
  if (cap) {
    const left = Math.max(0, Number(cap[2]) - Number(cap[1]));
    return `${unitName} tidak cukup tempat: ${cap[1]} dari ${cap[2]} kursi sudah terisi pada waktu itu` +
      (left > 0 ? ` (sisa ${left}).` : ".");
  }
  if (/unit_not_lettable/.test(message)) return `${unitName} sedang tidak bisa disewakan.`;
  if (/holder_required/.test(message)) return "Nama pemesan harus diisi.";
  if (/members_only/.test(message)) return `${unitName} khusus member. Pilih member, atau daftarkan dulu di halaman Member.`;
  if (/membership_not_valid/.test(message)) {
    return "Membership ini tidak berlaku untuk booking itu: harus aktif, di site ini, dan masa berlakunya mencakup tanggal booking.";
  }
  if (/invalid_period/.test(message)) return "Waktu selesai harus setelah waktu mulai.";
  if (/invalid_seats|exclusive_unit_takes_one_seat/.test(message)) return "Jumlah kursi tidak valid.";
  return message;
}

// What a membership's quota covers on a unit (Flex, 5 Dec 2026) lives with
// the member's own booking rules, so the front desk and the member panel
// cannot drift apart: passKind in src/lib/member/booking-rules.ts.

/** "HH:MM" plus a number of hours, as "HH:MM"; null past midnight. */
function addHours(hhmm: string, hours: number): string | null {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m + Math.round(hours * 60);
  if (total > 24 * 60) return null;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Pay later on a member folio (20261202090000): the member's own, or their
 * group's. Needs a member linked to an account; refused at a site run for
 * someone else.
 */
async function resolveFolio(
  admin: Admin, folio: string | null, membershipId: string | null, siteId: string,
): Promise<{ folioMember: string | null; folioGroup: string | null } | { error: string }> {
  if (!folio) return { folioMember: null, folioGroup: null };
  if (folio !== "member" && folio !== "group") return { error: "Folio tidak dikenal." };
  if (!membershipId) return { error: "Pilih member untuk ditagihkan ke folio." };
  const { data: ms } = await admin.from("memberships").select("site_member_id, site_id").eq("id", membershipId).maybeSingle();
  if (!ms || ms.site_id !== siteId || !ms.site_member_id) {
    return { error: "Membership ini belum terhubung ke akun member, jadi belum punya folio." };
  }
  const folioMember = ms.site_member_id as string;
  let folioGroup: string | null = null;
  if (folio === "group") {
    const { data: sm } = await admin.from("site_members").select("group_id").eq("id", folioMember).maybeSingle();
    if (!sm?.group_id) return { error: "Member ini tidak tergabung dalam team." };
    folioGroup = sm.group_id as string;
  }
  const { data: own } = await admin.from("sites").select("owner_id").eq("id", siteId).maybeSingle();
  if (own?.owner_id) return { error: "Site ini milik pihak lain. Tagihan folio belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
  return { folioMember, folioGroup };
}

/**
 * A bundle with units (20261206090000; owner's choice "jadwal per unit"):
 * one booking per unit, each at the time the desk gives it —
 * slot_date_<unit id> and, for an hourly unit, slot_time_<unit id>; the end
 * follows from the unit's length in the bundle.
 *
 * The bundle price (× seats when every unit is shared) is split over the
 * bookings by each unit's normal price for its length; a voucher or manual
 * discount comes off the whole and is split the same way, as is the extra
 * cost. No quota and no member discount: the bundle is its own price.
 * create_bundle_bookings writes them all in one transaction, so one unit
 * taken refuses the whole bundle.
 */
async function createBundleBooking(siteId: string, bundleId: string, fd: FormData) {
  const access = await requireRecordAccess("bundle", bundleId, "site.reservations", siteId);
  const admin = createAdminClient();
  const [{ data: b }, { data: site }] = await Promise.all([
    admin.from("site_bundles")
      .select(
        "id, name, price, status, extra_cost, " +
        "site_bundle_items(qty, items(id, name, cost_price)), " +
        "site_bundle_units(qty, sort, lettable_units(id, name, unit_type, letting_mode, status, exclusive_use, capacity, price, requires_membership))",
      )
      .eq("id", bundleId).eq("site_id", access.siteId).maybeSingle(),
    admin.from("sites").select("id, slug, opening_time, closing_time").eq("id", access.siteId).maybeSingle(),
  ]);
  type U = { id: string; name: string; unit_type: string; letting_mode: string; status: string; exclusive_use: boolean; capacity: number; price: number | null; requires_membership: boolean };
  type Raw = {
    id: string; name: string; price: number; status: string; extra_cost: number;
    site_bundle_items: { qty: number; items: unknown }[] | null;
    site_bundle_units: { qty: number; sort: number; lettable_units: unknown }[] | null;
  };
  const bundle = b as unknown as Raw | null;
  if (!bundle || !site || bundle.status !== "active") return { error: "Paket ini sudah tidak dijual." };
  const one = <T,>(v: unknown) => (Array.isArray(v) ? v[0] : v) as T;
  const parts = [...(bundle.site_bundle_units ?? [])].sort((a, z) => a.sort - z.sort)
    .map((r) => ({ qty: Number(r.qty), unit: one<U>(r.lettable_units) }));
  if (parts.length === 0) return { error: `${bundle.name} tidak berisi unit. Jual lewat penjualan barang & jasa.` };

  for (const { unit } of parts) {
    if (unit.status !== "available") return { error: `${unit.name} sedang tidak bisa disewakan.` };
    if (unit.price === null) return { error: `${unit.name} belum punya harga. Isi harganya dulu di halaman site.` };
  }

  const membershipId = txt(fd, "membership_id");
  const membersOnly = parts.find((p) => p.unit.requires_membership);
  if (membersOnly && !membershipId) {
    return { error: `${membersOnly.unit.name} khusus member. Pilih member, atau daftarkan dulu di halaman Member.` };
  }
  const folio = txt(fd, "folio");
  const fol = await resolveFolio(admin, folio, membershipId, access.siteId);
  if ("error" in fol) return { error: fol.error };

  // Several copies of the bundle only when every unit is shared (a desk
  // area): an exclusive room holds one party whatever the count.
  const allShared = parts.every((p) => !p.unit.exclusive_use);
  const n = allShared ? parseInt(((fd.get("seats") as string) ?? "1"), 10) : 1;
  if (!Number.isInteger(n) || n < 1) return { error: "Jumlah kursi minimal 1." };
  for (const { unit } of parts) {
    if (!unit.exclusive_use && n > Number(unit.capacity)) return { error: `${unit.name} hanya punya ${unit.capacity} kursi.` };
  }

  const open = (site.opening_time as string | null)?.slice(0, 5) ?? null;
  const close = (site.closing_time as string | null)?.slice(0, 5) ?? null;
  const slots: { unit_id: string; starts_at: string; ends_at: string; seats: number; weight: number }[] = [];
  for (const { unit, qty } of parts) {
    const date = txt(fd, `slot_date_${unit.id}`);
    if (!date || !DATE.test(date)) return { error: `Isi tanggal untuk ${unit.name}.` };
    let startsAt: string;
    let endsAt: string;
    if (unit.letting_mode === "hourly") {
      const from = txt(fd, `slot_time_${unit.id}`);
      if (!from || !TIME.test(from)) return { error: `Isi jam mulai untuk ${unit.name}.` };
      const to = addHours(from, qty);
      if (!to) return { error: `${unit.name} melewati tengah malam. Mulai lebih awal.` };
      if (open && close && (from < open || to > close)) {
        return { error: `${unit.name} di luar jam operasional site (${open}–${close}).` };
      }
      startsAt = jakarta(date, from);
      endsAt = jakarta(date, to);
    } else {
      let last = date;
      for (let i = 1; i < qty; i++) last = nextDay(last);
      startsAt = jakarta(date, "00:00");
      endsAt = jakarta(nextDay(last), "00:00");
    }
    const seats = unit.exclusive_use ? 1 : n;
    slots.push({ unit_id: unit.id, starts_at: startsAt, ends_at: endsAt, seats, weight: Number(unit.price) * qty * seats });
  }

  const gross = Number(bundle.price) * n;
  const manual = readManualDiscount(fd);
  if (manual && "error" in manual) return { error: manual.error };
  const disc = await resolveDiscounts(admin, {
    siteId: access.siteId,
    scope: "bookings",
    base: gross,
    memberPct: 0,
    voucherCode: txt(fd, "voucher_code"),
    manual,
    canManual: hasSitePermission(access.perms, "site.billing"),
  });
  if ("error" in disc) return { error: disc.error };

  const weights = slots.map((s) => s.weight);
  const prices = splitByWeight(disc.net, weights);
  const discounts = splitByWeight(disc.discount, weights);
  const extras = splitByWeight(Math.round(Number(bundle.extra_cost ?? 0) * n), weights);
  const items = (bundle.site_bundle_items ?? []).map((c) => {
    const it = one<{ id: string; name: string; cost_price: number }>(c.items);
    return { item_id: it.id, name: it.name, qty: Number(c.qty) * n, cost_price: Number(it.cost_price), notes: `Paket: ${bundle.name}` };
  });

  // Not a member: the guest list (20261225090000) — picked, or typed and
  // found by email, or added. Last, so a refused bundle adds no one.
  let guest: GuestRow | null = null;
  if (!membershipId) {
    const g = await resolveBookingGuest(admin, access.siteId, fd, access.actor.userId);
    if ("error" in g) return { error: g.error };
    guest = g.guest;
  }
  const who = guest ? guestTenant(guest) : { tenant_name: null, tenant_contact: null };

  const { data, error } = await admin.rpc("create_bundle_bookings", {
    p_bundle_id: bundle.id,
    p_slots: slots.map((s, i) => ({
      unit_id: s.unit_id, starts_at: s.starts_at, ends_at: s.ends_at, seats: s.seats,
      total_price: prices[i], discount_amount: discounts[i], extra_cost: extras[i],
    })),
    p_tenant_name: who.tenant_name,
    p_tenant_contact: who.tenant_contact,
    p_notes: txt(fd, "notes"),
    p_membership_id: membershipId,
    p_voucher_id: disc.voucherId,
    p_discount_note: disc.note,
    p_items: items,
    p_folio_member: fol.folioMember,
    p_folio_group: fol.folioGroup,
    p_actor: access.actor.userId,
  });
  if (error) {
    const uid = (error.details ?? "").match(/unit:([0-9a-f-]{36})/)?.[1];
    const name = parts.find((p) => p.unit.id === uid)?.unit.name ?? bundle.name;
    const msg = explainDiscountError(error.message) ?? (/credit_limit|folio_|already_partly_paid/.test(error.message) ? await explainFolioError(error.message) : null);
    return { error: msg ?? `${explain(error.message, name)}${parts.length > 1 ? " Paket tidak disimpan; tidak ada unit yang dipesan." : ""}` };
  }

  const rows = (data ?? []) as { reservation_code: string }[];
  if (guest && rows.length) {
    await admin.from("unit_reservations").update({ guest_id: guest.id })
      .in("reservation_code", rows.map((r) => r.reservation_code));
    revalidatePath(`/site/${site.slug}/tamu`);
  }
  revalidatePath(`/site/${site.slug}/calendar`);
  revalidatePath(`/site/${site.slug}/dashboard`);
  return {
    success: true as const,
    code: rows[0]?.reservation_code ?? null,
    codes: rows.map((r) => r.reservation_code),
    total: disc.net,
    pricing: disc.note,
  };
}

export async function createSiteReservation(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    // A bundle with units (20261201235000, 20261206090000) is its own path:
    // one booking per unit, all or none.
    const bundleId = txt(fd, "bundle_id");
    if (bundleId) return createBundleBooking(siteId, bundleId, fd);

    const unitId = txt(fd, "unit_id");
    if (!unitId) return { error: "Pilih unit yang dipesan." };

    // The unit's site, from the database; siteId from the form must agree.
    const access = await requireRecordAccess("unit", unitId, "site.reservations", siteId);
    const admin = createAdminClient();

    const [{ data: unit }, { data: site }] = await Promise.all([
      admin.from("lettable_units")
        .select("id, name, unit_type, letting_mode, status, exclusive_use, capacity, price, requires_membership")
        .eq("id", unitId).maybeSingle(),
      admin.from("sites")
        .select("id, slug, opening_time, closing_time")
        .eq("id", access.siteId).maybeSingle(),
    ]);
    if (!unit || !site) return { error: "Not found." };

    if (unit.letting_mode !== "hourly" && unit.letting_mode !== "daily") {
      return { error: `${unit.name} disewakan per bulan / kontrak. Buat kontraknya di halaman Kontrak, bukan booking.` };
    }
    if (unit.status !== "available") return { error: `${unit.name} sedang tidak bisa disewakan.` };
    if (unit.price === null) return { error: `${unit.name} belum punya harga. Isi harganya dulu di halaman site.` };

    // Members only (owner's rule, 1 Dec 2026): a private office, a hot desk,
    // or a unit superstaff ticked. The member is chosen, not typed: they
    // register first, on the Members page. The database checks the
    // membership again (site, active, dates) — this is the readable message.
    const membershipId = txt(fd, "membership_id");
    if (unit.requires_membership && !membershipId) {
      return { error: `${unit.name} khusus member. Pilih member, atau daftarkan dulu di halaman Member.` };
    }

    // Pay later on a member folio (20261202090000): the member's own, or
    // their group's. Needs a member; refused at a site run for someone else.
    const folio = txt(fd, "folio");
    const fol = await resolveFolio(admin, folio, membershipId, access.siteId);
    if ("error" in fol) return { error: fol.error };
    const { folioMember, folioGroup } = fol;

    let startsAt: string;
    let endsAt: string;

    if (unit.letting_mode === "hourly") {
      const date = txt(fd, "date");
      const from = txt(fd, "start_time");
      const to = txt(fd, "end_time");
      if (!date || !DATE.test(date) || !from || !TIME.test(from) || !to || !TIME.test(to)) {
        return { error: "Isi tanggal, jam mulai, dan jam selesai." };
      }
      if (to <= from) return { error: "Jam selesai harus setelah jam mulai." };

      // Inside opening hours, when the site has them. Both null means open
      // around the clock; one alone is treated the same, as the site page
      // describes it.
      const open = (site.opening_time as string | null)?.slice(0, 5) ?? null;
      const close = (site.closing_time as string | null)?.slice(0, 5) ?? null;
      if (open && close && (from < open || to > close)) {
        return { error: `Di luar jam operasional site (${open}–${close}).` };
      }
      startsAt = jakarta(date, from);
      endsAt = jakarta(date, to);
    } else {
      const first = txt(fd, "start_date");
      const last = txt(fd, "end_date") ?? first;
      if (!first || !DATE.test(first) || !last || !DATE.test(last)) {
        return { error: "Isi tanggal mulai dan tanggal terakhir." };
      }
      if (last < first) return { error: "Tanggal terakhir tidak boleh sebelum tanggal mulai." };
      // Whole Jakarta days, the last one included.
      startsAt = jakarta(first, "00:00");
      endsAt = jakarta(nextDay(last), "00:00");
    }

    const seatsRaw = parseInt(((fd.get("seats") as string) ?? "1"), 10);
    const seats = unit.exclusive_use ? 1 : seatsRaw;
    if (!Number.isInteger(seats) || seats < 1) return { error: "Jumlah kursi minimal 1." };
    if (seats > Number(unit.capacity)) {
      return { error: `${unit.name} hanya punya ${unit.capacity} kursi.` };
    }

    // ── Price (20261205090000) ──────────────────────────────────────────
    // Gross as the database would compute it (rate × length × seats). Then,
    // for a member booking:
    // the part the month's quota covers is free (Flex: day passes on a daily
    // desk, meeting-room hours on an hourly meeting room), the member
    // discount comes off the rest; then a voucher, then a manual discount.
    const lengthUnits = unit.letting_mode === "hourly"
      ? (Date.parse(endsAt) - Date.parse(startsAt)) / 3_600_000
      : Math.ceil((Date.parse(endsAt) - Date.parse(startsAt)) / 86_400_000);
    const rate = Number(unit.price);
    const gross = Math.round(rate * lengthUnits * seats);
    let passUnits = 0;
    let memberPct = 0;
    if (membershipId) {
      const { data: ms } = await admin.from("memberships")
        .select("site_id, discount_pct, day_passes_per_month, meeting_room_hours_per_month")
        .eq("id", membershipId).maybeSingle();
      if (ms && ms.site_id === access.siteId) {
        memberPct = Number(ms.discount_pct ?? 0);
        const quota = passKind(unit.unit_type as string, unit.letting_mode as string) === "days"
          ? Number(ms.day_passes_per_month)
          : passKind(unit.unit_type as string, unit.letting_mode as string) === "hours"
            ? Number(ms.meeting_room_hours_per_month) : 0;
        if (quota > 0) {
          const { data: usage } = await admin.rpc("membership_usage", {
            p_membership_id: membershipId, p_month: startsAt.slice(0, 10),
          });
          const u = (Array.isArray(usage) ? usage[0] : usage) as { meeting_room_hours: number; day_passes: number } | null;
          const used = unit.letting_mode === "daily" ? Number(u?.day_passes ?? 0) : Number(u?.meeting_room_hours ?? 0);
          passUnits = Math.max(0, Math.min(lengthUnits * seats, quota - used));
          if (unit.letting_mode === "daily") passUnits = Math.floor(passUnits);
        }
      }
    }
    const chargeable = Math.max(0, gross - Math.round(rate * passUnits));
    const manual = readManualDiscount(fd);
    if (manual && "error" in manual) return { error: manual.error };
    const disc = await resolveDiscounts(admin, {
      siteId: access.siteId,
      scope: "bookings",
      base: chargeable,
      memberPct,
      voucherCode: txt(fd, "voucher_code"),
      manual,
      canManual: hasSitePermission(access.perms, "site.billing"),
    });
    if ("error" in disc) return { error: disc.error };
    const priced = passUnits > 0 || disc.discount > 0;

    // Not a member: the guest list (20261225090000) — picked, or typed and
    // found by email, or added.
    let guest: GuestRow | null = null;
    if (!membershipId) {
      const g = await resolveBookingGuest(admin, access.siteId, fd, access.actor.userId);
      if ("error" in g) return { error: g.error };
      guest = g.guest;
    }
    const who = guest ? guestTenant(guest) : { tenant_name: null, tenant_contact: null };

    const { data, error } = await admin.rpc("create_unit_reservation_if_available", {
      p_unit_id: unit.id,
      p_user_id: null,
      p_starts_at: startsAt,
      p_ends_at: endsAt,
      p_seats: seats,
      // Any quota or discount is already off it.
      p_total_price: priced ? disc.net : null,
      // Held until someone cancels it: nothing expires front-desk bookings,
      // and a timer the operator cannot see would free a room behind them.
      p_expires_hours: null,
      p_tenant_name: who.tenant_name,
      p_tenant_contact: who.tenant_contact,
      p_notes: txt(fd, "notes"),
      p_membership_id: membershipId,
    });
    if (error) return { error: explain(error.message, unit.name) };

    const row = (Array.isArray(data) ? data[0] : data) as { id?: string; reservation_code: string; cost_total?: number } | null;
    if (guest && row?.reservation_code) {
      await admin.from("unit_reservations").update({ guest_id: guest.id }).eq("reservation_code", row.reservation_code);
      revalidatePath(`/site/${site.slug}/tamu`);
    }

    // Record what the price was made of. The quota and the voucher are
    // checked again by the database here, under locks (membership_pass_guard,
    // voucher_use_guard); if either refuses, the booking goes back out.
    if (row?.id && (passUnits > 0 || disc.discount > 0)) {
      const { error: pe } = await admin.from("unit_reservations").update({
        pass_units: passUnits,
        discount_amount: disc.discount,
        discount_note: disc.note,
        voucher_id: disc.voucherId,
      }).eq("id", row.id);
      if (pe) {
        await admin.from("unit_reservations").delete().eq("id", row.id);
        return { error: explainDiscountError(pe.message) ?? pe.message };
      }
    }

    // Nothing left to bill (all on the quota or discounted away): no folio line.
    if (folio && row?.reservation_code && disc.net > 0) {
      const { data: res } = await admin.from("unit_reservations").select("id").eq("reservation_code", row.reservation_code).single();
      const { error: fe } = await admin.rpc("charge_reservation_to_folio", {
        p_reservation_id: res!.id,
        p_site_member_id: folio === "member" ? folioMember : null,
        p_group_id: folio === "group" ? folioGroup : null,
        p_actor: access.actor.userId,
      });
      if (fe) {
        // Unpaid and new, nothing posted: take the booking back out.
        await admin.from("unit_reservations").delete().eq("id", res!.id);
        return { error: await explainFolioError(fe.message) };
      }
    }

    // Made from an inquiry (Tahap 2): link it. The booking stands either way.
    const inquiryId = txt(fd, "inquiry_id");
    if (inquiryId && row?.id) {
      await markInquiryConverted(admin, access.siteId, inquiryId, "booking", row.id, access.actor.userId);
      revalidatePath(`/site/${site.slug}/permintaan`);
    }

    revalidatePath(`/site/${site.slug}/calendar`);
    revalidatePath(`/site/${site.slug}/dashboard`);
    const parts: string[] = [];
    if (passUnits > 0) parts.push(`jatah membership dipakai ${passUnits.toLocaleString("id-ID")} ${unit.letting_mode === "daily" ? "hari" : "jam"}`);
    if (disc.note) parts.push(disc.note);
    return {
      success: true as const,
      code: row?.reservation_code ?? null,
      total: disc.net,
      pricing: parts.length ? parts.join(" · ") : null,
    };
  });
}

/**
 * Cancel a front-office booking: it stops holding the unit at once.
 *
 * Refused, by design:
 *   - a booking held for an event — the event owns it; cancel the event.
 *   - a booking with any payment against it — that is a refund
 *     (cancelPaidReservation), not a cancel.
 *   - a monthly or lease contract — ending a contract is not a cancel button.
 */
export async function cancelSiteReservation(reservationId: string) {
  return siteGuard(async () => {
    await requireRecordAccess("reservation", reservationId, "site.reservations");
    const admin = createAdminClient();

    const { data: r } = await admin
      .from("unit_reservations")
      .select("id, status, payment_status, event_id, letting_mode, lettable_units!inner(sites!inner(slug))")
      .eq("id", reservationId)
      .maybeSingle();
    if (!r) return { error: "Not found." };

    if (r.event_id) return { error: "Booking ini milik sebuah event. Batalkan lewat event-nya di Kalender." };
    if (r.letting_mode !== "hourly" && r.letting_mode !== "daily") {
      return { error: "Ini kontrak bulanan / sewa, bukan booking. Kontrak tidak dibatalkan dari sini." };
    }
    if (r.status !== "pending" && r.status !== "confirmed") {
      return { error: "Booking ini sudah tidak aktif." };
    }
    // Any money received — a down payment included — has to go back through
    // a refund (cancelPaidReservation, site.billing); a plain cancel would
    // strand it in unearned_revenue.
    if (r.payment_status !== "unpaid") {
      return { error: "Booking ini sudah dibayar (sebagian atau penuh). Pembatalannya lewat \"Batalkan & kembalikan dana\"." };
    }

    // Conditional on the status read above, so two clicks (or two people)
    // cannot both cancel and a completed booking cannot be reopened as
    // cancelled in between.
    const { data: done, error } = await admin
      .from("unit_reservations")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", reservationId)
      .in("status", ["pending", "confirmed"])
      .select("id");
    if (error) return { error: error.message };
    if (!done || done.length === 0) return { error: "Booking ini sudah tidak aktif." };

    const units = r.lettable_units as unknown as { sites: { slug: string } | { slug: string }[] } | { sites: { slug: string } | { slug: string }[] }[];
    const u = Array.isArray(units) ? units[0] : units;
    const s = Array.isArray(u?.sites) ? u.sites[0] : u?.sites;
    if (s?.slug) {
      revalidatePath(`/site/${s.slug}/calendar`);
      revalidatePath(`/site/${s.slug}/dashboard`);
    }
    return { success: true as const };
  });
}

/**
 * Money received against a reservation: a down payment, part of the balance,
 * an instalment of a contract, or the rest. Shared by recordReservationPayment
 * (any amount) and markReservationPaid (the rest).
 *
 * Permission: site.billing (finance, superstaff, site owner; global
 * sites.finance_all) — the front desk takes the booking, finance confirms the
 * money, the same split as memberships.
 *
 * record_reservation_payment does the work in one transaction: a
 * reservation_payments row, cash debit / unearned_revenue credit dated to the
 * day the money arrived, the instalment marked paid when one is named, and
 * the reservation partial or paid. Revenue follows later: a short booking when
 * it ends (completeDueUnitReservations), a contract per contract month
 * (recogniseReservationPeriods) — never ahead of the money.
 *
 * Refused, by design:
 *   - a booking held for an event — it has no price of its own (total 0).
 *   - a site with an owner_id — every rupiah would be recognised as Cosystem's
 *     own coworking revenue, which is wrong for a site run for someone else
 *     until the revenue share is decided (§20.7).
 */
async function takePayment(
  reservationId: string,
  opts: { amount: number | null; paidOn: string | null; instalmentId: string | null; notes: string | null; channelId: string | null },
) {
  const access = await requireRecordAccess("reservation", reservationId, "site.billing");
  if (!looksLikeUuid(String(opts.channelId ?? ""))) return { error: "Pilih kanal pembayaran." };
  const admin = createAdminClient();

  const { data: r } = await admin
    .from("unit_reservations")
    .select("id, status, event_id, total_price, lettable_units!inner(sites!inner(slug, owner_id))")
    .eq("id", reservationId)
    .maybeSingle();
  if (!r) return { error: "Not found." };

  const units = r.lettable_units as unknown as
    { sites: { slug: string; owner_id: string | null } | { slug: string; owner_id: string | null }[] }
    | { sites: { slug: string; owner_id: string | null } | { slug: string; owner_id: string | null }[] }[];
  const u = Array.isArray(units) ? units[0] : units;
  const site = Array.isArray(u?.sites) ? u.sites[0] : u?.sites;

  if (r.event_id) return { error: "Booking ini milik sebuah event dan tidak punya tagihan sendiri." };
  if (r.status === "cancelled" || r.status === "expired") return { error: "Booking ini sudah tidak aktif." };
  if (Number(r.total_price) <= 0) return { error: "Total booking ini Rp0, tidak ada yang perlu dibayar." };
  if (site?.owner_id) {
    return {
      error: "Site ini milik pihak lain. Pembayaran belum bisa dicatat sampai aturan bagi hasilnya diputuskan.",
    };
  }

  const { error } = await admin.rpc("record_reservation_payment_via", {
    p_channel_id: opts.channelId,
    p_reservation_id: reservationId,
    p_amount: opts.amount,
    p_paid_on: opts.paidOn,
    p_actor: access.actor.userId,
    p_instalment_id: opts.instalmentId,
    p_notes: opts.notes,
  });
  if (error) {
    const m = error.message;
    if (/already_paid/.test(m)) return { error: "Booking ini sudah lunas." };
    if (/nothing_to_pay/.test(m)) return { error: "Total booking ini Rp0, tidak ada yang perlu dibayar." };
    if (/not_payable/.test(m)) return { error: "Booking ini sudah tidak aktif." };
    const owed = m.match(/overpayment: ([\d.]+)/);
    if (owed) return { error: `Melebihi sisa tagihan. Sisa: Rp${Math.round(Number(owed[1])).toLocaleString("id-ID")}.` };
    if (/invalid_amount/.test(m)) return { error: "Jumlah harus rupiah bulat lebih dari Rp0." };
    if (/paid_in_future/.test(m)) return { error: "Tanggal bayar tidak boleh di masa depan." };
    if (/on_folio/.test(m)) return { error: "Booking ini ditagihkan ke folio member. Catat pembayarannya di folio." };
    if (/instalment_not_due/.test(m)) return { error: "Cicilan ini sudah lunas atau dibatalkan." };
    if (/instalment_amount_mismatch/.test(m)) return { error: "Cicilan dibayar sebesar nilainya." };
    if (/instalment_not_found/.test(m)) return { error: "Not found." };
    const pm = explainPaymentChannelError(m);
    if (pm) return { error: pm };
    return { error: m };
  }

  if (site?.slug) {
    revalidatePath(`/site/${site.slug}/calendar`);
    revalidatePath(`/site/${site.slug}/dashboard`);
  }
  return { success: true as const };
}

/** The whole remaining balance ("Tandai lunas"). */
export async function markReservationPaid(reservationId: string, channelId: string) {
  return siteGuard(() => takePayment(reservationId, { amount: null, paidOn: null, instalmentId: null, notes: null, channelId }));
}

/**
 * Any amount up to what is still owed — a down payment or a part payment —
 * or, with instalment_id, one instalment of a contract in its own amount.
 * Rupiah as typed: "1.500.000", "1500000" and "Rp 1.500.000" are the same.
 */
export async function recordReservationPayment(reservationId: string, fd: FormData) {
  return siteGuard(async () => {
    const instalmentId = txt(fd, "instalment_id");
    const raw = String(fd.get("amount") ?? "").replace(/[^\d]/g, "");
    if (!instalmentId && raw === "") return { error: "Isi jumlah yang dibayar." };
    const amount = raw === "" ? null : Number(raw);
    if (amount !== null && (!Number.isFinite(amount) || amount <= 0)) return { error: "Jumlah harus lebih dari Rp0." };
    const paidOn = txt(fd, "paid_on");
    if (paidOn && !DATE.test(paidOn)) return { error: "Tanggal bayar tidak valid." };
    return takePayment(reservationId, { amount, paidOn, instalmentId, notes: txt(fd, "notes"), channelId: txt(fd, "payment_channel_id") });
  });
}

/**
 * Cancel a PAID front-office booking and record the refund.
 *
 * Permission: site.billing — money leaves the business, so it is finance's
 * call, the same as marking it paid. (An unpaid booking is cancelled by the
 * front desk through cancelSiteReservation.)
 *
 * settle_unit_reservation_cancellation does it in one transaction: the row is
 * cancelled (and refunded, unless nothing is handed back), unearned_revenue is
 * released, cash is credited with the refund, and whatever is kept is earned
 * as revenue_coworking. The refund defaults to the whole amount; less is a
 * cancellation fee. Record it once the money has actually gone back.
 */
export async function cancelPaidReservation(reservationId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireRecordAccess("reservation", reservationId, "site.billing");
    const admin = createAdminClient();

    const { data: r } = await admin
      .from("unit_reservations")
      .select("id, status, payment_status, event_id, letting_mode, total_price, lettable_units!inner(sites!inner(slug))")
      .eq("id", reservationId)
      .maybeSingle();
    if (!r) return { error: "Not found." };

    if (r.event_id) return { error: "Booking ini milik sebuah event. Batalkan lewat event-nya di Kalender." };
    if (r.letting_mode !== "hourly" && r.letting_mode !== "daily") {
      return { error: "Ini kontrak bulanan / sewa, bukan booking. Kontrak tidak dibatalkan dari sini." };
    }
    if (r.status === "completed") return { error: "Booking ini sudah selesai dan pendapatannya sudah diakui." };
    if (r.status !== "pending" && r.status !== "confirmed") return { error: "Booking ini sudah tidak aktif." };
    if (r.payment_status !== "paid" && r.payment_status !== "partial") {
      return { error: "Belum ada pembayaran pada booking ini. Batalkan biasa saja." };
    }

    // What can go back is what the booking still holds unearned: the whole
    // payment, or the down payment.
    const { data: bal } = await admin.rpc("reservation_unearned_balance", { p_reservation_id: reservationId });
    const total = Number(bal ?? 0);
    if (total <= 0) return { error: "Tidak ada dana yang bisa dikembalikan pada booking ini." };
    // Rupiah as typed: "150.000", "150000" and "Rp 150.000" all mean the same.
    const raw = String(fd.get("refund_amount") ?? "").replace(/[^\d]/g, "");
    const refund = raw === "" ? total : Number(raw);
    if (!Number.isFinite(refund) || refund < 0 || refund > total) {
      return { error: `Jumlah dikembalikan harus antara Rp0 dan Rp${Math.round(total).toLocaleString("id-ID")}.` };
    }
    const reason = String(fd.get("reason") ?? "").trim() || null;

    const { error } = await admin.rpc("settle_unit_reservation_cancellation", {
      p_reservation_id: reservationId,
      p_refund_amount: refund,
      p_actor: access.actor.userId,
      p_reason: reason,
    });
    if (error) {
      if (/not_cancellable/.test(error.message)) return { error: "Booking ini sudah tidak aktif." };
      if (/not_paid/.test(error.message)) return { error: "Belum ada pembayaran pada booking ini. Batalkan biasa saja." };
      if (/nothing_to_refund/.test(error.message)) return { error: "Tidak ada dana yang bisa dikembalikan pada booking ini." };
      if (/invalid_refund/.test(error.message)) return { error: "Jumlah dikembalikan tidak valid." };
      if (/paid_without_ledger_entry/.test(error.message)) {
        return { error: "Pembayaran booking ini tidak tercatat di buku besar, jadi pengembaliannya tidak bisa dijurnal. Hubungi admin keuangan." };
      }
      if (/ledger_once_per_reservation/.test(error.message)) return { error: "Pengembalian dana untuk booking ini sudah tercatat." };
      return { error: error.message };
    }

    const units = r.lettable_units as unknown as { sites: { slug: string } | { slug: string }[] } | { sites: { slug: string } | { slug: string }[] }[];
    const u = Array.isArray(units) ? units[0] : units;
    const s = Array.isArray(u?.sites) ? u.sites[0] : u?.sites;
    if (s?.slug) {
      revalidatePath(`/site/${s.slug}/calendar`);
      revalidatePath(`/site/${s.slug}/dashboard`);
    }
    return { success: true as const, refund, kept: total - refund };
  });
}
