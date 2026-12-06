/**
 * A Telegram "share" link: opens Telegram with the URL and message filled
 * in; the person picks the chat to send it to. Used where the receiver has
 * no connected Telegram account the bot could write to (staff invites, the
 * signup-form link, a team's statement). Pure — safe in client components.
 */
export function telegramShareUrl(url: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}
