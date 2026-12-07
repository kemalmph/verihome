import { createAdminClient } from "@/lib/supabase/admin";
import { Resend } from "resend";
import { EMAIL_FROM } from "@/lib/email/from";

type Admin = ReturnType<typeof createAdminClient>;

type Settled =
  | { kind: "consultation"; row: Record<string, unknown> }
  | { kind: "booking" }
  | { kind: "viewing" };

/**
 * Finds whichever record carries this gateway reference and marks it paid.
 * Returns null when nothing matches, which is a real condition worth a 404 —
 * a payment was taken against something we cannot identify.
 */
async function settleByExternalId(admin: Admin, externalId: string): Promise<Settled | null> {
  const { data: consultation } = await admin
    .from("consultations")
    .update({ status: "paid", payment_status: "paid" })
    .eq("payment_external_id", externalId)
    .select("package_type, user_id")
    .maybeSingle();
  if (consultation) return { kind: "consultation", row: consultation };

  const { data: booking } = await admin
    .from("bookings")
    .update({ payment_status: "paid", status: "confirmed", confirmed_at: new Date().toISOString() })
    .eq("payment_external_id", externalId)
    .select("id")
    .maybeSingle();
  if (booking) return { kind: "booking" };

  const { data: viewing } = await admin
    .from("viewings")
    .update({ deposit_paid: true, deposit_paid_at: new Date().toISOString() })
    .eq("payment_external_id", externalId)
    .select("id")
    .maybeSingle();
  if (viewing) return { kind: "viewing" };

  return null;
}

export async function POST(request: Request) {
  const resend = new Resend(process.env.RESEND_API_KEY ?? "dummy");
  // Verify Xendit webhook token
  const token = request.headers.get("x-callback-token");
  if (token !== process.env.XENDIT_WEBHOOK_TOKEN) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json();
  const { external_id: externalId, status, payer_email } = body;

  if (status !== "PAID") {
    return Response.json({ received: true });
  }

  const admin = createAdminClient();

  // A gateway reference can belong to any of the three paid things. They share
  // payment_external_id (migration 019) so this is one lookup shape, not three
  // special cases — and the partial unique index on each makes a replayed
  // webhook settle exactly one row.
  const settled = await settleByExternalId(admin, externalId);
  if (!settled) {
    return new Response("No record matches that reference", { status: 404 });
  }
  if (settled.kind !== "consultation") {
    // Bookings and viewings have their own confirmation paths and no payer
    // email on the webhook payload; marking them paid is the whole job.
    return Response.json({ received: true, settled: settled.kind });
  }
  const consultation = settled.row as { package_type: string; user_id: string };

  const packageLabels: Record<string, string> = {
    basic: "Basic (30 min)",
    premium: "Premium (60 min)",
  };
  const packageLabel = packageLabels[consultation.package_type] ?? consultation.package_type;

  // Send booking confirmation to user
  if (payer_email) {
    await resend.emails.send({
      from: EMAIL_FROM,
      to: payer_email,
      subject: "Your consultation is confirmed — Cosystem",
      html: `
        <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; color: #1b1c1c;">
          <div style="background: #0d2137; padding: 24px 32px; border-radius: 12px 12px 0 0;">
            <p style="color: #9cf4d1; font-weight: 700; font-size: 18px; margin: 0;">Cosystem</p>
          </div>
          <div style="background: #fff; padding: 32px; border: 1px solid #cccccc; border-top: none; border-radius: 0 0 12px 12px;">
            <h2 style="color: #0d2137; margin-top: 0;">Payment received!</h2>
            <p>Your <strong>${packageLabel}</strong> consultation is confirmed.</p>
            <div style="background: #e8f5f0; border-radius: 8px; padding: 16px; margin: 24px 0;">
              <p style="margin: 0 0 8px; font-size: 14px; color: #1a7a5e;"><strong>What's next?</strong></p>
              <p style="margin: 0; font-size: 14px; color: #3e4944;">Our team will contact you within 24 hours to schedule your session via Google Meet or Zoom.</p>
            </div>
            <p style="color: #6e7a74; font-size: 13px;">View your appointment in your <a href="${process.env.NEXT_PUBLIC_SITE_URL}/account/appointments" style="color: #1a7a5e;">dashboard</a>.</p>
          </div>
        </div>
      `,
    }).catch(() => null);
  }

  return Response.json({ received: true });
}
