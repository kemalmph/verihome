"use client";

import { useEffect, useRef } from "react";

/** What the Telegram Login Widget hands the page; the server re-checks `hash`. */
export type TelegramAuth = {
  id: number; first_name?: string; last_name?: string; username?: string;
  photo_url?: string; auth_date: number; hash: string;
};

declare global {
  interface Window { __cosystemTelegramAuth?: (user: TelegramAuth) => void }
}

/**
 * "Hubungkan Telegram": Telegram's own login button for @cosystemcobot
 * (the script draws it in an iframe). It only works on the domain set with
 * BotFather's /setdomain — www.cosystem.co — so elsewhere Telegram shows its
 * own "bot domain invalid" note and the typed username remains the way in.
 *
 * request-access=write asks the person to let the bot message them, so
 * statements and reminders can later be sent over Telegram.
 */
export function TelegramConnect({ bot, value, onChange }: {
  bot: string; value: TelegramAuth | null; onChange: (u: TelegramAuth | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });

  useEffect(() => {
    window.__cosystemTelegramAuth = (u) => latest.current(u);
    const el = box.current;
    if (value || !el) return;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.setAttribute("data-telegram-login", bot);
    s.setAttribute("data-size", "medium");
    s.setAttribute("data-radius", "20");
    s.setAttribute("data-request-access", "write");
    s.setAttribute("data-userpic", "false");
    s.setAttribute("data-onauth", "__cosystemTelegramAuth(user)");
    el.appendChild(s);
    return () => { el.replaceChildren(); };
  }, [bot, value]);

  if (value) {
    const who = value.username ? `@${value.username}` : [value.first_name, value.last_name].filter(Boolean).join(" ");
    return (
      <div key="connected" className="flex flex-wrap items-center gap-2" data-telegram-connected>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft text-success-ink px-3 py-1.5 text-sm font-semibold">
          <span aria-hidden className="material-symbols-outlined text-base">check_circle</span>
          Terhubung: {who}
        </span>
        <button type="button" onClick={() => onChange(null)} className="text-sm text-ink-3 hover:text-ink-2 underline">Lepas</button>
      </div>
    );
  }
  // Its own key: React must not reuse this element for the badge above, or
  // the widget's cleanup would empty the badge.
  return <div key="widget" ref={box} className="min-h-[34px]" data-telegram-widget />;
}
