import "server-only";

/**
 * Messages from the bot (@cosystemcobot) to one person, through the Bot API
 * sendMessage. The bot may write only to someone who connected their
 * Telegram with the login button (it asks for permission to message them),
 * so the receiver is always a verified telegram_id, never a typed username.
 *
 * TELEGRAM_DELIVERY=log (local tests only) records the message as sent
 * without calling Telegram. Without TELEGRAM_BOT_TOKEN a send is a failure
 * with its reason, never a silent success.
 */

export type BotResult = { ok: true; id: string } | { ok: false; error: string };

/** Escape for parse_mode HTML. */
export const tgEsc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export async function sendTelegramMessage(chatId: number | string, html: string): Promise<BotResult> {
  if (process.env.TELEGRAM_DELIVERY === "log") {
    console.log(`[telegram:log] chat=${chatId} text=${html.split("\n")[0]}`);
    return { ok: true, id: "log" };
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, error: "Telegram belum dikonfigurasi (TELEGRAM_BOT_TOKEN belum diset)." };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json().catch(() => null) as
      { ok?: boolean; description?: string; result?: { message_id?: number } } | null;
    if (!res.ok || !body?.ok) {
      const why = body?.description ?? `HTTP ${res.status}`;
      // 403: the person blocked the bot or never allowed it to write.
      return { ok: false, error: res.status === 403 ? `Bot tidak boleh mengirim ke akun ini (${why}).` : why };
    }
    return { ok: true, id: String(body.result?.message_id ?? "") };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
