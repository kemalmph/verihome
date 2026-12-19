/**
 * The gate before a unit or a membership plan is shown on the marketplace
 * (Tahap 1, owner 19 Dec 2026; like the property checklist in §4). Pure: the
 * listing actions refuse with these reasons, and the public page applies the
 * same test when it reads, so a listed unit whose price later becomes an
 * estimate drops off the page by itself.
 *
 * An estimated price is marked with the word ESTIMASI in the notes (the
 * Lokalima import wrote "HARGA ESTIMASI … mohon dikoreksi"), so the test is
 * on the notes.
 */

export const DESCRIPTION_MAX = 1000;

const isEstimate = (notes: string | null | undefined) => /estimasi/i.test(notes ?? "");

export function unitListingProblems(u: {
  price: number | string | null;
  notes: string | null;
  public_description: string | null;
  status: string;
  photo_count: number;
}): string[] {
  const out: string[] = [];
  if (u.status !== "available") out.push("Unit tidak aktif (perbaikan atau dipensiunkan).");
  if (u.price === null || u.price === "" || !(Number(u.price) > 0)) out.push("Unit belum punya harga.");
  else if (isEstimate(u.notes)) out.push("Harga masih bertanda ESTIMASI di catatan unit. Ganti harganya dan hapus tanda itu dulu.");
  if (!(u.public_description ?? "").trim()) out.push("Deskripsi untuk publik belum diisi.");
  if (u.photo_count < 1) out.push("Unit belum punya foto.");
  return out;
}

export function planListingProblems(p: {
  price: number | string | null;
  notes: string | null;
  status: string;
}): string[] {
  const out: string[] = [];
  if (p.status !== "active") out.push("Paket sudah dipensiunkan.");
  if (p.price === null || !(Number(p.price) > 0)) out.push("Paket belum punya harga.");
  else if (isEstimate(p.notes)) out.push("Harga masih bertanda ESTIMASI di catatan paket. Ganti harganya dan hapus tanda itu dulu.");
  if (!(p.notes ?? "").trim()) out.push("Deskripsi paket (catatan) belum diisi.");
  return out;
}
