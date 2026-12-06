/* Spot Me: the rules every part of the app agrees on.

   This file is loaded by the browser (js/board.js) and, as an identical copy, by the
   server (server/functions/_shared/levels.js). `npm test` fails if the two copies drift.
   Plain ES module, no dependencies, no DOM. */

export const LEVELS = [
  { id: "beginner", name: "Beginner", plate: "green", blurb: "Under a year of training, still learning form" },
  { id: "intermediate", name: "Intermediate", plate: "yellow", blurb: "1–3 years of consistent training, solid form" },
  { id: "advanced", name: "Advanced", plate: "blue", blurb: "Strong numbers, follows a structured program" },
  { id: "elite", name: "Elite", plate: "red", blurb: "Competing or close to competitive" },
];

export const FOCUS = ["Push", "Pull", "Legs", "Upper", "Lower", "Full body", "Powerlifting", "Olympic lifts", "Arms & shoulders", "Test day"];
/** A Test Day is a meetup where the host records everyone's best single lift (and mile) and another attendee confirms it. */
export const TEST_DAY = "Test day";

/** Who a session is open to. Women-only and men-only sessions check the joiner's profile. */
export const OPEN_TO = [
  { id: "everyone", name: "Everyone" },
  { id: "women", name: "Women only", sex: "female" },
  { id: "men", name: "Men only", sex: "male" },
];
/** Can someone with this profile sex join? Everyone-sessions: yes. Others need a matching sex on the profile. */
export const canJoinOpenTo = (openTo, sex) => !openTo || openTo === "everyone" || (OPEN_TO.find((o) => o.id === openTo) || {}).sex === sex;

export const LIMITS = { gym: 60, note: 160, name: 40, reason: 280, partnersMin: 1, partnersMax: 4, testDayMax: 12, daysAhead: 60 };

export const levelIndex = (id) => LEVELS.findIndex((l) => l.id === id);
export const levelById = (id) => LEVELS.find((l) => l.id === id) || null;

/** True when two levels are the same or one step apart ("Near my level"). */
export const isNear = (a, b) => {
  const i = levelIndex(a), j = levelIndex(b);
  return i >= 0 && j >= 0 && Math.abs(i - j) <= 1;
};

/**
 * The optional level estimator. Bodyweight and the three best lifts, all in the same unit (kg or lb: it's a ratio).
 * total / bodyweight: under 3 Beginner, 3 up to 4.5 Intermediate, 4.5 up to 6 Advanced, 6 and up Elite.
 * Returns null until every number is a sensible positive value.
 */
export function estimateLevel(bodyweight, squat, bench, deadlift) {
  const n = [bodyweight, squat, bench, deadlift].map(Number);
  if (n.some((v) => !Number.isFinite(v) || v <= 0 || v > 2000)) return null;
  const total = n[1] + n[2] + n[3];
  const ratio = total / n[0];
  const id = ratio < 3 ? "beginner" : ratio < 4.5 ? "intermediate" : ratio < 6 ? "advanced" : "elite";
  return { level: id, ratio: Math.round(ratio * 100) / 100, total };
}

/* ── time ── */

const pad = (n) => String(n).padStart(2, "0");

/** "6:00 PM" from minutes after midnight. */
export const fmtTime = (min) => `${(Math.floor(min / 60) % 12) || 12}:${pad(min % 60)} ${min >= 720 ? "PM" : "AM"}`;

/** "YYYY-MM-DD" for a Date, in the given IANA time zone (the viewer's own when tz is omitted). */
export function ymdIn(d, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const zoneMinutes = (d, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 6e4;
};

/** The real moment a wall-clock date + minutes happens in a time zone (handles daylight saving). */
export function instantIn(date, min, tz) {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, min);
  const off = zoneMinutes(new Date(guess), tz) - guess / 6e4;
  const t = new Date(guess - off * 6e4);
  const off2 = zoneMinutes(t, tz) - t.getTime() / 6e4;
  return off2 === off ? t : new Date(guess - off2 * 6e4);
}

/** "Today 6:00 PM", "Tomorrow 7:30 AM", "Sat, Dec 12 · 6:00 PM". The session's own wall-clock time. */
export function whenLabel(date, min, now = new Date(), tz) {
  const today = ymdIn(now, tz);
  const tomorrow = ymdIn(new Date(now.getTime() + 864e5), tz);
  if (date === today) return `Today ${fmtTime(min)}`;
  if (date === tomorrow) return `Tomorrow ${fmtTime(min)}`;
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${day} · ${fmtTime(min)}`;
}

/* ── input checks (the server runs the same ones; it never trusts the page) ── */

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max + 1);
const validTz = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch (_e) { return false; } };

/**
 * Contact details on the public board (after Bite Club's review-solicitation check, which returns the exact
 * phrase so the form can point to it). Phone numbers, emails, links and @handles stay off the board:
 * partners meet at the gym, and nobody's number ends up in a public post.
 */
const CONTACT = [
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,                                        // email
  /\b(?:https?:\/\/|www\.)\S+/i,                                        // link
  /\b[a-z0-9-]+\.(?:com|net|org|io|co|me|app|gg|ly|tv)\b(?:\/\S*)?/i,     // bare domain
  /(?:\+?\d[\s().-]*){7,}/,                                             // phone-like run of 7+ digits
  /(?:^|\s)@[a-z0-9_.]{3,}/i,                                           // @handle
];
export function contactIn(text) {
  const t = String(text || "");
  for (const re of CONTACT) { const m = re.exec(t); if (m) return m[0].trim(); }
  return "";
}

/**
 * Checks a posted or edited session. Returns { ok: true, value } or { ok: false, reason, field }.
 * value.starts_at is the ISO instant, worked out from date + start_min in the poster's time zone.
 */
export function checkSession(input, now = new Date()) {
  const s = input || {};
  const level = String(s.level ?? "");
  if (levelIndex(level) < 0) return { ok: false, reason: "Pick a level.", field: "level" };
  const gym = clean(s.gym, LIMITS.gym);
  if (gym.length < 2) return { ok: false, reason: "Add the gym or place.", field: "gym" };
  if (gym.length > LIMITS.gym) return { ok: false, reason: `Keep the gym under ${LIMITS.gym} characters.`, field: "gym" };
  const date = String(s.date ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z"))) return { ok: false, reason: "Pick a day.", field: "date" };
  const start = Number(s.start_min);
  if (!Number.isInteger(start) || start < 0 || start > 1439 || start % 5) return { ok: false, reason: "Pick a time.", field: "time" };
  const focus = String(s.focus ?? "");
  if (!FOCUS.includes(focus)) return { ok: false, reason: "Pick a training focus.", field: "focus" };
  const partners = Number(s.partners_wanted);
  const most = focus === TEST_DAY ? LIMITS.testDayMax : LIMITS.partnersMax;
  if (!Number.isInteger(partners) || partners < LIMITS.partnersMin || partners > most) return { ok: false, reason: `Partners wanted is 1 to ${most}.`, field: "partners" };
  const note = clean(s.note, LIMITS.note);
  if (note.length > LIMITS.note) return { ok: false, reason: `Keep the note under ${LIMITS.note} characters.`, field: "note" };
  for (const [field, text] of [["gym", gym], ["note", note]]) {
    const hit = contactIn(text);
    if (hit) return { ok: false, reason: `Take out "${hit}". Contact details stay off the board: meet at the gym.`, field };
  }
  const openTo = s.open_to == null || s.open_to === "" ? "everyone" : String(s.open_to);
  if (!OPEN_TO.some((o) => o.id === openTo)) return { ok: false, reason: "Pick who it's open to.", field: "open_to" };
  const tz = validTz(s.tz) ? String(s.tz) : "UTC";
  const at = instantIn(date, start, tz);
  if (at.getTime() <= now.getTime()) return { ok: false, reason: "That time has already passed.", field: "time" };
  if (at.getTime() > now.getTime() + LIMITS.daysAhead * 864e5) return { ok: false, reason: `Post up to ${LIMITS.daysAhead} days ahead.`, field: "date" };
  return { ok: true, value: { level, gym, date, start_min: start, focus, partners_wanted: partners, note, open_to: openTo, tz, starts_at: at.toISOString() } };
}

/** A display name: one line, 1–40 characters. */
export function checkName(v) {
  const name = clean(v, LIMITS.name);
  if (!name) return { ok: false, reason: "Add your name." };
  if (name.length > LIMITS.name) return { ok: false, reason: `Keep your name under ${LIMITS.name} characters.` };
  return { ok: true, value: name };
}

/** "Maya Lopez" → "Maya L." (what other members see). */
export const shortName = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Member";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
};

/* ── the board ── */

/** Upcoming first; past sessions never show. */
export const upcoming = (sessions, now = new Date()) =>
  sessions.filter((s) => Date.parse(s.starts_at) > now.getTime()).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

/**
 * Filter chips + search box. filter is { levels: [level ids], sex: "" | "women" | "men" }: any picked level matches
 * (none picked = all levels), and sex keeps sessions open only to them. The older single-chip strings
 * ("all" | "near" | a level id | "women" | "men") still work. Search covers gym, focus and host name.
 */
export function matches(s, filter, query, myLevel) {
  const f = filter && typeof filter === "object" ? filter
    : { levels: levelIndex(filter) >= 0 ? [filter] : [], sex: filter === "women" || filter === "men" ? filter : "", near: filter === "near" };
  if (f.near && !isNear(s.level, myLevel)) return false;
  if (f.levels && f.levels.length && !f.levels.includes(s.level)) return false;
  if (f.sex && s.open_to !== f.sex) return false;
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  return [s.gym, s.focus, s.host && s.host.name].some((x) => String(x || "").toLowerCase().includes(q));
}

/** The level ids "near" a level: itself and one step either side. */
export const nearLevels = (lv) => LEVELS.filter((l) => isNear(l.id, lv)).map((l) => l.id);

/** Open sessions per level, for the barbell header. "Open" = not full yet. */
export function openCounts(sessions) {
  const c = Object.fromEntries(LEVELS.map((l) => [l.id, 0]));
  sessions.forEach((s) => { if ((s.partners || []).length < s.partners_wanted && c[s.level] != null) c[s.level]++; });
  return c;
}

/* ── partner reviews: only people who were in the same session, after it starts ── */
export const REVIEW_OUTCOMES = [
  { id: "great", name: "Great", line: "Would train together again" },
  { id: "good", name: "Good", line: "Solid session" },
  { id: "no_show", name: "Didn't show", line: "Only you and the moderators see this" },
];
export const REVIEW_TAGS = [
  { id: "on_time", name: "On time" },
  { id: "spotter", name: "Solid spotter" },
  { id: "pushed", name: "Pushed me" },
  { id: "form", name: "Knows form" },
  { id: "easy", name: "Easy to train with" },
];
export const REVIEW_LIMITS = { note: 200, windowDays: 14 };

/** Can a session be reviewed now? From its start until REVIEW_LIMITS.windowDays later. */
export function reviewOpen(startsAt, now = new Date()) {
  const t = Date.parse(startsAt), n = now.getTime();
  return Number.isFinite(t) && t <= n && n - t <= REVIEW_LIMITS.windowDays * 864e5;
}

/** Checks a review. Returns { ok: true, value: { outcome, tags, note } } or { ok: false, reason }. */
export function checkReview(input) {
  const r = input || {};
  const outcome = String(r.outcome ?? "");
  if (!REVIEW_OUTCOMES.some((o) => o.id === outcome)) return { ok: false, reason: "Pick how the session went." };
  const raw = Array.isArray(r.tags) ? r.tags.map(String) : [];
  if (raw.some((t) => !REVIEW_TAGS.some((x) => x.id === t))) return { ok: false, reason: "Pick shout-outs from the list." };
  const tags = outcome === "no_show" ? [] : [...new Set(raw)];
  const note = clean(r.note, REVIEW_LIMITS.note);
  if (note.length > REVIEW_LIMITS.note) return { ok: false, reason: `Keep the note under ${REVIEW_LIMITS.note} characters.` };
  const contact = contactIn(note);
  if (contact) return { ok: false, reason: `Leave contact details out of reviews ("${contact}").` };
  return { ok: true, value: { outcome, tags, note } };
}
