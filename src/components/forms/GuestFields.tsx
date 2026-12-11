import { GUEST_LIMITS } from "@/lib/coworking/guest-limits";

/**
 * A guest's fields (owner, 11 Dec 2026): full name and email required;
 * nickname, company, job title / skill, phone and social media optional. `prefix` names them
 * for the form that holds them ("guest_" in the booking form).
 */
export function GuestFields({
  prefix = "", inputCls, labelCls, values,
}: {
  prefix?: string;
  inputCls: string;
  labelCls: string;
  values?: Partial<Record<"full_name" | "email" | "nickname" | "company" | "profession" | "phone" | "social_media", string | null>>;
}) {
  const f = (k: keyof typeof GUEST_LIMITS | "email", label: string, opts: { required?: boolean; type?: string; placeholder?: string } = {}) => (
    <label className="block" key={k}>
      <span className={labelCls}>{label}{opts.required ? "" : " (opsional)"}</span>
      <input
        name={`${prefix}${k}`}
        type={opts.type ?? "text"}
        required={opts.required}
        maxLength={k === "email" ? 320 : GUEST_LIMITS[k]}
        defaultValue={values?.[k as keyof NonNullable<typeof values>] ?? ""}
        placeholder={opts.placeholder}
        className={inputCls}
      />
    </label>
  );
  return (
    <>
      {f("full_name", "Nama lengkap", { required: true })}
      {f("email", "Email", { required: true, type: "email" })}
      {f("nickname", "Nama panggilan")}
      {f("company", "Perusahaan")}
      {f("profession", "Jabatan / Skill", { placeholder: "Desainer, developer, marketing manager…" })}
      {f("phone", "Telepon / WhatsApp", { type: "tel" })}
      {f("social_media", "Sosial media", { placeholder: "@instagram, LinkedIn, …" })}
    </>
  );
}
