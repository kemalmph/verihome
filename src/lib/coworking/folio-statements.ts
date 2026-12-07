import { randomBytes } from "node:crypto";
import { deliverEmail as deliver } from "@/lib/email/deliver";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildStatement, loadFolio, type FolioHolder, type FolioStatement } from "@/lib/coworking/folio-read";
import { sendTelegramMessage, tgEsc } from "@/lib/telegram/bot";
import { telegramShareUrl } from "@/lib/telegram/share";

/**
 * Sending folio statements (20261207100000, owner 5 Dec 2026).
 *
 *   email      sent through Resend, automatically once a month (cron) or from
 *              the statement page. Recorded as 'sent' or 'failed' with the
 *              reason — never 'sent' when nothing went out.
 *   telegram   (20261209090000, owner 6 Dec 2026, replacing WhatsApp) sent
 *              by the bot when the member connected their Telegram with the
 *              login button (verified telegram_id) — automatically with the
 *              monthly email, or from the statement page. Otherwise (a team,
 *              or a member who only typed a username) the staff get a
 *              t.me/share link with the message filled in and send it
 *              themselves: recorded as 'prepared'.
 *   whatsapp   no longer offered; old rows stay as history.
 *
 * Purpose 'statement' is the statement itself; 'reminder' is the payment
 * reminder sent mid-month to folios still owing (cron step
 * send-folio-reminders).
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
      // Telegram is the account's (20261216090000); only a verified id is sent to.
      .select("id, users!site_members_user_id_fkey(name, email, phone_whatsapp, telegram, telegram_id)")
      .eq("id", holder.id).eq("site_id", siteId).maybeSingle();
    if (!m) return null;
    const u = (Array.isArray(m.users) ? m.users[0] : m.users) as {
      name: string | null; email: string | null; phone_whatsapp: string | null;
      telegram: string | null; telegram_id: number | null;
    } | null;
    return {
      name: u?.name ?? u?.email ?? "Member", email: u?.email ?? null, phone: u?.phone_whatsapp ?? null,
      telegram: u?.telegram ?? null, telegramId: u?.telegram_id ?? null,
    };
  }
  const { data: g } = await admin.from("site_member_groups")
    .select("name, billing_name, contact_name, contact_email, contact_phone")
    .eq("id", holder.id).eq("site_id", siteId).maybeSingle();
  if (!g) return null;
  return {
    name: (g.contact_name as string | null) ?? (g.billing_name as string | null) ?? (g.name as string),
    email: (g.contact_email as string | null) ?? null,
    phone: (g.contact_phone as string | null) ?? null,
    telegram: null as string | null, telegramId: null as number | null,
  };
}

function billedTo(st: FolioStatement) {
  return st.folio.holder.kind === "group" && st.folio.sub ? st.folio.sub : st.folio.name;
}

export type Purpose = "statement" | "reminder";

/** The bot's message (HTML parse mode). */
export function telegramText(siteName: string, st: FolioStatement, link: string, purpose: Purpose = "statement") {
  return [
    `Halo ${tgEsc(billedTo(st))},`,
    "",
    purpose === "reminder"
      ? `<b>Pengingat pembayaran</b> — tagihan folio Anda di ${tgEsc(siteName)} masih belum lunas.`
      : `Berikut tagihan folio Anda di ${tgEsc(siteName)} untuk periode ${tgl(st.from)} – ${tgl(st.to)}.`,
    `Saldo yang harus dibayar: <b>${rp(st.closing)}</b>.`,
    "",
    `Rincian tagihan: ${tgEsc(link)}`,
    "",
    purpose === "reminder" ? "Abaikan pesan ini bila sudah membayar. Terima kasih." : "Terima kasih.",
  ].join("\n");
}

/** The same message as plain text, for a share link the staff send by hand. */
export function telegramShareText(siteName: string, st: FolioStatement, purpose: Purpose = "statement") {
  return [
    `Halo ${billedTo(st)},`,
    purpose === "reminder"
      ? `Pengingat: tagihan folio Anda di ${siteName} masih belum lunas.`
      : `Berikut tagihan folio Anda di ${siteName} untuk periode ${tgl(st.from)} – ${tgl(st.to)}.`,
    `Saldo yang harus dibayar: ${rp(st.closing)}. Rincian di tautan ini.`,
  ].join("\n");
}

export function statementEmail(site: { name: string; address: string | null }, st: FolioStatement, link: string, purpose: Purpose = "statement") {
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
${purpose === "reminder" ? `<p><b>Pengingat pembayaran:</b> tagihan di bawah ini masih belum lunas. Abaikan email ini bila sudah membayar.</p>` : ""}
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
  const subject = `Tagihan ${site.name} — ${tgl(st.to)}: ${rp(st.closing)}`;
  return { subject: purpose === "reminder" ? `Pengingat: ${subject}` : subject, html, text };
}

export interface SendInput {
  siteId: string;
  holder: FolioHolder;
  from: string;
  to: string;
  trigger: "auto" | "manual";
  /** First day of the month, for an automatic send. */
  periodMonth?: string | null;
  purpose?: Purpose;
  actor?: string | null;
}

export type SendOutcome =
  | { ok: true; status: "sent" | "prepared"; id: string; recipient: string; link: string; amount: number; shareUrl?: string }
  | { ok: false; error: string; id?: string; skipped?: boolean };

async function prepare(input: SendInput) {
  const admin = createAdminClient();
  const { data: site } = await admin.from("sites").select("name, address").eq("id", input.siteId).maybeSingle();
  const folio = site ? await loadFolio(input.siteId, input.holder) : null;
  const contact = folio ? await statementContact(input.siteId, input.holder) : null;
  if (!site || !folio || !contact) return null;
  return { site: site as { name: string; address: string | null }, st: buildStatement(folio, input.from, input.to), contact };
}

function sendRow(input: SendInput, channel: "email" | "telegram", recipient: string, amount: number, status: string) {
  return {
    site_id: input.siteId,
    site_member_id: input.holder.kind === "member" ? input.holder.id : null,
    group_id: input.holder.kind === "group" ? input.holder.id : null,
    channel, purpose: input.purpose ?? "statement", trigger: input.trigger, period_month: input.periodMonth ?? null,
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
    return { ok: false, error: input.holder.kind === "group" ? "Team ini belum punya email PIC." : "Member ini belum punya email.", skipped: true };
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
  const res = await deliver(p.contact.email, statementEmail(p.site, p.st, link, input.purpose));
  await admin.from("folio_statement_sends").update(res.ok
    ? { status: "sent", provider_id: res.id }
    : { status: "failed", error: res.error }).eq("id", rec.id);
  if (!res.ok) return { ok: false, error: res.error, id: rec.id };
  return { ok: true, status: "sent", id: rec.id, recipient: p.contact.email, link, amount: p.st.closing };
}

/**
 * Send one folio's statement (or reminder) by the bot, and record it. Only
 * to a member who connected Telegram with the login button; anyone else is
 * "skipped" — use prepareTelegramShare instead.
 */
export async function telegramStatement(input: SendInput): Promise<SendOutcome> {
  const p = await prepare(input);
  if (!p) return { ok: false, error: "Not found." };
  if (!p.contact.telegramId) {
    return {
      ok: false, skipped: true,
      error: input.holder.kind === "group"
        ? "Team dikirimi lewat tautan Telegram, bukan bot."
        : "Member ini belum menghubungkan akun Telegram-nya.",
    };
  }
  const admin = createAdminClient();
  const recipient = p.contact.telegram ? `@${p.contact.telegram}` : `Telegram ${p.contact.telegramId}`;
  const row = sendRow(input, "telegram", recipient, p.st.closing, "sending");
  const { data: rec, error } = await admin.from("folio_statement_sends").insert(row).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Sudah dikirim bulan ini.", skipped: true };
    return { ok: false, error: error.message };
  }
  const link = statementUrl(row.token);
  const res = await sendTelegramMessage(p.contact.telegramId, telegramText(p.site.name, p.st, link, input.purpose));
  await admin.from("folio_statement_sends").update(res.ok
    ? { status: "sent", provider_id: res.id }
    : { status: "failed", error: res.error }).eq("id", rec.id);
  if (!res.ok) return { ok: false, error: res.error, id: rec.id };
  return { ok: true, status: "sent", id: rec.id, recipient, link, amount: p.st.closing };
}

/**
 * A Telegram share link with the statement filled in, for the staff to send
 * by hand to whoever they choose (a team's PIC, a member without a
 * connected account). Recorded as 'prepared'.
 */
export async function prepareTelegramShare(input: SendInput): Promise<SendOutcome> {
  const p = await prepare(input);
  if (!p) return { ok: false, error: "Not found." };
  const recipient = p.contact.telegram ? `@${p.contact.telegram}` : `${p.contact.name} (dibagikan)`;
  const row = sendRow({ ...input, trigger: "manual", periodMonth: null }, "telegram", recipient, p.st.closing, "prepared");
  const { data: rec, error } = await createAdminClient().from("folio_statement_sends").insert(row).select("id").single();
  if (error) return { ok: false, error: error.message };
  const link = statementUrl(row.token);
  const shareUrl = telegramShareUrl(link, telegramShareText(p.site.name, p.st, input.purpose));
  return { ok: true, status: "prepared", id: rec.id, recipient, link, amount: p.st.closing, shareUrl };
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
