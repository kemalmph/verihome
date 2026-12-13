import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { deletePrivate, presignedGetUrl, uploadPrivate } from "@/lib/r2/private";
import { PHOTO_TYPES, type PhotoExt } from "@/lib/coworking/member-fields";
import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * Profile photos (20261208090000; account data since 20261216090000): stored
 * in the PRIVATE R2 bucket and only ever handed out through a route that
 * checks access first — /api/site/[id]/member-photo for staff of a site the
 * person is a member of, /api/account/photo for the person.
 *
 * Keys: member-photos/<site>/… for what came in through a site (a signup
 * form application, and photos from before 20261216090000), and
 * account-photos/<user>/… for an account's own photo set since.
 *
 * The browser shrinks a photo to at most 800 px JPEG before sending (see
 * compressPhoto), so real uploads are a few hundred KB; the server still
 * caps the size and reads the file's first bytes rather than trusting its
 * declared type.
 *
 * PRIVATE_STORAGE=local keeps objects under .local-private/ instead — for
 * the local test suites, which cannot reach R2. Never set in production.
 */

export { MAX_PHOTO_BYTES, readPhoto } from "@/lib/coworking/member-fields";

const TYPES = PHOTO_TYPES;
type Ext = PhotoExt;

const local = () => process.env.PRIVATE_STORAGE === "local";
const LOCAL_ROOT = path.join(process.cwd(), ".local-private");
const localPath = (key: string) => {
  const p = path.join(LOCAL_ROOT, key);
  if (!p.startsWith(LOCAL_ROOT + path.sep)) throw new Error("bad key");
  return p;
};

/** A photo that came in through a site (a signup form application). */
export async function storePhoto(siteId: string, photo: { bytes: Buffer; ext: Ext }): Promise<string> {
  return storeImage("member-photos", siteId, photo);
}

/** An account's own profile photo (users.photo_key). */
export async function storeAccountPhoto(userId: string, photo: { bytes: Buffer; ext: Ext }): Promise<string> {
  return storeImage("account-photos", userId, photo);
}

/**
 * Any site image in the private bucket under `<prefix>/<site>/` — member
 * photos, and (20261209090000) site logos, headers, unit and facility
 * photos and floor plans under "site-photos"; payment proof from members
 * (20261230090000) under "payment-proofs".
 */
export async function storeImage(prefix: "member-photos" | "site-photos" | "account-photos" | "payment-proofs", siteId: string, photo: { bytes: Buffer; ext: Ext }): Promise<string> {
  const key = `${prefix}/${siteId}/${randomUUID()}.${photo.ext}`;
  if (local()) {
    const p = localPath(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, photo.bytes);
  } else {
    await uploadPrivate(photo.bytes, key, TYPES[photo.ext]);
  }
  return key;
}

/**
 * Remove a replaced profile photo — unless something still points at it: an
 * account, or an application that brought it. (site_members.photo_key was
 * dropped in phase 7, 20261229090000.)
 */
export async function discardPhotoIfUnused(admin: ReturnType<typeof createAdminClient>, key: string): Promise<void> {
  const counts = await Promise.all(["users", "site_member_applications"].map((t) =>
    admin.from(t).select("photo_key", { count: "exact", head: true }).eq("photo_key", key).then((r) => r.count ?? 1)));
  if (counts.every((c) => c === 0)) await discardPhoto(key);
}

/** Best effort: a stored photo no row points at. */
export async function discardPhoto(key: string): Promise<void> {
  try {
    if (local()) await rm(localPath(key), { force: true });
    else await deletePrivate(key);
  } catch { /* an orphan in a private bucket harms no one */ }
}

/** The answer to a permitted request: a short-lived link, or the bytes locally. */
export async function photoResponse(key: string): Promise<Response> {
  if (local()) {
    const ext = key.split(".").pop() as Ext;
    const body = await readFile(localPath(key)).catch(() => null);
    if (!body) return new Response("Not found.", { status: 404 });
    return new Response(new Uint8Array(body), {
      headers: { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": "private, no-store" },
    });
  }
  return new Response(null, {
    status: 302,
    headers: { location: await presignedGetUrl(key), "cache-control": "private, no-store" },
  });
}
