// Spot Me: calendar output, adapted from Bite Club's 05-code/calendar.ts (RFC 5545, tested there).
//
//   buildFeed         every session one member hosts or joined, served at their private feed URL
//   createFeedToken   the secret part of that URL. Only its hash is stored; "show my link" makes a new one.
//
// DTSTART/DTEND are written in UTC from starts_at, so every calendar app shows the gym's local time
// correctly. Lines are folded at 75 bytes, text is escaped, and cancelled sessions stay in the feed as
// STATUS:CANCELLED for a while so calendar apps remove them instead of keeping a stale copy.

import { createHash, randomBytes } from "node:crypto";

export const SESSION_MINUTES = 90;

/** UTC date-time in iCalendar basic format: 20261119T030000Z */
export const icsUtc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

/** Escape a TEXT value: backslash, semicolon, comma and newlines (RFC 5545 §3.3.11). */
export const escapeText = (s: string) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");

const enc = new TextEncoder();
/** Fold a content line at 75 octets (RFC 5545 §3.1) without splitting a multi-byte character. */
export function foldLine(line: string): string {
  const out: string[] = [];
  let current = "", bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 75) { out.push(current); current = " " + ch; bytes = 1 + n; }
    else { current += ch; bytes += n; }
  }
  out.push(current);
  return out.join("\r\n");
}

export interface FeedSession {
  id: string;
  starts_at: string;
  gym: string;
  focus: string;
  level: string;
  note?: string;
  status: "open" | "cancelled";
  hosting: boolean;
  hostName: string;
  partnerNames: string[];
  updated_at?: string;
}

function vevent(s: FeedSession, now: Date, site: string): string[] {
  const start = new Date(s.starts_at), end = new Date(start.getTime() + SESSION_MINUTES * 60_000);
  const title = `Spot Me: ${s.focus}${s.hosting ? " (hosting)" : ` with ${s.hostName}`}`;
  const who = s.hosting
    ? (s.partnerNames.length ? `Joined: ${s.partnerNames.join(", ")}` : "No one has joined yet")
    : `Host: ${s.hostName}${s.partnerNames.length ? `. Also joined: ${s.partnerNames.join(", ")}` : ""}`;
  const desc = [who, s.note ? `Note: ${s.note}` : "", "Use a spotter on heavy lifts and agree on a meeting spot inside the gym first."].filter(Boolean).join("\n");
  const lines = [
    "BEGIN:VEVENT",
    `UID:${escapeText(s.id)}@spotme`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeText(title)}`,
    `LOCATION:${escapeText(s.gym)}`,
    `DESCRIPTION:${escapeText(desc)}`,
    `STATUS:${s.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    // a new SEQUENCE on every edit, so calendar apps take the change
    `SEQUENCE:${s.updated_at ? Math.floor(Date.parse(s.updated_at) / 1000) % 2147483647 : 0}`,
  ];
  if (site) lines.push(`URL:${site}/#mine`);
  if (s.status !== "cancelled") lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(title)}`, "TRIGGER:-PT1H", "END:VALARM");
  lines.push("END:VEVENT");
  return lines;
}

export function buildFeed(sessions: FeedSession[], opts: { now?: Date; site?: string; name?: string } = {}): string {
  const now = opts.now ?? new Date();
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spot Me//Sessions//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.name ?? "Spot Me sessions")}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    ...sessions.flatMap((s) => vevent(s, now, opts.site ?? "")),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** 32 random bytes, base64url. Save only tokenHash; look up by hashing the token from the URL. */
export function createFeedToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashFeedToken(token) };
}
export const hashFeedToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
