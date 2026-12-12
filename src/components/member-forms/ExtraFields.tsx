"use client";

import { flow } from "@/components/checkout/styles";
import type { FormField } from "@/lib/coworking/member-forms";

/**
 * A form's extra questions, as the public page shows them (`q_<id>`; read
 * back by readAnswers). Shared by the member signup form (20261207090000)
 * and the guest form (20261228090000).
 */
export function ExtraFields({ fields }: { fields: FormField[] }) {
  return (
    <>
      {fields.map((f) => (
        f.type === "checkbox" ? (
          <label key={f.id} className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" name={`q_${f.id}`} required={f.required} className="accent-brand mt-1" />
            <span>{f.label}{f.required && <span className="text-brand-ink"> *</span>}</span>
          </label>
        ) : (
          <label key={f.id} className="block">
            <span className={flow.label}>{f.label}{f.required && <span className="text-brand-ink"> *</span>}</span>
            {f.type === "textarea" ? (
              <textarea name={`q_${f.id}`} rows={3} required={f.required} maxLength={2000} className={flow.textarea} />
            ) : f.type === "select" ? (
              <select name={`q_${f.id}`} required={f.required} defaultValue="" className={flow.field}>
                <option value="">— pilih —</option>
                {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input name={`q_${f.id}`} required={f.required} maxLength={2000}
                type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                step={f.type === "number" ? "any" : undefined} className={flow.field} />
            )}
          </label>
        )
      ))}
    </>
  );
}
