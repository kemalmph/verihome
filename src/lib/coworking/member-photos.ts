import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { deletePrivate, presignedGetUrl, uploadPrivate } from "@/lib/r2/private";

/**
 * Member profile photos (20261208090000): stored in the PRIVATE R2 bucket,
 * keyed by site, and only ever handed out through the member-photo route
 * after a site.members.view check.
 *
 * The browser shrinks a photo to at most 800 px JPEG before sending (see
 * compressPhoto), so real uploads are a few hundred KB; the server still
 * caps the size and reads the file's first bytes rather than trusting its
 * declared type.
 *
 * PRIVATE_STORAGE=local keeps objects under .local-private/ instead — for
 * the local test suites, which cannot reach R2. Never set in production.
 */

export const MAX_PHOTO_BYTES = 900 * 1024;

const local = () => process.env.PRIVATE_STORAGE === "local";
const LOCAL_ROOT = path.join(process.cwd(), ".local-private");
const localPath = (key: string) => {
  const p = path.join(LOCAL_ROOT, key);
  if (!p.startsWith(LOCAL_ROOT + path.sep)) throw new Error("bad key");
  return p;
};

const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
type Ext = keyof typeof TYPES;

/** The image type from the file's own bytes, or null for anything else. */
function sniff(b: Uint8Array): Ext | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

/**
 * A photo from a form field: nothing (no file chosen), an error in
 * Indonesian, or the bytes and type ready to store.
 */
export async function readPhoto(v: FormDataEntryValue | null):
  Promise<null | { error: string } | { bytes: Buffer; ext: Ext }> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > MAX_PHOTO_BYTES) return { error: "Foto terlalu besar. Pilih foto lain." };
  const bytes = Buffer.from(await v.arrayBuffer());
  const ext = sniff(bytes);
  if (!ext) return { error: "Foto harus berupa JPG, PNG, atau WebP." };
  return { bytes, ext };
}

export async function storePhoto(siteId: string, photo: { bytes: Buffer; ext: Ext }): Promise<string> {
  return storeImage("member-photos", siteId, photo);
}

/**
 * Any site image in the private bucket under `<prefix>/<site>/` — member
 * photos, and (20261209090000) site logos, headers, unit and facility
 * photos and floor plans under "site-photos".
 */
export async function storeImage(prefix: "member-photos" | "site-photos", siteId: string, photo: { bytes: Buffer; ext: Ext }): Promise<string> {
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
