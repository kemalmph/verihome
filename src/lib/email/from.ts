/**
 * Sender address for every email Cosystem sends through Resend.
 * cosystem.co is verified in Resend (7 Dec 2026), so team@cosystem.co can
 * send to anyone; EMAIL_FROM overrides it per environment.
 */
export const EMAIL_FROM = process.env.EMAIL_FROM || "Cosystem <team@cosystem.co>";
