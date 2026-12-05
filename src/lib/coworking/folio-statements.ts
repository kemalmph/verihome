import { randomBytes } from "node:crypto";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildStatement, loadFolio, type FolioHolder, type FolioStatement } from "@/lib/coworking/folio-read";

/**
 * Sending folio statements (20261207100000, owner 5 Dec 2026).
 *
 *   email      sent through Resend, automatically once a month (cron) or from
 *              the statement page. Recorded as 'sent' or 'failed' with the
 *              reason — never 'sent' when nothing went out.
 *   whatsapp   no WhatsApp API is connected: the staff get a wa.me link with
 *              the message filled in and send it themselves. Recorded as
 *              'prepared'.
 *
 * Both carry a link to /tagihan/<token>, the statement as a page the member
 * can open without an account. The token is 32 random bytes; it opens one
 * holder's statement for one period, and expires.
 *
 * No access check here: the callers (statement-actions.ts, the cron step)
 * do it. Not a "use server" module.
 */

export const STATEMENT_LINK_DAYS = 90;

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const tgl = (ymd: string) =>
  new Date(`${ymd}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export const newStatementToken = () => randomBytes(32).toString("base64url");

export function statementUrl(token: string) {
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${origin}/tagihan/${token}`;
}

/** Who a folio's statement goes to: the member, or the company's PIC. */
export async function statementContact(siteId: string, holder: FolioHolder) {
  const admin = createAdminClient();
  if (holder.kind === "member") {
    const { data: m } = await admin.from("site_members")
      .select("id, users!site_members_user_id_fkey(name, email, phone_whatsapp)")
      .eq("id", holder.id).eq("site_id", siteId).maybeSingle();
    if (!m) return null;
    const u = (Array.isArray(m.users) ? m.users[0] : m.users) as { name: string | null; email: string | null; phone_whatsapp: string | null } | null;
    return { name: u?.name ?? u?.email ?? "Member", email: u?.email ?? null, phone: u?.phone_whatsapp ?? null };
  }
  const { data: g } = await admin.from("site_member_groups")
    .select("name, billing_name, contact_name, contact_email, contact_phone")
    .eq("id", holder.id).eq("site_id", siteId).maybeSingle();
  if (!g) return null;
  return {
    name: (g.contact_name as string | null) ?? (g.billing_name as string | null) ?? (g.name as string),
    email: (g.contact_email as string | null) ?? null,
    phone: (g.contact_phone as string | null) ?? null,
  };
}

/** Indonesian numbers to the international form wa.me wants: 0812… → 62812…. Null when it is not a phone number. */
export function waNumber(phone: string | null): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  d = d.replace(/\D/g, "");
  return d.length >= 9 && d.length <= 15 ? d : null;
}

function billedTo(st: FolioStatement) {
  return st.folio.holder.kind === "group" && st.folio.sub ? st.folio.sub : st.folio.name;
}

export function whatsappText(siteName: string, st: FolioStatement, link: string) {
  return [
    `Halo ${billedTo(st)},`,
    "",
    `Berikut tagihan folio Anda di ${siteName} untuk periode ${tgl(st.from)} – ${tgl(st.to)}.`,
    `Saldo yang harus dibayar: *${rp(st.closing)}*.`,
    "",
    `Rincian tagihan: ${link}`,
    "",
    "Terima kasih.",
  ].join("\n");
}

export function statementEmail(site: { name: string; address: string | null }, st: FolioStatement, link: string) {
  const to = billedTo(st);
  const rows = st.lines.map((l) =>
    `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;white-space:nowrap">${esc(tgl(l.date))}</td>` +
    `<td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(l.description)}</td>` +
    `<td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${l.effect < 0 ? "−" + rp(-l.effect) : l.effect > 0 ? rp(l.effect) : "(" + rp(l.amount) + ")"}</td></tr>`,
  ).join("");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:600px">
<p style="font-size:18px;font-weight:bold;margin:0">${esc(site.name)}</p>
${site.address ? `<p style="color:#666;font-size:13px;margin:2px 0 16px">${esc(site.address)}</p>` : ""}
<p>Kepada ${esc(to)},</p>
<p>Berikut tagihan folio Anda untuk periode <b>${esc(tgl(st.from))} – ${esc(tgl(st.to))}</b>.</p>
<table style="border-collapse:collapse;width:100%;font-size:14px">
<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${esc(tgl(st.from))}</td><td style="padding:6px 8px;border-bottom:1px solid #eee"><b>Saldo awal</b></td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">${rp(st.opening)}</td></tr>
${rows || `<tr><td colspan="3" style="padding:10px 8px;color:#666;text-align:center">Tidak ada transaksi pada periode ini.</td></tr>`}
<tr><td colspan="2" style="padding:10px 8px;font-weight:bold">Saldo akhir — harus dibayar</td><td style="padding:10px 8px;text-align:right;font-weight:bold;font-size:16px">${rp(st.closing)}</td></tr>
</table>
<p style="margin:20px 0"><a href="${esc(link)}" style="background:#1a1a1a;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Lihat / cetak tagihan</a></p>
<p style="color:#666;font-size:12px">Mohon lakukan pembayaran sebesar saldo akhir dan sertakan nama ${st.folio.holder.kind === "group" ? "perusahaan" : "member"} pada keterangan transfer. Tautan tagihan berlaku ${STATEMENT_LINK_DAYS} hari.</p>
</div>`;
  const text = [
    `${site.name}`, "",
    `Kepada ${to},`,
    `Tagihan folio periode ${tgl(st.from)} – ${tgl(st.to)}.`,
    `Saldo awal: ${rp(st.opening)}`,
    ...st.lines.map((l) => `${tgl(l.date)}  ${l.description}  ${l.effect < 0 ? "-" + rp(-l.effect) : rp(l.effect)}`),
    `Saldo akhir — harus dibayar: ${rp(st.closing)}`, "",
    `Rincian: ${link}`,
  ].join("\n");
  return { subject: `Tagihan ${site.name} — ${tgl(st.to)}: ${rp(st.closing)}`, html, text };
}

/**
 * Deliver one email. EMAIL_DELIVERY=log (local tests only) records it as sent
 * without calling Resend; otherwise a missing RESEND_API_KEY is a failure,
 * not a silent success.
 */
async function deliver(to: string, mail: { subject: string; html: string; text: string }) {
  if (process.env.EMAIL_DELIVERY === "log") {
    console.log(`[email:log] to=${to} subject=${mail.subject}`);
    return { ok: true as const, id: "log" };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false as const, error: "Email belum dikonfigurasi (RESEND_API_KEY belum diset)." };
  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: process.env.BILLING_EMAIL_FROM ?? "Cosystem <onboarding@resend.dev>",
      to, subject: mail.subject, html: mail.html, text: mail.text,
    });
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, id: data?.id ?? null };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}

export interface SendInput {
  siteId: string;
  holder: FolioHolder;
  from: string;
  to: string;
  trigger: "auto" | "manual";
  /** First day of the month, for an automatic send. */
  periodMonth?: string | null;
  actor?: string | null;
}

export type SendOutcome =
  | { ok: true; status: "sent" | "prepared"; id: string; recipient: string; link: string; amount: number; waUrl?: string }
  | { ok: false; error: string; id?: string; skipped?: boolean };

async function prepare(input: SendInput) {
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("name, address").eq("id", input.siteId).maybeSingle();
  const folio = site ? await loadFolio(input.siteId, input.holder) : null;
  const contact = folio ? await statementContact(input.siteId, input.holder) : null;
  if (!site || !folio || !contact) return null;
  return { site: site as { name: string; address: string | null }, st: buildStatement(folio, input.from, input.to), contact };
}

function sendRow(input: SendInput, channel: "email" | "whatsapp", recipient: string, amount: number, status: string) {
  return {
    site_id: input.siteId,
    site_member_id: input.holder.kind === "member" ? input.holder.id : null,
    group_id: input.holder.kind === "group" ? input.holder.id : null,
    channel, trigger: input.trigger, period_month: input.periodMonth ?? null,
    period_from: input.from, period_to: input.to,
    recipient, amount, token: newStatementToken(),
    expires_at: new Date(Date.now() + STATEMENT_LINK_DAYS * 86_400_000).toISOString(),
    status, sent_by: input.actor ?? null,
  };
}

/** Email one folio's statement and record it. */
export async function emailStatement(input: SendInput): Promise<SendOutcome> {
  const p = await prepare(input);
  if (!p) return { ok: false, error: "Not found." };
  if (!p.contact.email) {
    return { ok: false, error: input.holder.kind === "group" ? "Grup ini belum punya email PIC." : "Member ini belum punya email.", skipped: true };
  }
  const admin = createAdminClient();
  // Claim first: an automatic send for this folio and month that is already
  // sending or sent makes this insert fail on folio_statement_sends_auto_once.
  const row = sendRow(input, "email", p.contact.email, p.st.closing, "sending");
  const { data: rec, error } = await admin.from("folio_statement_sends").insert(row).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Sudah dikirim bulan ini.", skipped: true };
    return { ok: false, error: error.message };
  }
  const link = statementUrl(row.token);
  const res = await deliver(p.contact.email, statementEmail(p.site, p.st, link));
  await admin.from("folio_statement_sends").update(res.ok
    ? { status: "sent", provider_id: res.id }
    : { status: "failed", error: res.error }).eq("id", rec.id);
  if (!res.ok) return { ok: false, error: res.error, id: rec.id };
  return { ok: true, status: "sent", id: rec.id, recipient: p.contact.email, link, amount: p.st.closing };
}

/** A WhatsApp message to send by hand: recorded as prepared, with its wa.me link. */
export async function prepareWhatsappStatement(input: SendInput): Promise<SendOutcome> {
  const p = await prepare(input);
  if (!p) return { ok: false, error: "Not found." };
  const wa = waNumber(p.contact.phone);
  if (!wa) {
    return { ok: false, error: input.holder.kind === "group" ? "Grup ini belum punya nomor telepon PIC yang valid." : "Member ini belum punya nomor WhatsApp yang valid." };
  }
  const row = sendRow({ ...input, trigger: "manual", periodMonth: null }, "whatsapp", `+${wa}`, p.st.closing, "prepared");
  const { data: rec, error } = await createAdminClient().from("folio_statement_sends").insert(row).select("id").single();
  if (error) return { ok: false, error: error.message };
  const link = statementUrl(row.token);
  const waUrl = `https://wa.me/${wa}?text=${encodeURIComponent(whatsappText(p.site.name, p.st, link))}`;
  return { ok: true, status: "prepared", id: rec.id, recipient: `+${wa}`, link, amount: p.st.closing, waUrl };
}

/** Previous month's first day → today: what a monthly statement covers. */
export function monthlyWindow(today: string) {
  const [y, m] = today.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
  return { from: prev, to: today, periodMonth: `${today.slice(0, 8)}01` };
}

/** A sent statement by its link token, while it is valid; null otherwise. */
export async function statementByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return null;
  const { data } = await createAdminClient().from("folio_statement_sends")
    .select("site_id, site_member_id, group_id, period_from, period_to")
    .eq("token", token).neq("status", "failed").gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data;
}
