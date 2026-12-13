"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSiteAccess, siteGuard } from "@/lib/auth/site-access";
import { siteMembership } from "@/lib/auth/member-access";
import { MEMBER_FEATURES } from "@/lib/member/features";
import { memberClaimTargets } from "@/lib/member/bills-read";
import { proofChannels } from "@/lib/member/claims-read";
import { claimableAtSite, claimTargetFor, readClaim, readRejectReason } from "@/lib/member/claim-rules";
import { readPhoto, storeImage, discardPhoto } from "@/lib/coworking/member-photos";
import { explainPaymentChannelError } from "@/lib/coworking/payment-channels";
import { looksLikeUuid } from "@/lib/coworking/resolve";
import { deliverEmail } from "@/lib/email/deliver";

/**
 * Payment proof (20261230090000; phase 6 of docs/rencana-panel-member.md,
 * phase 2 of docs/rencana-pembayaran-site.md).
 *
 *   submitPaymentClaim   the member, from Tagihan. Behind
 *                        MEMBER_FEATURES.paymentProof (checked here, on the
 *                        server). The person and the site come from the
 *                        session's own site_members row; the bill is one of
 *                        theirs (memberClaimTargets), named by a token and
 *                        resolved again here; the channel is one of the
 *                        site's proof channels.
 *   acceptPaymentClaim   staff with site.billing: accept_payment_claim
 *                        records the payment through the usual *_via function
 *                        and marks the claim, in one transaction.
 *   rejectPaymentClaim   staff with site.billing, with a reason for the member.
 */

const MAX_OPEN_CLAIMS = 5;

const jakartaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

export async function submitPaymentClaim(siteId: string, fd: FormData): Promise<{ error: string } | { success: true }> {
  if (!MEMBER_FEATURES.paymentProof) return { error: "Not found." };
  const access = await siteMembership(siteId);
  // An inactive member may still settle what they owe (owner's decision #2).
  if (!access) return { error: "Not found." };
  const key = { userId: access.userId, siteId: access.siteId, memberId: access.memberId };
  const admin = createAdminClient();

  const { count: open } = await admin.from("site_payment_claims")
    .select("id", { count: "exact", head: true })
    .eq("site_id", access.siteId).eq("site_member_id", access.memberId).eq("status", "submitted");
  if ((open ?? 0) >= MAX_OPEN_CLAIMS) {
    return { error: `Masih ada ${open} bukti bayar yang menunggu dicek site. Tunggu sampai dicek dulu.` };
  }

  const channelId = String(fd.get("channel_id") ?? "");
  const channel = looksLikeUuid(channelId) ? (await proofChannels(access.siteId)).find((c) => c.id === channelId) : null;
  if (!channel) return { error: "Pilih kanal tempat Anda membayar." };

  const target = claimTargetFor(fd.get("target"), await memberClaimTargets(key));
  if (!target) return { error: "Pilih tagihan yang Anda bayar." };
  const { data: site } = await admin.from("sites").select("owner_id, name, email").eq("id", access.siteId).maybeSingle();
  const refusal = claimableAtSite(target.kind, !!site?.owner_id);
  if (refusal) return { error: refusal };

  const input = readClaim({ amount: fd.get("amount"), paidOn: fd.get("paid_on"), note: fd.get("note") }, target, jakartaToday());
  if ("error" in input) return { error: input.error };

  const photo = await readPhoto(fd.get("proof"));
  if (!photo) return { error: "Lampirkan foto bukti bayar." };
  if ("error" in photo) return { error: photo.error.replace("Foto", "Foto bukti bayar") };
  const proofKey = await storeImage("payment-proofs", access.siteId, photo);

  const { error } = await admin.from("site_payment_claims").insert({
    site_id: access.siteId,
    channel_id: channel.id,
    site_member_id: access.memberId,
    submitted_by: access.userId,
    target_kind: target.kind,
    reservation_id: target.ids.reservationId ?? null,
    instalment_id: target.ids.instalmentId ?? null,
    membership_id: target.ids.membershipId ?? null,
    amount: input.amount,
    paid_on: input.paidOn,
    proof_key: proofKey,
    note: input.note,
  });
  if (error) {
    await discardPhoto(proofKey);
    return { error: "Bukti bayar tidak bisa dikirim. Coba lagi." };
  }

  // Tell the site, best effort: its contact email, when it has one.
  const to = (site?.email as string | null)?.trim();
  if (to) {
    const { data: me } = await admin.from("users").select("name, email").eq("id", access.userId).maybeSingle();
    const who = (me?.name as string | null) || (me?.email as string | null) || "Seorang member";
    const text = `${who} mengirim bukti bayar ${rp(input.amount)} untuk ${target.label} lewat ${channel.label} (dibayar ${input.paidOn}).\n\n` +
      `Cek dan konfirmasi di Finance › Konfirmasi pembayaran.`;
    await deliverEmail(to, {
      subject: `Bukti bayar baru — ${who}, ${rp(input.amount)}`,
      text,
      html: `<p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n\n/g, "</p><p>")}</p>`,
    }).catch(() => null);
  }

  revalidatePath(`/account/site/${access.siteId}/tagihan`);
  revalidatePath(`/site/${access.site.slug}/finance`);
  return { success: true };
}

/** A database refusal, in words staff can act on. */
function explainAccept(m: string): string {
  if (/claim_already_reviewed/.test(m)) return "Bukti bayar ini sudah dicek.";
  if (/claim_not_found/.test(m)) return "Not found.";
  if (/already_paid/.test(m)) return "Tagihan ini sudah lunas. Tolak bukti bayarnya dengan alasan.";
  const owed = m.match(/overpayment: ([\d.]+)/);
  if (owed) return `Melebihi sisa tagihan (sisa ${rp(Number(owed[1]))}). Tolak dengan alasan, atau catat manual jumlah yang benar.`;
  if (/not_payable/.test(m)) return "Kontrak ini sudah tidak aktif.";
  if (/nothing_to_pay|nothing_owed/.test(m)) return "Tidak ada yang perlu dibayar di tagihan ini sekarang.";
  if (/instalment_not_due/.test(m)) return "Termin ini sudah lunas atau dibatalkan.";
  if (/instalment_amount_mismatch/.test(m)) return "Jumlahnya tidak sama dengan nilai termin.";
  if (/paid_in_future/.test(m)) return "Tanggal bayar di masa depan.";
  if (/on_folio/.test(m)) return "Tagihan ini sekarang ada di folio. Tolak dan minta member mengirim ulang untuk folio.";
  return explainPaymentChannelError(m) ?? m;
}

export async function acceptPaymentClaim(siteId: string, claimId: string) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    if (!looksLikeUuid(String(claimId ?? ""))) return { error: "Not found." };
    const admin = createAdminClient();
    const { data: claim } = await admin.from("site_payment_claims")
      .select("id, target_kind, status").eq("id", claimId).eq("site_id", access.siteId).maybeSingle();
    if (!claim) return { error: "Not found." };
    if (claim.status !== "submitted") return { error: "Bukti bayar ini sudah dicek." };
    // The same rule as recording it by hand (recordFolioPayment, takePayment).
    const { data: site } = await admin.from("sites").select("owner_id, slug").eq("id", access.siteId).maybeSingle();
    if (site?.owner_id && claim.target_kind !== "membership") {
      return { error: "Site ini milik pihak lain. Pembayaran belum bisa dicatat sampai aturan bagi hasilnya diputuskan." };
    }
    const { error } = await admin.rpc("accept_payment_claim", { p_claim_id: claim.id, p_actor: access.actor.userId });
    if (error) return { error: explainAccept(error.message) };
    revalidatePath(`/site/${site?.slug ?? access.siteId}/finance`);
    revalidatePath(`/site/${site?.slug ?? access.siteId}/folio`);
    revalidatePath(`/site/${site?.slug ?? access.siteId}/members`);
    return { success: true as const };
  });
}

export async function rejectPaymentClaim(siteId: string, claimId: string, fd: FormData) {
  return siteGuard(async () => {
    const access = await requireSiteAccess(siteId, "site.billing");
    if (!looksLikeUuid(String(claimId ?? ""))) return { error: "Not found." };
    const reason = readRejectReason(fd.get("reason"));
    if (typeof reason !== "string") return reason;
    const { data, error } = await createAdminClient().from("site_payment_claims")
      .update({ status: "rejected", reject_reason: reason, reviewed_by: access.actor.userId, reviewed_at: new Date().toISOString() })
      .eq("id", claimId).eq("site_id", access.siteId).eq("status", "submitted")
      .select("id");
    if (error) return { error: /claim_already_reviewed/.test(error.message) ? "Bukti bayar ini sudah dicek." : error.message };
    if (!data?.length) return { error: "Bukti bayar ini sudah dicek." };
    revalidatePath(`/site/${access.siteId}/finance`);
    return { success: true as const };
  });
}
