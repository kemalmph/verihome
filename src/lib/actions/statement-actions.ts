"use server";

import { revalidatePath } from "next/cache";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import type { FolioHolder } from "@/lib/coworking/folio-read";
import { emailStatement, jakartaToday, prepareTelegramShare, telegramStatement } from "@/lib/coworking/folio-statements";

/**
 * Sending folio statements from the app (20261207100000).
 *
 *   sendFolioStatementEmail       site.billing — email it now.
 *   sendFolioStatementTelegram    site.billing — by the bot, to a member who
 *                                 connected Telegram (20261209090000).
 *   prepareFolioStatementTelegramShare
 *                                 site.billing — a t.me/share link with the
 *                                 message filled in; the staff pick the chat.
 *   (each takes purpose=reminder for a payment reminder instead)
 *   listStatementSends            site.billing or site.members — history.
 *   setFolioStatementAuto         site.billing — the monthly email on or off.
 *
 * The holder is checked against the site in the database: another site's
 * member or group is not-found.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function readInput(fd: FormData) {
  const kind = String(fd.get("holder_kind") ?? "");
  const id = String(fd.get("holder_id") ?? "");
  if ((kind !== "member" && kind !== "group") || !looksLikeUuid(id)) return null;
  const today = jakartaToday();
  const from = String(fd.get("from") ?? "");
  const to = String(fd.get("to") ?? "");
  const f = DATE.test(from) ? from : `${today.slice(0, 8)}01`;
  const t = DATE.test(to) && to >= f && to <= today ? to : today;
  const purpose = fd.get("purpose") === "reminder" ? "reminder" as const : "statement" as const;
  return { holder: { kind, id } as FolioHolder, from: f, to: t, purpose };
}

export async function sendFolioStatementEmail(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    const input = readInput(fd);
    if (!input) return { error: "Not found." };
    const res = await emailStatement({ siteId, ...input, trigger: "manual", actor: access.actor.userId });
    revalidatePath(`/site/${siteId}/folio`);
    if (!res.ok) return { error: res.error === "Not found." ? res.error : `Email tidak terkirim: ${res.error}` };
    return { success: true as const, recipient: res.recipient };
  });
}

export async function sendFolioStatementTelegram(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    const input = readInput(fd);
    if (!input) return { error: "Not found." };
    const res = await telegramStatement({ siteId, ...input, trigger: "manual", actor: access.actor.userId });
    revalidatePath(`/site/${siteId}/folio`);
    if (!res.ok) return { error: res.error === "Not found." || ("skipped" in res && res.skipped) ? res.error : `Telegram tidak terkirim: ${res.error}` };
    return { success: true as const, recipient: res.recipient };
  });
}

export async function prepareFolioStatementTelegramShare(siteId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    const input = readInput(fd);
    if (!input) return { error: "Not found." };
    const res = await prepareTelegramShare({ siteId, ...input, trigger: "manual", actor: access.actor.userId });
    if (!res.ok) return { error: res.error };
    return { success: true as const, url: res.shareUrl!, recipient: res.recipient };
  });
}

export interface StatementSendRow {
  id: string;
  channel: "email" | "whatsapp" | "telegram";
  purpose: "statement" | "reminder";
  trigger: "auto" | "manual";
  recipient: string;
  amount: number;
  period_from: string;
  period_to: string;
  status: "sending" | "sent" | "failed" | "prepared";
  error: string | null;
  created_at: string;
}

export async function listStatementSends(siteId: string, holder: FolioHolder): Promise<StatementSendRow[]> {
  await requireSiteAccess(siteId, ["site.billing", "site.members"]);
  if (!looksLikeUuid(holder.id)) return [];
  const { data } = await createAdminClient().from("folio_statement_sends")
    .select("id, channel, purpose, trigger, recipient, amount, period_from, period_to, status, error, created_at")
    .eq("site_id", siteId).eq(holder.kind === "member" ? "site_member_id" : "group_id", holder.id)
    .order("created_at", { ascending: false }).limit(20);
  return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as StatementSendRow[];
}

export async function getFolioStatementAuto(siteId: string): Promise<boolean> {
  await requireSiteAccess(siteId, ["site.billing", "site.members"]);
  const { data } = await createAdminClient().from("sites").select("folio_statement_auto").eq("id", siteId).maybeSingle();
  return data?.folio_statement_auto !== false;
}

export async function setFolioStatementAuto(siteId: string, on: boolean) {
  return siteGuard(async () => {
    await requireSiteAccess(siteId, "site.billing");
    const { error } = await createAdminClient().from("sites").update({ folio_statement_auto: on === true }).eq("id", siteId);
    if (error) return { error: error.message };
    revalidatePath(`/site/${siteId}/folio`);
    return { success: true as const };
  });
}
