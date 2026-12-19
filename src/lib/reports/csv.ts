/**
 * CSV for an accountant: amounts as plain integers (no separators, symbol or
 * parentheses — formatting makes a spreadsheet read a number as text), and a
 * BOM so Excel opens UTF-8 Indonesian text correctly.
 */
export function csv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
