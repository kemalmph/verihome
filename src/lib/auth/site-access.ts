import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { NotFoundError } from "@/lib/auth/guards";
import { isStaffRole, permissionsForRoles, type Permission, type StaffRole } from "@/lib/auth/permissions";
import {
  globalSitePermissions, hasSitePermission, isSiteRole, sitePermissionsFor,
  type SitePermission, type SiteRelation,
} from "@/lib/auth/site-permissions";
import { looksLikeUuid, resolveSiteId, siteExists } from "@/lib/coworking/resolve";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { ownerRowOf, siteStaffRowsOf, staffRowsOf, type SiteRef } from "@/lib/auth/identity";

/**
 * Who may do what on which coworking site (Phase 3).
 *
 * The rule every site action follows:
 *
 *   1. Never trust a site id from the client for a child record. An action
 *      that receives the id of a unit, reservation, membership, plan, event,
 *      item, document or reservation item loads that record, takes its
 *      site_id from the database, and checks access against THAT site.
 *   2. If the action also received a site id and it is not the record's
 *      site, the answer is not-found — the same answer as a record that does
 *      not exist, so a refusal never confirms that some other site has it.
 *   3. Everything is re-read on every request: a revoked site role, a revoked
 *      owner portal, or a removed staff role stops working on the very next
 *      request, not at the next sign-in. Within one request the reads are
 *      shared (React cache, src/lib/auth/identity.ts) — never across requests.
 *
 * SERVER ONLY (service key).
 */

export interface SiteActor {
  userId: string;
  email: string | null;
  name: string | null;
  staffRoles: StaffRole[];
  /** Global staff permissions (empty for someone who is not Cosystem staff). */
  permissions: Permission[];
  isSuperadmin: boolean;
  /** Site permissions this person holds on every site, from their global role. */
  global: SitePermission[];
}

export interface SiteAccess {
  actor: SiteActor;
  siteId: string;
  /** Owner and/or site_staff roles on this site. Empty for global-only access. */
  relations: SiteRelation[];
  /** Union of global and per-site permissions for this site. */
  perms: SitePermission[];
}

/**
 * The signed-in person, staff or not. Null when nobody is signed in.
 * Shared within one request (React cache); re-read on the next.
 */
export const getSiteActor = cache(async (): Promise<SiteActor | null> => {
  const user = await getSessionUser();
  if (!user) return null;

  const { profile, roles: rows } = await staffRowsOf(user.id);
  const staffRoles = rows.filter(isStaffRole);
  const permissions = permissionsForRoles(staffRoles);
  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? null,
    name: profile?.name ?? null,
    staffRoles,
    permissions,
    isSuperadmin: staffRoles.includes("superadmin"),
    global: globalSitePermissions(staffRoles, permissions),
  };
});

/**
 * Every site this user owns or is staff of: the site (id, slug, name) and the
 * relations held there, owner first. Two reads side by side, shared within
 * one request.
 *
 * Ownership needs portal_access = 'active' on the owners row, exactly as the
 * owner portal does: 'invited' was never redeemed, 'revoked' was taken away.
 */
export const relatedSitesOf = cache(async (userId: string): Promise<Map<string, { site: SiteRef; relations: SiteRelation[] }>> => {
  const [owner, staff] = await Promise.all([ownerRowOf(userId), siteStaffRowsOf(userId)]);

  const out = new Map<string, { site: SiteRef; relations: SiteRelation[] }>();
  const add = (site: SiteRef, rel: SiteRelation) => {
    const entry = out.get(site.id) ?? { site, relations: [] };
    if (!entry.relations.includes(rel)) entry.relations.push(rel);
    out.set(site.id, entry);
  };

  if (owner && owner.portal_access === "active") for (const s of owner.sites) add(s, "owner");
  for (const r of staff) if (r.site && isSiteRole(r.role)) add(r.site, r.role);
  return out;
});

/** Every site this user owns or is staff of, with the relations held there. */
export async function siteRelationsOf(userId: string): Promise<Map<string, SiteRelation[]>> {
  const related = await relatedSitesOf(userId);
  return new Map([...related].map(([id, e]) => [id, [...e.relations]]));
}

/**
 * This actor's access to one site, or null when the site does not exist or
 * they have none. Whether the site exists and what this user holds anywhere
 * are read side by side, and both are shared within the request — a page whose
 * layout, page and data functions each check the same site reads them once.
 */
export async function siteAccessFor(actor: SiteActor, siteId: string): Promise<SiteAccess | null> {
  if (!looksLikeUuid(siteId)) return null;
  const [related, exists] = await Promise.all([relatedSitesOf(actor.userId), siteExists(siteId)]);
  if (!exists) return null;

  const relations = [...(related.get(siteId)?.relations ?? [])];
  const perms = [...new Set([...actor.global, ...sitePermissionsFor(relations)])];
  if (perms.length === 0) return null;
  return { actor, siteId, relations, perms };
}

/**
 * Throws NotFoundError unless the signed-in person holds `need` (any of, when
 * a list) on this site. Same error for "no such site" and "not yours", like
 * requireOwner: a refusal must not confirm that the site exists.
 */
export async function requireSiteAccess(
  siteId: string,
  need: SitePermission | readonly SitePermission[],
): Promise<SiteAccess> {
  const user = await getSessionUser();
  if (!user) throw new NotFoundError();
  const id = String(siteId ?? "");
  // Everything the check needs, started together; each is shared per request.
  const [actor] = await Promise.all([getSiteActor(), relatedSitesOf(user.id), siteExists(id)]);
  if (!actor) throw new NotFoundError();
  const access = await siteAccessFor(actor, id);
  if (!access || !hasSitePermission(access.perms, need)) throw new NotFoundError();
  return access;
}

// ── Child records → their site, read from the database ─────────────────────

export type SiteRecordKind =
  | "unit" | "reservation" | "membership" | "event" | "document" | "reservation_item"
  | "plan" | "item" | "sale" | "bundle" | "voucher" | "inquiry";

function first<T>(v: unknown): T | null {
  if (v == null) return null;
  return (Array.isArray(v) ? (v[0] ?? null) : v) as T | null;
}

/**
 * The site a record belongs to, from the database. Null when the record does
 * not exist — or, for plans and items, when it belongs to every site
 * (site_id null), which callers handle themselves.
 */
export async function siteIdOf(kind: SiteRecordKind, id: string): Promise<string | null> {
  if (!looksLikeUuid(String(id ?? ""))) return null;
  const admin = createAdminClient();
  switch (kind) {
    case "unit": {
      const { data } = await admin.from("lettable_units").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "reservation": {
      const { data } = await admin
        .from("unit_reservations").select("lettable_units!inner(site_id)").eq("id", id).maybeSingle();
      return first<{ site_id: string }>(data?.lettable_units)?.site_id ?? null;
    }
    case "reservation_item": {
      const { data } = await admin
        .from("reservation_items").select("reservation_id").eq("id", id).maybeSingle();
      return data ? siteIdOf("reservation", data.reservation_id as string) : null;
    }
    case "membership": {
      const { data } = await admin.from("memberships").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "event": {
      const { data } = await admin.from("events").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "plan": {
      const { data } = await admin.from("membership_plans").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "item": {
      const { data } = await admin.from("items").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "bundle": {
      const { data } = await admin.from("site_bundles").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "voucher": {
      const { data } = await admin.from("site_vouchers").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "sale": {
      const { data } = await admin.from("site_sales").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "inquiry": {
      const { data } = await admin.from("site_inquiries").select("site_id").eq("id", id).maybeSingle();
      return (data?.site_id as string) ?? null;
    }
    case "document": {
      // A document hangs on exactly one of: a site, a unit, a reservation.
      const { data } = await admin
        .from("coworking_documents").select("site_id, unit_id, reservation_id").eq("id", id).maybeSingle();
      if (!data) return null;
      if (data.site_id) return data.site_id as string;
      if (data.unit_id) return siteIdOf("unit", data.unit_id as string);
      if (data.reservation_id) return siteIdOf("reservation", data.reservation_id as string);
      return null;
    }
  }
}

/**
 * Load the record's site from the database and require `need` there.
 * `claimedSiteId`, when the action also received one, must match the record's
 * site, or the answer is not-found.
 */
export async function requireRecordAccess(
  kind: SiteRecordKind,
  id: string,
  need: SitePermission | readonly SitePermission[],
  claimedSiteId?: string | null,
): Promise<SiteAccess> {
  const siteId = await siteIdOf(kind, id);
  if (!siteId) throw new NotFoundError();
  if (claimedSiteId !== undefined && claimedSiteId !== null && claimedSiteId !== siteId) {
    throw new NotFoundError();
  }
  return requireSiteAccess(siteId, need);
}

/**
 * The ids of every site this person can open: all of them for global site
 * staff, otherwise the ones they own or are staff of. No duplicates.
 */
export async function accessibleSiteIds(actor: SiteActor): Promise<{ all: boolean; ids: string[] }> {
  if (actor.global.length > 0) return { all: true, ids: [] };
  return { all: false, ids: [...(await siteRelationsOf(actor.userId)).keys()] };
}

/** Server-action friendly: {error} instead of a throw, with the same message for every refusal. */
export async function siteGuard<T>(fn: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NotFoundError) return { error: "Not found." };
    throw e;
  }
}

/**
 * Page variant: resolves the site from a URL segment (slug or uuid), checks
 * access, and calls notFound() for both "no such site" and "not yours".
 * Signed-out visitors go to the staff login.
 */
export async function requireSitePage(
  param: string,
  need: SitePermission | readonly SitePermission[],
): Promise<SiteAccess> {
  const user = await getSessionUser();
  if (!user) redirect("/admin-login");
  // Who they are, which site the URL names, and what they hold: side by side.
  const [actor, siteId] = await Promise.all([getSiteActor(), resolveSiteId(param), relatedSitesOf(user.id)]);
  if (!actor) redirect("/admin-login");
  const access = siteId ? await siteAccessFor(actor, siteId) : null;
  if (!access || !hasSitePermission(access.perms, need)) notFound();
  return access;
}
