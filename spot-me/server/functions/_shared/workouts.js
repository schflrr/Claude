/* Spot Me: the training-log rules, shared by the page and the server (copied byte-for-byte to
   server/functions/_shared/workouts.js; a test checks they match).

   A workout is what someone did: lifts (sets of reps × weight) and/or cardio (distance and time).
   Everything is stored metric: kg, km, seconds. The page converts for people who think in lb or miles.

   From a workout we work out: total weight lifted, an estimated one-rep max per lift (Epley), personal
   records against the member's own history, and the stats it improves (a new best bench raises the
   bench on their profile, so their level keeps up without retyping numbers). */

import { contactIn } from "./levels.js";
import { STANDARDS } from "./standards.js";

export const EXERCISES = [
  { id: "bench", name: "Bench press", kind: "lift", stat: "bench" },
  { id: "squat", name: "Back squat", kind: "lift", stat: "squat" },
  { id: "deadlift", name: "Deadlift", kind: "lift", stat: "deadlift" },
  { id: "ohp", name: "Overhead press", kind: "lift" },
  { id: "row", name: "Barbell row", kind: "lift" },
  { id: "incline", name: "Incline bench", kind: "lift" },
  { id: "front_squat", name: "Front squat", kind: "lift" },
  { id: "rdl", name: "Romanian deadlift", kind: "lift" },
  { id: "hip_thrust", name: "Hip thrust", kind: "lift" },
  { id: "leg_press", name: "Leg press", kind: "lift" },
  { id: "pullup", name: "Pull-up", kind: "lift", bodyweight: true },
  { id: "dip", name: "Dip", kind: "lift", bodyweight: true },
  { id: "pulldown", name: "Lat pulldown", kind: "lift" },
  { id: "curl", name: "Bicep curl", kind: "lift", stat: "curl" },
  { id: "lateral", name: "Lateral raise", kind: "lift" },
  { id: "lunge", name: "Walking lunge", kind: "lift" },
  { id: "clean", name: "Power clean", kind: "lift" },
  { id: "snatch", name: "Snatch", kind: "lift" },
  { id: "run", name: "Run", kind: "cardio", distance: true },
  { id: "walk", name: "Walk", kind: "cardio", distance: true },
  { id: "ride", name: "Ride", kind: "cardio", distance: true },
  { id: "rower", name: "Rowing machine", kind: "cardio", distance: true },
  { id: "swim", name: "Swim", kind: "cardio", distance: true },
  { id: "stairs", name: "Stair climber", kind: "cardio", distance: false },
];
export const exerciseById = (id) => EXERCISES.find((e) => e.id === id) || null;
export const LIFTS = EXERCISES.filter((e) => e.kind === "lift");
export const CARDIO = EXERCISES.filter((e) => e.kind === "cardio");

export const VISIBILITY = [
  { id: "everyone", name: "Everyone", blurb: "Anyone on Spot Me, and leaderboards" },
  { id: "connections", name: "Connections", blurb: "Only people you're connected with" },
  { id: "only_me", name: "Only me", blurb: "Just for your log and charts" },
];
export const FEELS = ["Rough", "Meh", "Solid", "Strong", "Flying"];
export const WLIMITS = { title: 60, notes: 500, gym: 60, comment: 280, message: 500, lifts: 20, sets: 20, cardio: 10, with: 6, daysBack: 365 };

const num = (v) => (v === "" || v == null ? NaN : Number(v));
export const round1 = (n) => Math.round(n * 10) / 10;

/* ── dates (YYYY-MM-DD, as wall-clock days) ── */
const toUTC = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const fromUTC = (t) => new Date(t).toISOString().slice(0, 10);
export const addDays = (ymd, n) => fromUTC(toUTC(ymd) + n * 864e5);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
/** The Monday that starts the week holding this day. */
export const weekStart = (ymd) => addDays(ymd, -((new Date(toUTC(ymd)).getUTCDay() + 6) % 7));
export const todayIn = (tz, now = new Date()) => {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch (_e) { return now.toISOString().slice(0, 10); }
};

/* ── time and pace ── */
/** "25:30" → 1530, "1:02:03" → 3723, "45" → 2700 (a bare number is minutes). null when unreadable. */
export function parseDuration(text) {
  const t = String(text ?? "").trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) { const m = Number(t); return m > 0 ? Math.round(m * 60) : null; }
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const n = parts.map(Number);
  if (n.slice(1).some((x) => x > 59)) return null;
  const s = n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n[0] * 60 + n[1];
  return s > 0 ? s : null;
}
export function fmtDuration(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
/** Minutes for people: "45m", "1h 05m". */
export const fmtMinutes = (min) => { min = Math.round(min || 0); return min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min}m`; };
export const KM_PER_MI = 1.609344;
/** Seconds per km (or per mile with "mi"), as "5:12". */
export const fmtPace = (secPerKm, unit = "km") => fmtDuration(unit === "mi" ? secPerKm * KM_PER_MI : secPerKm);

/** Estimated one-rep max (Epley). Sets above 12 reps say little about a max, so they don't count. */
export function e1rm(kg, reps) {
  kg = Number(kg); reps = Number(reps);
  if (!(kg > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? round1(kg) : round1(kg * (1 + reps / 30));
}

/* ── checking a workout (the server runs the same function) ── */
export function checkWorkout(input, { tz = "UTC", now = new Date() } = {}) {
  const w = input || {};
  const bad = (reason) => ({ ok: false, reason });
  const today = todayIn(tz, now);

  const done_on = String(w.done_on || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(done_on) || Number.isNaN(toUTC(done_on))) return bad("Pick the day you trained.");
  if (done_on > today) return bad("That day hasn't happened yet. Log a workout after you've done it.");
  if (daysBetween(done_on, today) > WLIMITS.daysBack) return bad("You can log workouts from the past year.");

  const lifts = [];
  for (const l of Array.isArray(w.lifts) ? w.lifts : []) {
    const ex = exerciseById(l && l.ex);
    if (!ex || ex.kind !== "lift") return bad("Pick an exercise from the list.");
    const sets = [];
    for (const s of Array.isArray(l.sets) ? l.sets : []) {
      const reps = num(s && s.reps), kg = s && (s.kg === "" || s.kg == null) ? 0 : num(s.kg);
      if (!Number.isInteger(reps) || reps < 1 || reps > 100) return bad(`${ex.name}: reps are a whole number from 1 to 100.`);
      if (!(kg >= 0) || kg > 600) return bad(`${ex.name}: weight is 0 to 600 kg.`);
      if (!ex.bodyweight && kg === 0) return bad(`${ex.name}: add the weight for each set.`);
      sets.push({ reps, kg: round1(kg) });
    }
    if (!sets.length) continue;
    if (sets.length > WLIMITS.sets) return bad(`Up to ${WLIMITS.sets} sets per exercise.`);
    lifts.push({ ex: ex.id, sets });
  }
  if (lifts.length > WLIMITS.lifts) return bad(`Up to ${WLIMITS.lifts} exercises in one workout.`);

  const cardio = [];
  for (const c of Array.isArray(w.cardio) ? w.cardio : []) {
    const ex = exerciseById(c && c.ex);
    if (!ex || ex.kind !== "cardio") return bad("Pick a cardio activity from the list.");
    const sec = num(c.sec), km = c.km === "" || c.km == null ? 0 : num(c.km);
    if (!Number.isInteger(sec) || sec < 1 || sec > 86400) return bad(`${ex.name}: add how long it took, like 25:30.`);
    if (!(km >= 0) || km > 1000) return bad(`${ex.name}: distance is 0 to 1000 km.`);
    if (ex.distance && km > 0 && sec / km < (ex.id === "ride" ? 50 : ex.id === "swim" ? 50 : 100)) return bad(`${ex.name}: that pace is faster than a world record. Check the distance and time.`);
    cardio.push({ ex: ex.id, km: Math.round(km * 100) / 100, sec });
  }
  if (cardio.length > WLIMITS.cardio) return bad(`Up to ${WLIMITS.cardio} cardio entries in one workout.`);
  if (!lifts.length && !cardio.length) return bad("Add at least one lift with a set, or some cardio.");

  const cardioMin = cardio.reduce((t, c) => t + c.sec, 0) / 60;
  let duration_min = w.duration_min === "" || w.duration_min == null ? null : num(w.duration_min);
  if (duration_min != null && (!Number.isInteger(duration_min) || duration_min < 1 || duration_min > 600)) return bad("Time is 1 to 600 minutes.");
  if (duration_min == null) duration_min = cardioMin ? Math.max(1, Math.round(cardioMin)) : null;

  const kind = lifts.length && cardio.length ? "mixed" : lifts.length ? "lift" : "cardio";
  const clean = (v) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/[ \t]+/g, " ").trim();
  const title = clean(w.title).replace(/\s+/g, " ") || defaultTitle(kind, cardio);
  if (title.length > WLIMITS.title) return bad(`Keep the title under ${WLIMITS.title} characters.`);
  const notes = clean(w.notes);
  if (notes.length > WLIMITS.notes) return bad(`Keep notes under ${WLIMITS.notes} characters.`);
  const gym = clean(w.gym).replace(/\s+/g, " ");
  if (gym.length > WLIMITS.gym) return bad(`Keep the gym under ${WLIMITS.gym} characters.`);
  const visibility = VISIBILITY.some((v) => v.id === w.visibility) ? w.visibility : "connections";
  if (visibility === "everyone") {
    const hit = contactIn(title) || contactIn(notes) || contactIn(gym);
    if (hit) return bad(`Take out "${hit}". Contact details can't go on public workouts.`);
  }
  const feel = w.feel == null || w.feel === "" ? null : num(w.feel);
  if (feel != null && (!Number.isInteger(feel) || feel < 1 || feel > 5)) return bad("Pick how it felt.");
  const withIds = [...new Set((Array.isArray(w.with) ? w.with : []).map(String))];
  if (withIds.length > WLIMITS.with) return bad(`Tag up to ${WLIMITS.with} people.`);

  return { ok: true, value: { title, done_on, tz, duration_min, gym, notes, feel, visibility, kind, lifts, cardio, with: withIds } };
}
function defaultTitle(kind, cardio) {
  const c = cardio[0] && exerciseById(cardio[0].ex);
  if (kind === "lift") return "Lifting session";
  if (kind === "cardio") return c ? c.name : "Cardio";
  return `Lift + ${c ? c.name.toLowerCase() : "cardio"}`;
}

export function checkComment(text, max = WLIMITS.comment) {
  const t = String(text ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/[ \t]+/g, " ").trim();
  if (!t) return { ok: false, reason: "Write something first." };
  if (t.length > max) return { ok: false, reason: `Keep it under ${max} characters.` };
  return { ok: true, value: t };
}

/* ── what a workout adds up to ── */
export function summarize(w) {
  let volume = 0, sets = 0, reps = 0;
  const best = {};   // ex → best estimated 1RM
  const heaviest = {};
  for (const l of w.lifts || []) {
    for (const s of l.sets) {
      volume += s.reps * s.kg; sets++; reps += s.reps;
      const e = e1rm(s.kg, s.reps);
      if (e && e > (best[l.ex] || 0)) best[l.ex] = e;
      if (s.kg > (heaviest[l.ex] || 0)) heaviest[l.ex] = s.kg;
    }
  }
  let km = 0, cardioSec = 0, runKm = 0, runSec = 0;
  for (const c of w.cardio || []) {
    km += c.km || 0; cardioSec += c.sec;
    if (c.ex === "run") { runKm += c.km || 0; runSec += c.sec; }
  }
  const minutes = w.duration_min || Math.round(cardioSec / 60) || 0;
  return { volume: Math.round(volume), sets, reps, best, heaviest, km: Math.round(km * 100) / 100, cardioSec, minutes, runPace: runKm >= 1 ? runSec / runKm : null, runKm };
}

/** Records this workout set against everything before it. A first try at a lift isn't a record yet. */
export function findPRs(w, history) {
  const now = summarize(w), prs = [];
  const prev = { best: {}, runPace: null, runKm: 0 };
  for (const h of history || []) {
    const s = summarize(h);
    for (const [ex, v] of Object.entries(s.best)) if (v > (prev.best[ex] || 0)) prev.best[ex] = v;
    for (const c of h.cardio || []) if (c.ex === "run" && c.km >= 1) {
      const p = c.sec / c.km; if (prev.runPace == null || p < prev.runPace) prev.runPace = p;
      if (c.km > prev.runKm) prev.runKm = c.km;
    }
  }
  for (const [ex, v] of Object.entries(now.best)) {
    if (prev.best[ex] && v > prev.best[ex]) prs.push({ ex, type: "e1rm", value: v, prev: prev.best[ex] });
  }
  for (const c of w.cardio || []) if (c.ex === "run" && c.km >= 1) {
    const p = c.sec / c.km;
    if (prev.runPace != null && p < prev.runPace && !prs.some((x) => x.type === "pace")) prs.push({ ex: "run", type: "pace", value: Math.round(p), prev: Math.round(prev.runPace) });
    if (prev.runKm && c.km > prev.runKm && !prs.some((x) => x.type === "distance")) prs.push({ ex: "run", type: "distance", value: c.km, prev: prev.runKm });
  }
  return prs;
}
export function prLabel(pr, unit = "kg") {
  const ex = exerciseById(pr.ex), mass = (kg) => `${round1(unit === "lb" ? kg / 0.45359237 : kg)} ${unit}`;
  if (pr.type === "e1rm") return `${ex ? ex.name : pr.ex} ${mass(pr.value)} est. max`;
  if (pr.type === "pace") return `Fastest run pace ${fmtPace(pr.value, unit === "lb" ? "mi" : "km")} /${unit === "lb" ? "mi" : "km"}`;
  return `Longest run ${unit === "lb" ? round1(pr.value / KM_PER_MI) + " mi" : pr.value + " km"}`;
}

/** The profile stats this workout beats: { bench: 102.5, mile: 431, ... }. Only ever improvements. */
export function statsFrom(w, stats = {}) {
  const s = summarize(w), patch = {};
  for (const [ex, v] of Object.entries(s.best)) {
    const stat = (exerciseById(ex) || {}).stat;
    if (stat && v > (Number(stats[stat]) || 0) && v <= 500) patch[stat] = v;
  }
  for (const c of w.cardio || []) {
    if (c.ex === "run" && c.km >= 1.6) {
      const mile = Math.round((c.sec / c.km) * KM_PER_MI);
      if (mile >= 220 && mile <= 1800 && (!stats.mile || mile < stats.mile) && (!patch.mile || mile < patch.mile)) patch.mile = mile;
    }
    const min = Math.floor(c.sec / 60);
    if (min >= 1 && min <= 600 && min > (Number(stats.cardio) || 0) && min > (patch.cardio || 0)) patch.cardio = min;
  }
  return patch;
}

/* ── progress over time ── */
/** Weekly totals, oldest first, ending with the week holding `today`. */
export function weeks(workouts, today, n = 12) {
  const end = weekStart(today);
  const out = Array.from({ length: n }, (_, i) => ({ start: addDays(end, (i - n + 1) * 7), count: 0, minutes: 0, volume: 0, km: 0 }));
  const at = new Map(out.map((w, i) => [w.start, i]));
  for (const w of workouts || []) {
    const i = at.get(weekStart(w.done_on)); if (i == null) continue;
    const s = summarize(w);
    out[i].count++; out[i].minutes += s.minutes; out[i].volume += s.volume; out[i].km = Math.round((out[i].km + s.km) * 100) / 100;
  }
  return out;
}
/** Weeks in a row with at least one workout. This week counts once it has one, and doesn't break it until it's over. */
export function streak(workouts, today) {
  const have = new Set((workouts || []).map((w) => weekStart(w.done_on)));
  let wk = weekStart(today), n = 0;
  if (!have.has(wk)) wk = addDays(wk, -7);
  while (have.has(wk)) { n++; wk = addDays(wk, -7); }
  return n;
}
/** Every day of the last `n` weeks (Monday first), with minutes trained, for the calendar. */
export function days(workouts, today, n = 12) {
  const start = addDays(weekStart(today), -(n - 1) * 7);
  const by = new Map();
  for (const w of workouts || []) {
    const d = by.get(w.done_on) || { count: 0, minutes: 0 };
    d.count++; d.minutes += summarize(w).minutes || 30; by.set(w.done_on, d);
  }
  return Array.from({ length: n * 7 }, (_, i) => { const ymd = addDays(start, i); return { ymd, future: ymd > today, ...(by.get(ymd) || { count: 0, minutes: 0 }) }; });
}
/** Best estimated max per training day for one lift, oldest first. */
export function liftSeries(workouts, ex) {
  const by = new Map();
  for (const w of workouts || []) { const v = summarize(w).best[ex] || 0; if (v > (by.get(w.done_on) || 0)) by.set(w.done_on, v); }
  return [...by].map(([done_on, value]) => ({ done_on, value })).sort((a, b) => a.done_on.localeCompare(b.done_on));
}
/** Each lift's all-time best estimated max, heaviest first. */
export function bestLifts(workouts) {
  const out = {};
  for (const w of workouts || []) for (const [ex, v] of Object.entries(summarize(w).best)) if (!out[ex] || v > out[ex].value) out[ex] = { ex, value: v, done_on: w.done_on };
  return Object.values(out).sort((a, b) => b.value - a.value);
}

/* ── monthly challenges (everyone is in; progress counts automatically) ── */
export const CHALLENGES = [
  { id: "workouts12", name: "12 workouts", blurb: "Three a week, any kind", metric: "count", goal: 12 },
  { id: "lift100k", name: "Lift 100,000 kg", blurb: "Every rep × weight adds up", metric: "volume", goal: 100000 },
  { id: "km50", name: "50 km on your feet or wheels", blurb: "Runs, walks, rides, rows, swims", metric: "km", goal: 50 },
  { id: "min900", name: "900 active minutes", blurb: "About 30 minutes a day", metric: "minutes", goal: 900 },
];
export function challengeProgress(workouts, today) {
  const month = today.slice(0, 7);
  const these = (workouts || []).filter((w) => w.done_on.slice(0, 7) === month);
  const tot = { count: these.length, volume: 0, km: 0, minutes: 0 };
  for (const w of these) { const s = summarize(w); tot.volume += s.volume; tot.km += s.km; tot.minutes += s.minutes; }
  tot.km = Math.round(tot.km * 10) / 10;
  const [y, m] = month.split("-").map(Number);
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate(), daysLeft = daysIn - Number(today.slice(8, 10));
  return CHALLENGES.map((c) => ({ ...c, value: tot[c.metric], pct: Math.min(100, Math.round((tot[c.metric] / c.goal) * 100)), done: tot[c.metric] >= c.goal, daysLeft }));
}

/* ── leaderboards: this week, scaled so a 60 kg lifter and a 110 kg lifter can compare ── */
export const BOARDS = [
  { id: "volume_bw", name: "Lifted", blurb: "Weight lifted this week ÷ bodyweight" },
  { id: "km", name: "Distance", blurb: "Kilometres this week" },
  { id: "minutes", name: "Time", blurb: "Active minutes this week" },
  { id: "count", name: "Workouts", blurb: "Workouts logged this week" },
];
/** The four leaderboards. Only the first two are public rankings of numbers, and both need a witness. */
export const BOARD_KINDS = [
  { id: "maxes", name: "Verified maxes", blurb: "Best single lifts and mile times from Test Days, confirmed by another attendee." },
  { id: "week", name: "Verified week", blurb: "This week's workouts that a training partner confirmed." },
  { id: "consistency", name: "Consistency", blurb: "Days trained in the last 4 weeks. Self-reported, but hard to fake by much." },
  { id: "connections", name: "Connections", blurb: "You and the people you're connected with, self-reported. Friends keep each other honest." },
];
export function boardScore(workouts, metric, weightKg) {
  let v = 0;
  for (const w of workouts || []) {
    const s = summarize(w);
    if (metric === "volume_bw") v += s.volume; else if (metric === "km") v += s.km; else if (metric === "minutes") v += s.minutes; else v += 1;
  }
  if (metric === "volume_bw") return weightKg > 0 ? Math.round(v / weightKg) : 0;
  return metric === "km" ? Math.round(v * 10) / 10 : v;
}

/* ════════════ keeping leaderboards honest ════════════
   Anyone can type anything, so the public boards only count what someone else saw:
   - a workout is VERIFIED once a tagged training partner confirms they were there;
   - a Test Day RESULT is verified once another attendee (not the lifter, not the host who entered it) confirms it.
   Workouts with numbers that look wrong are FLAGGED and stay off every board until a partner confirms them
   or a moderator clears them. */

/** How many of one person's workouts the same partner can confirm in a calendar month. */
export const PAIR_CAP = 4;
const ELITE_MARGIN = 1.2, JUMP = 1.1;

/** Why a workout looks wrong, if it does: [{ ex, why: "above_elite" | "jump", value, limit }]. */
export function flagsFor(w, history, { sex, weight_kg } = {}) {
  const out = [], s = summarize(w), prev = {};
  for (const h of history || []) for (const [ex, v] of Object.entries(summarize(h).best)) if (v > (prev[ex] || 0)) prev[ex] = v;
  const std = (stat) => STANDARDS[stat] && (STANDARDS[stat][sex] || STANDARDS[stat].male);   // no sex given: the more generous scale
  for (const [ex, v] of Object.entries(s.best)) {
    const stat = (exerciseById(ex) || {}).stat;
    if (stat && weight_kg > 0) {
      const limit = round1(std(stat)[2] * weight_kg * ELITE_MARGIN);
      if (v > limit) { out.push({ ex, why: "above_elite", value: v, limit }); continue; }
    }
    if (prev[ex] && v > prev[ex] * JUMP) out.push({ ex, why: "jump", value: v, limit: round1(prev[ex] * JUMP) });
  }
  for (const c of w.cardio || []) if (c.ex === "run" && c.km >= 1.6) {
    const mile = Math.round((c.sec / c.km) * KM_PER_MI), limit = Math.round(std("mile")[2] / ELITE_MARGIN);
    if (mile < limit && !out.some((f) => f.ex === "run")) out.push({ ex: "run", why: "above_elite", value: mile, limit });
  }
  return out;
}
export function flagLabel(f, unit = "kg") {
  const ex = exerciseById(f.ex), name = ex ? ex.name : f.ex, mass = (kg) => `${round1(unit === "lb" ? kg / 0.45359237 : kg)} ${unit}`;
  if (f.ex === "run") return `Run pace works out to a ${fmtDuration(f.value)} mile, well past elite`;
  return f.why === "above_elite" ? `${name} ${mass(f.value)} est. max is well past elite for your bodyweight` : `${name} jumped more than 10% past your best`;
}
/** Self-reported boards skip flagged workouts until someone vouches for them. */
export const countsOnBoards = (w) => !w.hidden && (!(w.flags || []).length || !!w.verified || !!w.cleared);

/** Distinct training days in the last 28 days (the consistency board). */
export function trainingDays(workouts, today) {
  const from = addDays(today, -27);
  return new Set((workouts || []).filter((w) => w.done_on >= from && w.done_on <= today).map((w) => w.done_on)).size;
}

/* ── Test Day results ── */
export const TEST_EVENTS = [
  { id: "bench", name: "Bench press", kind: "lift" },
  { id: "squat", name: "Squat", kind: "lift" },
  { id: "deadlift", name: "Deadlift", kind: "lift" },
  { id: "mile", name: "Mile run", kind: "time" },
];
/** One result as the host enters it: { event, value (kg, or seconds for the mile), bodyweight_kg (weighed in on the day) }. */
export function checkResult(r) {
  const ev = TEST_EVENTS.find((e) => e.id === (r && r.event));
  if (!ev) return { ok: false, reason: "Pick the lift or the mile." };
  const value = Number(r.value), bw = Number(r.bodyweight_kg);
  if (!(bw >= 30 && bw <= 250)) return { ok: false, reason: "Add their bodyweight from the weigh-in (30 to 250 kg)." };
  if (ev.kind === "lift" && !(value >= 1 && value <= 500)) return { ok: false, reason: `${ev.name}: 1 to 500 kg.` };
  if (ev.kind === "time" && !(Number.isInteger(value) && value >= 180 && value <= 1800)) return { ok: false, reason: "Mile: write it like 7:45." };
  return { ok: true, value: { event: ev.id, value: ev.kind === "lift" ? round1(value) : value, bodyweight_kg: round1(bw) } };
}
/** A witnessed result can still be a typo: past the same elite margin, a moderator looks first. */
export function resultLooksWrong(r, sex) {
  const st = STANDARDS[r.event]; if (!st) return false;
  const elite = (st[sex] || st.male)[2];
  return r.event === "mile" ? r.value < elite / ELITE_MARGIN : r.value > elite * r.bodyweight_kg * ELITE_MARGIN;
}
/** Each lifter's best confirmed result for one event (or "total": best bench + squat + deadlift, all three needed). */
export function maxesBoard(results, event) {
  const best = new Map();   // lifter → event → best result
  for (const r of results || []) {
    const m = best.get(r.lifter_id) || {};
    const cur = m[r.event];
    const better = !cur || (r.event === "mile" ? r.value < cur.value : r.value / r.bodyweight_kg > cur.value / cur.bodyweight_kg);
    if (better) m[r.event] = r;
    best.set(r.lifter_id, m);
  }
  const rows = [];
  for (const [lifter_id, m] of best) {
    if (event === "total") {
      if (!m.bench || !m.squat || !m.deadlift) continue;
      const kg = round1(m.bench.value + m.squat.value + m.deadlift.value);
      const ratio = Math.round((m.bench.value / m.bench.bodyweight_kg + m.squat.value / m.squat.bodyweight_kg + m.deadlift.value / m.deadlift.bodyweight_kg) * 100) / 100;
      rows.push({ lifter_id, kg, ratio, score: ratio, gym: m.deadlift.gym || "" });
    } else if (m[event]) {
      const r = m[event];
      rows.push(event === "mile" ? { lifter_id, sec: r.value, score: -r.value, gym: r.gym || "" }
        : { lifter_id, kg: r.value, ratio: Math.round((r.value / r.bodyweight_kg) * 100) / 100, score: r.value / r.bodyweight_kg, gym: r.gym || "" });
    }
  }
  return rows.sort((a, b) => b.score - a.score);
}
