import "server-only";
import { Resend } from "resend";
import { EMAIL_FROM } from "./from";

/**
 * Deliver one email. EMAIL_DELIVERY=log (local tests only) records it as sent
 * without calling Resend; otherwise a missing RESEND_API_KEY is a failure,
 * not a silent success.
 */
export async function deliverEmail(to: string, mail: { subject: string; html: string; text: string }) {
  if (process.env.EMAIL_DELIVERY === "log") {
    console.log(`[email:log] to=${to} subject=${mail.subject}`);
    return { ok: true as const, id: "log" };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false as const, error: "Email belum dikonfigurasi (RESEND_API_KEY belum diset)." };
  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: process.env.BILLING_EMAIL_FROM || EMAIL_FROM,
      to, subject: mail.subject, html: mail.html, text: mail.text,
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, id: data?.id ?? null };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}

