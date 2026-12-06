/**
 * Usernames (20261209090000, owner 6 Dec 2026): an account can sign in with
 * its username as well as its email. Stored lower case in public.users;
 * the same rule is a CHECK in the database.
 *
 * Pure: no server imports, so forms can use the same rule.
 */

export const USERNAME_RULE = /^[a-z][a-z0-9_.]{2,29}$/;
export const USERNAME_HINT = "3–30 huruf kecil, angka, titik atau garis bawah; diawali huruf.";

/** "  @Budi.S " → "budi.s"; null when empty; an error when it breaks the rule. */
export function parseUsername(raw: string | null | undefined): string | null | { error: string } {
  const v = String(raw ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!v) return null;
  if (!USERNAME_RULE.test(v)) return { error: `Username tidak valid: ${USERNAME_HINT}` };
  return v;
}
