/**
 * Which site events a member sees, and the calendar file for one
 * (docs/rencana-panel-member.md "Subhalaman site → Event", owner's decision #6).
 *
 * Pure functions with no imports, so scripts/test-member-events.js can run them
 * directly. The database query narrows by the same rules (visibility, status,
 * window); these decide the final list and labels, and are what the test pins.
 */

export interface MemberEventRow {
  id: string;
  site_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  host_name: string | null;
  status: string;
  visibility: string;
}

/** Visibility a member may see: never 'internal'. */
export const MEMBER_EVENT_VISIBILITY = ["members", "public"] as const;
/** Days back the "Sudah lewat" tab reaches. */
export const PAST_EVENT_DAYS = 90;
/** A cancelled event stays on the list, labelled, while it is this close. */
export const CANCELLED_SHOWN_DAYS = 7;

const DAY = 86_400_000;

export type MemberEventKind = "upcoming" | "cancelled" | "past";

/**
 * Where an event belongs for a member, or null when they must not see it:
 *   - 'internal' visibility or 'draft' status: never;
 *   - confirmed and not yet ended: upcoming;
 *   - cancelled, starting within the next 7 days: upcoming, labelled
 *     "Dibatalkan" (so nobody turns up to it);
 *   - confirmed or done, ended within the last 90 days: past.
 */
export function classifyMemberEvent(e: Pick<MemberEventRow, "status" | "visibility" | "starts_at" | "ends_at">, now: Date): MemberEventKind | null {
  if (!(MEMBER_EVENT_VISIBILITY as readonly string[]).includes(e.visibility)) return null;
  const t = now.getTime();
  const start = Date.parse(e.starts_at);
  const end = Date.parse(e.ends_at);
  if (e.status === "confirmed" && end > t) return "upcoming";
  if (e.status === "cancelled") {
    return start > t && start - t <= CANCELLED_SHOWN_DAYS * DAY ? "cancelled" : null;
  }
  if ((e.status === "confirmed" || e.status === "done") && end <= t && t - end <= PAST_EVENT_DAYS * DAY) return "past";
  return null;
}

/** Upcoming (with cancelled-soon) ascending; past descending. */
export function splitMemberEvents<T extends MemberEventRow>(rows: T[], now: Date) {
  const upcoming: (T & { cancelled: boolean })[] = [];
  const past: T[] = [];
  for (const r of rows) {
    const k = classifyMemberEvent(r, now);
    if (k === "upcoming" || k === "cancelled") upcoming.push({ ...r, cancelled: k === "cancelled" });
    else if (k === "past") past.push(r);
  }
  upcoming.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  past.sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return { upcoming, past };
}

// ── .ics ────────────────────────────────────────────────────────────────────

const icsStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** RFC 5545 text: escape \ ; , and newlines. */
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 octets are folded with CRLF + space. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let curLen = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (curLen + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; curLen = 0; }
    cur += ch; curLen += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/**
 * One event as an iCalendar file. Only what the member page shows: title,
 * time, the site's name and address, the description. Never attendees or
 * staff notes. A cancelled event goes out as STATUS:CANCELLED.
 */
export function eventIcs(e: Pick<MemberEventRow, "id" | "title" | "description" | "starts_at" | "ends_at" | "status">, site: { name: string; address: string | null }, now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cosystem//Member events//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@cosystem.co`,
    `DTSTAMP:${icsStamp(now.toISOString())}`,
    `DTSTART:${icsStamp(e.starts_at)}`,
    `DTEND:${icsStamp(e.ends_at)}`,
    `SUMMARY:${icsText(e.title)}`,
    `LOCATION:${icsText([site.name, site.address].filter(Boolean).join(", "))}`,
    ...(e.description ? [`DESCRIPTION:${icsText(e.description)}`] : []),
    `STATUS:${e.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
