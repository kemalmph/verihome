import { redirect } from "next/navigation";

/**
 * Was a placeholder with a made-up consultation (docs/rencana-panel-member.md:
 * "/account/appointments … dibuang"). Kept as a redirect only because old
 * emails and the consultation form still link here.
 */
export default function AppointmentsGone() {
  redirect("/account");
}
