/**
 * Signup forms (20261207090000): the site's own fields, and reading what a
 * person sent. Pure — no server imports — so the form builder, the public
 * form and the actions share one definition.
 *
 * The standard member data (name, email, WhatsApp, company, gender,
 * profession) is always on the form and lands in columns; these are the
 * extra questions a site adds.
 */

export const FIELD_TYPES = ["text", "textarea", "number", "date", "select", "checkbox"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Teks singkat",
  textarea: "Teks panjang",
  number: "Angka",
  date: "Tanggal",
  select: "Pilihan",
  checkbox: "Centang (ya/tidak)",
};

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  /** For select. */
  options?: string[];
  required: boolean;
}

export interface Answer { id: string; label: string; value: string }

export const MAX_FIELDS = 30;
const MAX_LABEL = 200;
const MAX_OPTIONS = 30;
export const MAX_ANSWER = 2000;

/** Field definitions from the builder (JSON), cleaned; or an error in Indonesian. */
export function parseFields(raw: unknown): { fields: FormField[] } | { error: string } {
  let list: unknown = raw;
  if (typeof raw === "string") {
    try { list = JSON.parse(raw || "[]"); } catch { return { error: "Isian formulir tidak terbaca." }; }
  }
  if (!Array.isArray(list)) return { error: "Isian formulir tidak terbaca." };
  if (list.length > MAX_FIELDS) return { error: `Paling banyak ${MAX_FIELDS} pertanyaan tambahan.` };
  const out: FormField[] = [];
  const seen = new Set<string>();
  for (const [i, f] of list.entries()) {
    const o = (f ?? {}) as Record<string, unknown>;
    const label = String(o.label ?? "").trim().slice(0, MAX_LABEL);
    if (!label) return { error: `Pertanyaan ke-${i + 1} belum diberi judul.` };
    const type = String(o.type ?? "text") as FieldType;
    if (!FIELD_TYPES.includes(type)) return { error: `Jenis isian "${label}" tidak dikenal.` };
    let id = String(o.id ?? "").trim();
    if (!/^[a-z0-9_]{1,40}$/.test(id) || seen.has(id)) id = `f${i + 1}_${Math.random().toString(36).slice(2, 7)}`;
    seen.add(id);
    const field: FormField = { id, label, type, required: o.required === true };
    if (type === "select") {
      const opts = [...new Set((Array.isArray(o.options) ? o.options : String(o.options ?? "").split("\n"))
        .map((x) => String(x).trim()).filter(Boolean))].slice(0, MAX_OPTIONS);
      if (opts.length < 2) return { error: `Pilihan untuk "${label}" minimal dua.` };
      field.options = opts;
    }
    out.push(field);
  }
  return { fields: out };
}

/**
 * The answers to the site's fields from a submitted form (`q_<id>`), checked
 * against the definitions. Labels are copied in so the answer still reads
 * right after the form is edited.
 */
export function readAnswers(fields: FormField[], get: (k: string) => string | null): { answers: Answer[] } | { error: string } {
  const answers: Answer[] = [];
  for (const f of fields) {
    let v = (get(`q_${f.id}`) ?? "").trim();
    if (f.type === "checkbox") v = v === "on" || v === "true" || v === "ya" ? "Ya" : "";
    if (v.length > MAX_ANSWER) return { error: `Jawaban "${f.label}" terlalu panjang.` };
    if (!v) {
      if (f.required) return { error: `"${f.label}" wajib diisi.` };
      continue;
    }
    if (f.type === "number" && !/^-?\d+([.,]\d+)?$/.test(v)) return { error: `"${f.label}" harus berupa angka.` };
    if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `"${f.label}" harus berupa tanggal.` };
    if (f.type === "select" && !(f.options ?? []).includes(v)) return { error: `Pilihan untuk "${f.label}" tidak dikenal.` };
    answers.push({ id: f.id, label: f.label, value: v });
  }
  return { answers };
}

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
