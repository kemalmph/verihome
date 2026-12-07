/**
 * A person's profile fields (20261216090000: account data on public.users,
 * no longer per site) — one set of rules for every writer: site staff
 * (updateSiteMember, addSiteMember), the person themselves (updateMyProfile),
 * and the public signup form (submitMemberApplication).
 *
 * The same rules are CHECKs in the database; these give the sentence a
 * person reads. Server-side: readPhoto uses Buffer.
 */

import { parseUsername } from "@/lib/auth/username";

export { parseUsername };

/** The profile columns on public.users, for selects. */
export const PROFILE_COLUMNS =
  "nickname, gender, profession, birth_year, social_media, telegram, telegram_id, photo_key";

export type Gender = "male" | "female";

export interface AccountProfile {
  nickname: string | null;
  gender: Gender | null;
  profession: string | null;
  birth_year: number | null;
  social_media: string | null;
  telegram: string | null;
  telegram_id: number | null;
  photo_key: string | null;
}

/** The text fields a form may send, with their length caps. */
export const PROFILE_TEXT_LIMITS = { nickname: 100, profession: 200, social_media: 200 } as const;

const clean = (v: unknown, max = 500) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s === "" ? null : s;
};

/** Year of birth: four digits, not before 1900, not after this year. */
export function parseBirthYear(v: string | null, thisYear: number): number | null | { error: string } {
  if (!v) return null;
  const y = Number(v);
  if (!/^\d{4}$/.test(v) || y < 1900 || y > thisYear) return { error: "Tahun lahir tidak valid." };
  return y;
}

/**
 * A Telegram username as people type it — "@nama", "nama", "t.me/nama" or
 * "https://t.me/nama" — stored bare. Telegram's own rule: 5 to 32 letters,
 * digits and underscores, starting with a letter.
 */
export function parseTelegram(v: string | null): string | null | { error: string } {
  if (!v) return null;
  const u = v.trim().replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "").replace(/\/$/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u)) return { error: "Username Telegram tidak valid (5–32 huruf, angka, atau _)." };
  return u;
}

/** male / female; anything else is "not given". */
export function parseGender(v: string | null | undefined): Gender | null {
  return v === "male" || v === "female" ? v : null;
}

export const jakartaYear = () =>
  Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));

/**
 * The profile fields a form sent, validated: only the keys present in the
 * form are in the patch (a field the form does not have is left alone).
 * A typed Telegram username that differs from the current one drops the
 * verified id — it no longer names the account that was connected.
 */
export function readProfileFields(
  fd: FormData,
  current: { telegram: string | null },
  thisYear = jakartaYear(),
): { patch: Partial<AccountProfile> } | { error: string } {
  const patch: Partial<AccountProfile> = {};
  for (const k of ["nickname", "profession", "social_media"] as const) {
    if (fd.has(k)) patch[k] = clean(fd.get(k), PROFILE_TEXT_LIMITS[k]);
  }
  if (fd.has("gender")) patch.gender = parseGender(clean(fd.get("gender")));
  if (fd.has("birth_year")) {
    const by = parseBirthYear(clean(fd.get("birth_year"), 10), thisYear);
    if (by && typeof by === "object") return { error: by.error };
    patch.birth_year = by;
  }
  if (fd.has("telegram")) {
    const tg = parseTelegram(clean(fd.get("telegram"), 100));
    if (tg && typeof tg === "object") return { error: tg.error };
    if (tg !== current.telegram) { patch.telegram = tg; patch.telegram_id = null; }
  }
  return { patch };
}

/** The keys of a patch whose value differs from what the account holds. */
export function changedKeys<T extends object>(patch: Partial<T>, current: T): (keyof T)[] {
  return (Object.keys(patch) as (keyof T)[]).filter((k) => (patch[k] ?? null) !== (current[k] ?? null));
}

// ─── Photo ──────────────────────────────────────────────────────────────────

/** The browser shrinks a photo to ≤ 800 px JPEG first (compressPhoto); this caps what arrives. */
export const MAX_PHOTO_BYTES = 900 * 1024;

export const PHOTO_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
export type PhotoExt = keyof typeof PHOTO_TYPES;

/** The image type from the file's own bytes, or null for anything else. */
export function sniffImage(b: Uint8Array): PhotoExt | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

/**
 * A photo from a form field: nothing (no file chosen), an error in
 * Indonesian, or the bytes and type ready to store. The declared type is not
 * trusted; the first bytes are read.
 */
export async function readPhoto(v: FormDataEntryValue | null):
  Promise<null | { error: string } | { bytes: Buffer; ext: PhotoExt }> {
  if (!v || typeof v === "string" || v.size === 0) return null;
  if (v.size > MAX_PHOTO_BYTES) return { error: "Foto terlalu besar. Pilih foto lain." };
  const bytes = Buffer.from(await v.arrayBuffer());
  const ext = sniffImage(bytes);
  if (!ext) return { error: "Foto harus berupa JPG, PNG, atau WebP." };
  return { bytes, ext };
}
