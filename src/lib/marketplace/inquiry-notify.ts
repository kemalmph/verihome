import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverEmail } from "@/lib/email/deliver";
import { sendTelegramMessage, tgEsc } from "@/lib/telegram/bot";
import { publicOrigin } from "@/lib/server/public-origin";

type Admin = ReturnType<typeof createAdminClient>;

const KIND_LABEL: Record<string, string> = { visit: "Minta kunjungan", quote: "Minta penawaran", other: "Pertanyaan" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Tell a site's staff about a new inquiry (Tahap 2): an email to the site's
 * address (sites.email), and a bot message to each person who works the desk
 * there — the owner, superstaff and front office — and has connected
 * Telegram. Once per inquiry: notified_at is claimed first with a conditional
 * update, so a retry or a second call sends nothing. A failed channel does
 * not undo the inquiry; it is reported back for the log.
 */
export async function notifyNewInquiry(admin: Admin, inquiryId: string): Promise<{ sent: string[]; failed: string[] }> {
  const sent: string[] = [];
  const failed: string[] = [];
  const { data: claimed } = await admin.from("site_inquiries")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", inquiryId).is("notified_at", null)
    .select("id, site_id, kind, preferred_date, message, unit_id, plan_id, site_guests!site_inquiries_guest_fkey(full_name, email, phone)")
    .maybeSingle();
  if (!claimed) return { sent, failed };

  const siteId = claimed.site_id as string;
  const guest = (Array.isArray(claimed.site_guests) ? claimed.site_guests[0] : claimed.site_guests) as
    { full_name: string; email: string; phone: string | null } | null;
  const [{ data: site }, { data: unit }, { data: plan }, { data: staff }, origin] = await Promise.all([
    admin.from("sites").select("name, slug, email, owner_id, owners(user_id)").eq("id", siteId).maybeSingle(),
    claimed.unit_id ? admin.from("lettable_units").select("name").eq("id", claimed.unit_id).maybeSingle() : Promise.resolve({ data: null }),
    claimed.plan_id ? admin.from("membership_plans").select("name").eq("id", claimed.plan_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("site_staff").select("user_id").eq("site_id", siteId).in("role", ["superstaff", "front_office"]),
    publicOrigin(),
  ]);
  if (!site) return { sent, failed };

  const what = [KIND_LABEL[claimed.kind as string] ?? "Permintaan", unit?.name ?? plan?.name ?? null].filter(Boolean).join(" · ");
  const link = `${origin}/site/${site.slug}/permintaan`;
  const lines = [
    `Permintaan baru dari marketplace di ${site.name}`,
    what,
    `${guest?.full_name ?? "—"} · ${guest?.email ?? "—"}${guest?.phone ? ` · WA ${guest.phone}` : ""}`,
    claimed.preferred_date ? `Tanggal yang diinginkan: ${claimed.preferred_date}` : null,
    claimed.message ? `Pesan: ${claimed.message}` : null,
  ].filter(Boolean) as string[];

  if (site.email) {
    const r = await deliverEmail(site.email as string, {
      subject: `Permintaan baru: ${what} — ${site.name}`,
      text: `${lines.join("\n")}\n\nTindak lanjuti di ${link}`,
      html: `${lines.map((l, i) => (i === 0 ? `<p><strong>${esc(l)}</strong></p>` : `<p>${esc(l)}</p>`)).join("")}<p><a href="${esc(link)}">Buka daftar permintaan</a></p>`,
    });
    (r.ok ? sent : failed).push(r.ok ? "email" : `email: ${r.error}`);
  }

  const owner = (Array.isArray(site.owners) ? site.owners[0] : site.owners) as { user_id: string | null } | null;
  const userIds = [...new Set([...(staff ?? []).map((s) => s.user_id as string), owner?.user_id].filter(Boolean) as string[])];
  if (userIds.length) {
    const { data: users } = await admin.from("users").select("id, telegram_id").in("id", userIds).not("telegram_id", "is", null);
    const html = `<b>${tgEsc(lines[0])}</b>\n${lines.slice(1).map(tgEsc).join("\n")}\n\n${tgEsc(link)}`;
    for (const u of users ?? []) {
      const r = await sendTelegramMessage(u.telegram_id as number, html);
      (r.ok ? sent : failed).push(r.ok ? "telegram" : `telegram: ${r.error}`);
    }
  }
  return { sent, failed };
}
