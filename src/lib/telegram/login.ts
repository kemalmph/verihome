import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram Login Widget (https://core.telegram.org/widgets/login), bot
 * @cosystemcobot. The widget hands the browser a signed record of who logged
 * in; the browser forwards it to us, and we check the signature here with
 * the bot token before trusting any of it:
 *
 *   data_check_string = every field but `hash`, as "key=value", sorted by
 *                       key, joined with "\n"
 *   secret            = SHA-256(bot token)
 *   valid             = hex(HMAC-SHA-256(secret, data_check_string)) == hash
 *
 * and `auth_date` is recent. Env: TELEGRAM_BOT_TOKEN (secret, server only),
 * TELEGRAM_BOT_USERNAME (the bot's name without @, shown to the widget).
 */

/** How old a login may be when the form is sent: someone may take a while to fill it in. */
export const MAX_AGE_SECONDS = 24 * 3600;

export interface TelegramUser { id: number; username: string | null; first_name: string | null }

/** The bot's username when the connect button can work here; null otherwise. */
export function telegramBotUsername(): string | null {
  const name = (process.env.TELEGRAM_BOT_USERNAME ?? "").trim().replace(/^@/, "");
  return name && process.env.TELEGRAM_BOT_TOKEN ? name : null;
}

/**
 * The verified user from a JSON payload the widget produced, or an error in
 * Indonesian. `now` is in seconds (tests pass their own).
 */
export function verifyTelegramLogin(raw: string, now = Math.floor(Date.now() / 1000)):
  TelegramUser | { error: string } {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { error: "Koneksi Telegram belum aktif di sini." };
  let data: Record<string, unknown>;
  try { data = JSON.parse(raw); } catch { return { error: "Verifikasi Telegram gagal. Hubungkan ulang." }; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "Verifikasi Telegram gagal. Hubungkan ulang." };

  const hash = String(data.hash ?? "");
  const check = Object.keys(data).filter((k) => k !== "hash" && data[k] !== undefined && data[k] !== null)
    .sort().map((k) => `${k}=${data[k]}`).join("\n");
  const secret = createHash("sha256").update(token).digest();
  const want = createHmac("sha256", secret).update(check).digest();
  const got = /^[0-9a-f]{64}$/i.test(hash) ? Buffer.from(hash, "hex") : null;
  if (!got || !timingSafeEqual(got, want)) return { error: "Verifikasi Telegram gagal. Hubungkan ulang." };

  const authDate = Number(data.auth_date);
  if (!Number.isFinite(authDate) || now - authDate > MAX_AGE_SECONDS || authDate - now > 300) {
    return { error: "Koneksi Telegram sudah kedaluwarsa. Hubungkan ulang." };
  }
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id <= 0) return { error: "Verifikasi Telegram gagal. Hubungkan ulang." };
  const username = typeof data.username === "string" && /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(data.username) ? data.username : null;
  return { id, username, first_name: typeof data.first_name === "string" ? data.first_name : null };
}
