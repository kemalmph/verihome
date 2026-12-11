import "server-only";
import { headers } from "next/headers";

/**
 * The public address of this app, for links that leave the screen — a
 * printed or displayed QR code must never point at localhost.
 * NEXT_PUBLIC_SITE_URL when set, otherwise the request's own host.
 */
export async function publicOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return (process.env.NEXT_PUBLIC_SITE_URL || (host ? `${proto}://${host}` : "")).replace(/\/$/, "");
}
