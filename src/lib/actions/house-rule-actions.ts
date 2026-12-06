"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  HOUSE_RULE_CATEGORIES, isOccupantGender, isPetPolicy, siteGroupOf,
  type HouseRuleCategory, type SiteGroup,
} from "@/lib/coworking/taxonomy";

/**
 * A site's house rules (20261213090000, owner 6 Dec 2026).
 *
 * The same shape as facilities (amenity-actions.ts): standard rules
 * (site_id NULL) shared by every site and changed only by migration, each
 * with an audience — workspace, residence or all; the site's own rules
 * (site_id = the site), added, edited and deleted here. A site ticks the
 * rules that apply to the whole site, each with an optional note ("22.00").
 *
 * Who may live here and whether pets are allowed are fixed choices on sites
 * (occupant_gender, pets_policy), not ticks: a public listing filters on them.
 * Saved with the ticks, from the same form.
 */

export interface HouseRule {
  id: string;
  label: string;
  category: string;
  /** The site's own rule (editable there); false for a standard one. */
  own: boolean;
}

export interface SiteHouseRules {
  /** The rules offered to this site (its batch, its own, anything ticked). */
  all: HouseRule[];
  group: SiteGroup;
  /** Standard rules left out because they belong to the other batch. */
  otherBatch: number;
  ticked: { id: string; notes: string | null }[];
  occupantGender: string | null;
  petsPolicy: string | null;
  /** Married couples may live together (kos pasutri); null = not stated. */
  couplesAllowed: boolean | null;
}

const LABEL_MAX = 120;
const NOTES_MAX = 200;

export async function getHouseRules(siteId: string): Promise<SiteHouseRules> {
  await requireSiteAccess(siteId, "site.view");
  const admin = createAdminClient();

  const [{ data: site }, { data: all }, { data: rows }] = await Promise.all([
    admin.from("sites").select("site_type, occupant_gender, pets_policy, couples_allowed").eq("id", siteId).maybeSingle(),
    admin.from("house_rules").select("id, label, category, site_id, audience")
      .or(`site_id.is.null,site_id.eq.${siteId}`)
      .order("category").order("label"),
    admin.from("site_house_rules").select("rule_id, notes").eq("site_id", siteId),
  ]);

  const group = siteGroupOf(site?.site_type ?? "");
  const ticked = new Set((rows ?? []).map((r) => r.rule_id as string));
  // As with facilities: the site's batch, its own rules, and anything already
  // ticked — a site that changes type loses nothing it has.
  const offered = (all ?? []).filter((r) =>
    r.site_id === siteId || r.audience === "all" || r.audience === group || ticked.has(r.id));

  return {
    all: offered.map((r) => ({ id: r.id, label: r.label, category: r.category, own: r.site_id === siteId })),
    group,
    otherBatch: (all ?? []).length - offered.length,
    ticked: (rows ?? []).map((r) => ({ id: r.rule_id as string, notes: (r.notes as string | null) ?? null })),
    occupantGender: (site?.occupant_gender as string | null) ?? null,
    petsPolicy: (site?.pets_policy as string | null) ?? null,
    couplesAllowed: (site?.couples_allowed as boolean | null) ?? null,
  };
}

/**
 * Replace the whole set the operator can see, with each rule's note, and the
 * fixed choices. Idempotent, like setSiteAmenities. occupantGender and
 * couplesAllowed left undefined are left as they are (a workspace site's form
 * has no such fields).
 */
export async function saveSiteHouseRules(siteId: string, input: {
  rules: { id: string; notes?: string | null }[];
  occupantGender?: string | null;
  petsPolicy: string | null;
  couplesAllowed?: boolean | null;
}) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const admin = createAdminClient();

  const want = new Map<string, string | null>();
  for (const r of Array.isArray(input?.rules) ? input.rules : []) {
    if (typeof r?.id !== "string") return { error: "Peraturan tidak dikenal." };
    const notes = typeof r.notes === "string" ? r.notes.replace(/\s+/g, " ").trim() : "";
    if (notes.length > NOTES_MAX) return { error: `Keterangan peraturan maksimal ${NOTES_MAX} karakter.` };
    want.set(r.id, notes || null);
  }
  const gender = input?.occupantGender;
  if (gender !== undefined && gender !== null && !isOccupantGender(gender)) return { error: "Pilihan penghuni tidak dikenal." };
  const couples = input?.couplesAllowed;
  if (couples !== undefined && couples !== null && typeof couples !== "boolean") return { error: "Pilihan pasutri tidak dikenal." };
  const pets = input?.petsPolicy ?? null;
  if (pets !== null && !isPetPolicy(pets)) return { error: "Pilihan hewan peliharaan tidak dikenal." };

  // Every rule must be a standard one or this site's own. Another site's rule
  // is not-found (§19.6) — checked here so nothing is half-written; the
  // trigger refuses it as well.
  if (want.size) {
    const ids = [...want.keys()];
    if (ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) return { error: "Not found." };
    const { data: usable, error } = await admin.from("house_rules").select("id")
      .in("id", ids).or(`site_id.is.null,site_id.eq.${siteId}`);
    if (error) return { error: error.message };
    if ((usable ?? []).length !== ids.length) return { error: "Not found." };
  }

  const { data: current, error: readErr } = await admin
    .from("site_house_rules").select("rule_id, notes").eq("site_id", siteId);
  if (readErr) return { error: readErr.message };
  const have = new Map((current ?? []).map((r) => [r.rule_id as string, (r.notes as string | null) ?? null]));
  const drop = [...have.keys()].filter((id) => !want.has(id));
  const put = [...want].filter(([id, notes]) => !have.has(id) || have.get(id) !== notes);

  if (drop.length) {
    const { error } = await admin.from("site_house_rules").delete().eq("site_id", siteId).in("rule_id", drop);
    if (error) return { error: error.message };
  }
  if (put.length) {
    const { error } = await admin.from("site_house_rules")
      .upsert(put.map(([rule_id, notes]) => ({ site_id: siteId, rule_id, notes })), { onConflict: "site_id,rule_id" });
    if (error) return { error: error.message };
  }
  const { error: siteErr } = await admin.from("sites")
    .update({
      pets_policy: pets,
      ...(gender !== undefined ? { occupant_gender: gender } : {}),
      ...(couples !== undefined ? { couples_allowed: couples } : {}),
    })
    .eq("id", siteId);
  if (siteErr) return { error: siteErr.message };

  revalidatePath(`/site/${siteId}`);
  return { success: true };
}

// ─── the site's own rules ───────────────────────────────────────────────────

function readRule(input: { label?: unknown; category?: unknown }):
  { label: string; category: HouseRuleCategory } | { error: string } {
  const label = typeof input?.label === "string" ? input.label.replace(/\s+/g, " ").trim() : "";
  if (!label) return { error: "Bunyi peraturan wajib diisi." };
  if (label.length > LABEL_MAX) return { error: `Bunyi peraturan maksimal ${LABEL_MAX} karakter.` };
  const category = HOUSE_RULE_CATEGORIES.find((c) => c === input?.category);
  if (!category) return { error: "Kategori tidak dikenal." };
  return { label, category };
}

/** The rule with this wording (any case) that the site can already see, other than `except`. */
async function sameLabel(siteId: string, label: string, except?: string) {
  const { data } = await createAdminClient().from("house_rules").select("id, label, site_id")
    .or(`site_id.is.null,site_id.eq.${siteId}`);
  const want = label.toLocaleLowerCase("id");
  return (data ?? []).find((r) => r.id !== except && r.label.trim().toLocaleLowerCase("id") === want) ?? null;
}

function duplicateMessage(hit: { label: string; site_id: string | null }) {
  return hit.site_id
    ? `Peraturan "${hit.label}" sudah ada di site ini.`
    : `"${hit.label}" sudah ada sebagai peraturan standar — centang yang itu.`;
}

/** null when id is the site's own rule; otherwise the refusal (another site's = not-found, §19.6). */
async function notOwnRule(siteId: string, id: string, verb: string) {
  const { data } = await createAdminClient().from("house_rules").select("site_id").eq("id", id).maybeSingle();
  if (data && data.site_id === siteId) return null;
  if (data && data.site_id === null) return { error: `Peraturan standar tidak bisa ${verb} dari site.` };
  return { error: "Not found." };
}

export async function createHouseRuleType(siteId: string, input: { label: string; category: string }) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const t = readRule(input);
  if ("error" in t) return t;
  const hit = await sameLabel(siteId, t.label);
  if (hit) return { error: duplicateMessage(hit) };

  // code is UNIQUE across every site and never shown; standard codes have no "site_" prefix.
  const code = `site_${crypto.randomUUID().replace(/-/g, "")}`;
  const { data, error } = await createAdminClient().from("house_rules")
    .insert({ site_id: siteId, code, label: t.label, category: t.category })
    .select("id").single();
  if (error) return { error: error.code === "23505" ? `Peraturan "${t.label}" sudah ada di site ini.` : error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true, id: data.id as string };
}

export async function updateHouseRuleType(siteId: string, id: string, input: { label: string; category: string }) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const refusal = await notOwnRule(siteId, id, "diubah");
  if (refusal) return refusal;
  const t = readRule(input);
  if ("error" in t) return t;
  const hit = await sameLabel(siteId, t.label, id);
  if (hit) return { error: duplicateMessage(hit) };

  const { error } = await createAdminClient().from("house_rules")
    .update({ label: t.label, category: t.category }).eq("id", id).eq("site_id", siteId);
  if (error) return { error: error.code === "23505" ? `Peraturan "${t.label}" sudah ada di site ini.` : error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}

/** Only a rule the site has not ticked: deleting a ticked one would silently drop it, and its note. */
export async function deleteHouseRuleType(siteId: string, id: string) {
  try { await requireSiteAccess(siteId, "site.settings"); } catch { return { error: "Not found." }; }
  const refusal = await notOwnRule(siteId, id, "dihapus");
  if (refusal) return refusal;
  const admin = createAdminClient();
  const { count } = await admin.from("site_house_rules").select("rule_id", { count: "exact", head: true }).eq("rule_id", id);
  if (count) return { error: "Peraturan ini masih dicentang. Lepas centangnya dulu, lalu hapus." };

  const { error } = await admin.from("house_rules").delete().eq("id", id).eq("site_id", siteId);
  if (error) return { error: error.message };
  revalidatePath(`/site/${siteId}`);
  return { success: true };
}
