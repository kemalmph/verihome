import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { unitListingProblems } from "@/lib/marketplace/listing-gate";
import { bookableOnline, dayFlags, halfHourSlots } from "@/lib/marketplace/booking-rules";
import { sweepMarketplaceHolds } from "@/lib/marketplace/booking-notify";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const notFound = () => NextResponse.json({ error: "Not found." }, { status: 404 });

/**
 * When a unit on /p/[slug] is free (Tahap 3): busy or free and nothing else —
 * no names, codes, seat counts or what a booking is for.
 *
 *   ?unit=<id>&date=YYYY-MM-DD            hourly unit: half-hour slots in opening hours
 *   ?unit=<id>&from=YYYY-MM-DD&days=N     daily unit: N days (at most 62)
 *
 * Only a unit the page shows and the public may book; anything else, at any
 * site, reads as not-found.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = req.nextUrl.searchParams;
  const unitId = q.get("unit") ?? "";
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || !UUID.test(unitId)) return notFound();

  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("id, opening_time, closing_time")
    .eq("slug", slug).eq("listed_publicly", true).eq("status", "active").maybeSingle();
  if (!site) return notFound();
  const [{ data: unit }, { count: photos }] = await Promise.all([
    admin.from("lettable_units")
      .select("id, letting_mode, capacity, exclusive_use, price, notes, public_description, status, requires_membership")
      .eq("id", unitId).eq("site_id", site.id).eq("listed_publicly", true).maybeSingle(),
    admin.from("site_photos").select("id", { count: "exact", head: true })
      .eq("site_id", site.id).eq("kind", "unit").eq("unit_id", unitId),
  ]);
  if (!unit || !bookableOnline({ letting_mode: unit.letting_mode as string, requires_membership: unit.requires_membership as boolean | null })
    || unitListingProblems({
      price: unit.price as number | null, notes: unit.notes as string | null,
      public_description: unit.public_description as string | null, status: unit.status as string, photo_count: photos ?? 0,
    }).length > 0) return notFound();

  const hourly = unit.letting_mode === "hourly";
  const fromYmd = (hourly ? q.get("date") : q.get("from")) ?? "";
  const days = hourly ? 1 : Math.min(62, Math.max(1, Math.floor(Number(q.get("days") ?? 31)) || 31));
  if (!DATE.test(fromYmd) || Number.isNaN(Date.parse(`${fromYmd}T00:00:00Z`))) {
    return NextResponse.json({ error: "Tanggal tidak valid." }, { status: 400 });
  }
  const startMs = Date.parse(`${fromYmd}T00:00:00+07:00`);
  const endMs = startMs + days * 86_400_000;

  // A hold past its deadline frees its slot before anyone reads the diary.
  await sweepMarketplaceHolds(admin);
  const { data: held } = await admin.from("unit_reservations")
    .select("starts_at, ends_at, seats")
    .eq("unit_id", unitId).in("status", ["pending", "confirmed"])
    .lt("starts_at", new Date(endMs).toISOString()).gt("ends_at", new Date(startMs).toISOString());
  const spans = (held ?? []).map((h) => ({ starts_at: h.starts_at as string, ends_at: h.ends_at as string, seats: Number(h.seats ?? 1) }));
  const shape = { exclusive_use: Boolean(unit.exclusive_use), capacity: Number(unit.capacity ?? 1) };

  const body = hourly
    ? {
        mode: "hourly", date: fromYmd,
        slots: halfHourSlots(shape, spans, fromYmd,
          (site.opening_time as string | null)?.slice(0, 5) ?? null, (site.closing_time as string | null)?.slice(0, 5) ?? null),
      }
    : { mode: "daily", from: fromYmd, days: dayFlags(shape, spans, fromYmd, days) };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
