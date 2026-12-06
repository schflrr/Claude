/* Spot Me: sign-in and the data calls, live or demo, behind one interface.

   Live (js/config.js filled in): Supabase Auth's emailed magic link (the same four-call flow as the Lumevina
   site: /otp, the link lands with tokens in the hash, /user, /token refresh) and the `spotme` edge function.
   The email always comes from the verified token on the server, never from the page.

   Demo (config blank): sample sessions and a pretend sign-in, kept in localStorage. Same calls, same answers,
   so the board can't tell the difference. */

import { LEVELS, checkSession, checkName, shortName, instantIn, ymdIn, contactIn, canJoinOpenTo, checkReview, reviewOpen } from "./levels.js";
import { checkStats } from "./standards.js";
import { checkWorkout, checkComment, summarize, findPRs, statsFrom, boardScore, weekStart, todayIn, addDays, exerciseById, WLIMITS,
  flagsFor, countsOnBoards, trainingDays, checkResult, resultLooksWrong, maxesBoard, PAIR_CAP } from "./workouts.js";
import { TEST_DAY } from "./levels.js";

const CFG = window.SPOTME_CONFIG || {};
export const LIVE = /^https:\/\//.test(CFG.supabase || "") && !!CFG.key;
const BASE = LIVE ? CFG.supabase.replace(/\/$/, "") : "";

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_e) { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (_e) { /* private mode */ } },
};
const fail = (reason) => { const e = new Error(reason); e.reason = reason; throw e; };
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (_e) { return "UTC"; } })();

/* ════════════ live sign-in ════════════ */
const AUTH_KEY = "spotme_auth";      // { access, refresh, expiresAt }
const NAME_KEY = "spotme_auth_name"; // the name typed before the link was sent
let auth = LIVE ? store.get(AUTH_KEY) : null;
let refreshTimer = null;

const authCall = (path, body, token) => {
  const headers = { apikey: CFG.key, "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(BASE + "/auth/v1" + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined })
    .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) { j.status = r.status; throw j; } return j; }));
};
const keepAuth = (a) => { auth = a; store.set(AUTH_KEY, a); };
const tokensFrom = (j) => ({ access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
const scheduleRefresh = () => { clearTimeout(refreshTimer); if (auth) refreshTimer = setTimeout(refresh, Math.max(5000, auth.expiresAt - Date.now() - 120000)); };
function refresh() {
  if (!auth || !auth.refresh) return Promise.resolve(null);
  return authCall("/token?grant_type=refresh_token", { refresh_token: auth.refresh }).then((j) => {
    keepAuth(tokensFrom(j)); scheduleRefresh(); return auth;
  }, (err) => {
    if (err instanceof TypeError) { refreshTimer = setTimeout(refresh, 60000); return null; } // offline: try later
    keepAuth(null); return null;
  });
}
const token = async () => {
  if (!auth) return "";
  if (auth.expiresAt - Date.now() < 60000) await refresh();
  return auth ? auth.access : "";
};

/** The sign-in link lands here with #access_token=… (or #error_description=…). Returns an error sentence or "". */
export async function arrive() {
  if (!LIVE || !/access_token=|error_description=/.test(location.hash)) { if (auth) scheduleRefresh(); return ""; }
  const q = Object.fromEntries(location.hash.slice(1).split("&").map((kv) => {
    const i = kv.indexOf("="); return [decodeURIComponent(kv.slice(0, i)), decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "))];
  }));
  try { history.replaceState(null, "", location.pathname + location.search + "#board"); } catch (_e) { /* old browser */ }
  if (!q.access_token) return /expired/i.test(q.error_description || "") ? "That sign-in link has expired. Send yourself a new one." : "That sign-in link didn't work. Send yourself a new one.";
  keepAuth(tokensFrom(q));
  scheduleRefresh();
  const typed = store.get(NAME_KEY); store.set(NAME_KEY, null);
  if (typed) { try { await call("profile_save", { name: typed }); } catch (_e) { /* name can be set later */ } }
  return "";
}

/** Sends the magic link (live) or signs straight in (demo). */
export async function signIn(email, name) {
  email = String(email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Add your email and we'll send the link.");
  const n = name ? checkName(name) : { ok: true, value: "" };
  if (!n.ok) fail(n.reason);
  if (LIVE) {
    if (n.value) store.set(NAME_KEY, n.value);
    try {
      await authCall("/otp?redirect_to=" + encodeURIComponent(location.origin + location.pathname), { email, create_user: true, data: { name: n.value } });
    } catch (err) {
      fail(err && err.status === 429 ? "A link was just sent. Check your email, or try again in a minute." : "Couldn't send the link just now. Try again in a minute.");
    }
    return { sent: true };
  }
  const db = demo();
  db.me = { id: "me", name: n.value || email.split("@")[0], level: null, sex: null, stats: {}, contact: "", ...(db.me || {}) };
  if (n.value) db.me.name = n.value;
  // so the demo shows what an incoming request looks like
  if (!db.links.some((l) => l.from === "h1" || l.to === "h1")) db.links.push({ from: "h1", to: "me", status: "pending", note: "Sample: saw you're near my level, want to train legs sometime?" });
  // and an existing connection with an unread message, so the feed and inbox aren't empty
  if (!db.links.some((l) => l.from === "h2" || l.to === "h2")) {
    db.links.push({ from: "me", to: "h2", status: "accepted", note: "" });
    db.messages.push({ id: "msg" + Date.now(), from: "h2", to: "me", body: "Sample: good lifting with you last week. Bench again Thursday?", at: new Date(Date.now() - 36e5).toISOString(), read: false });
  }
  db.me.role = db.me.role || "member"; if (db.me.email_ok == null) db.me.email_ok = true;
  seedMine(db);
  saveDemo(db);
  return { sent: false };
}

/* Demo: things waiting for you after sign-in, so every part of verification can be tried straight away. */
function seedMine(db) {
  if (db.seededMine) return;
  db.seededMine = true;
  const today = todayIn(TZ), now = Date.now();
  // Dev logged yesterday's bench session and tagged you
  db.workouts.push({ id: "w-tagme", author: "h2", sample: true, title: "Bench with a partner", done_on: addDays(today, -1), tz: TZ, gym: "Forge Barbell Club", feel: 4, visibility: "everyone",
    with: ["me"], confirmed: [], notes: "Sample: you spotted my top set. Confirm so it counts on the verified board?", lifts: [{ ex: "bench", sets: [{ reps: 3, kg: 132.5 }, { reps: 3, kg: 132.5 }, { reps: 3, kg: 132.5 }] }], cardio: [], duration_min: 60, prs: [], created_at: new Date(now - 20 * 36e5).toISOString() });
  const past = (id, host, partners, daysAgo, gym) => {
    const date = addDays(today, -daysAgo);
    db.sessions.push({ id, sample: true, host: host === "me" ? { ...db.me } : db.members[host], level: "intermediate", gym, date, start_min: 10 * 60, tz: TZ, starts_at: instantIn(date, 10 * 60, TZ).toISOString(),
      focus: TEST_DAY, partners_wanted: 8, note: "Sample Test Day", open_to: "everyone", partners: partners.map((p) => (p === "me" ? { ...db.me } : db.members[p])), created_at: new Date(now - (daysAgo + 7) * 864e5).toISOString() });
  };
  // one you hosted (record results), one you went to (confirm other people's)
  past("td-host", "me", ["h1", "h6", "h5"], 2, "Iron Works, Main St");
  past("td-went", "h4", ["me", "h2", "h7"], 3, "Forge Barbell Club");
  const d = addDays(today, -3);
  db.results.push(
    { id: "tr-p1", session_id: "td-went", lifter_id: "h2", event: "deadlift", value: 225, bodyweight_kg: 84, gym: "Forge Barbell Club", done_on: d, entered_by: "h4", confirmed_by: null, status: "pending", sample: true },
    { id: "tr-p2", session_id: "td-went", lifter_id: "h7", event: "squat", value: 220, bodyweight_kg: 95, gym: "Forge Barbell Club", done_on: d, entered_by: "h4", confirmed_by: null, status: "pending", sample: true },
  );
}

export async function signOut() {
  if (LIVE) {
    if (auth) authCall("/logout", {}, auth.access).catch(() => {});
    clearTimeout(refreshTimer); keepAuth(null); return;
  }
  const db = demo(); db.me = null; saveDemo(db);
}

/* ════════════ live calls ════════════ */
async function call(action, body = {}, fn = "spotme") {
  const t = await token();
  const res = await fetch(BASE + "/functions/v1/" + fn, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: CFG.key, Authorization: "Bearer " + (t || CFG.key) },
    body: JSON.stringify({ action, ...body }),
  }).catch(() => null);
  if (!res) fail("You seem to be offline. Try again in a moment.");
  const j = await res.json().catch(() => ({}));
  if (!res.ok) fail(j.message || "Something went wrong. Try again.");
  return j;
}

/* ════════════ demo ════════════ */
const DEMO_KEY = "spotme_demo_v1";
function seed() {
  const now = new Date();
  const day = (off) => ymdIn(new Date(now.getTime() + off * 864e5), TZ);
  // sample members: made-up people with made-up numbers, metric
  const H = (id, name, level, sex, stats, contact = "") => ({ id, name, level, sex, stats: { unit: "kg", ...stats }, contact });
  const hosts = {
    h1: H("h1", "Maya Lopez", "intermediate", "female", { height_cm: 165, weight_kg: 62, body_fat: 22, bench: 50, squat: 85, deadlift: 105, curl: 12, mile: 540, cardio: 40 }, "Sample: ig @maya.lifts"),
    h2: H("h2", "Dev Patel", "advanced", "male", { height_cm: 178, weight_kg: 84, body_fat: 14, bench: 145, squat: 190, deadlift: 220, curl: 34, mile: 450, cardio: 45 }),
    h3: H("h3", "Sam Okafor", "beginner", "male", { height_cm: 183, weight_kg: 90, body_fat: 24, bench: 70, squat: 90, deadlift: 120, mile: 660, cardio: 20 }),
    h4: H("h4", "Rhea Kim", "elite", "female", { height_cm: 160, weight_kg: 58, body_fat: 17, bench: 85, squat: 130, deadlift: 150, curl: 22, mile: 400, cardio: 90 }),
    h5: H("h5", "Jonah Reyes", "intermediate", "male", { height_cm: 175, weight_kg: 77, body_fat: 16, bench: 100, squat: 130, deadlift: 165, mile: 510, cardio: 35 }),
    h6: H("h6", "Ana Torres", "beginner", "female", { height_cm: 170, weight_kg: 66, body_fat: 27, bench: 30, squat: 50, deadlift: 70, mile: 720, cardio: 25 }),
    h7: H("h7", "Leo Brandt", "advanced", "male", { height_cm: 188, weight_kg: 95, body_fat: 15, bench: 160, squat: 215, deadlift: 250, curl: 40, mile: 480, cardio: 50 }),
  };
  // later today when there's room, otherwise tomorrow evening
  const nowMin = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now)) * 60;
  const todaySlot = nowMin < 20 * 60 ? { d: 0, m: Math.min(22 * 60, Math.ceil((nowMin + 120) / 30) * 30) } : { d: 1, m: 18 * 60 };
  const rows = [
    { host: "h1", level: "intermediate", gym: "Iron Works, Main St", ...todaySlot, focus: "Legs", want: 2, partners: ["h6"], note: "Squats then RDLs. Happy to spot and share a rack." },
    { host: "h3", level: "beginner", gym: "Northside Community Gym", d: 1, m: 7 * 60, focus: "Full body", want: 2, partners: [], note: "Still learning the bench setup. Patient people welcome." },
    { host: "h2", level: "advanced", gym: "Forge Barbell Club", d: 1, m: 17 * 60 + 30, focus: "Powerlifting", want: 1, partners: ["h7"], note: "Heavy singles on bench. Need a confident spotter." },
    { host: "h4", level: "elite", gym: "Forge Barbell Club", d: 2, m: 6 * 60, focus: "Olympic lifts", want: 3, partners: [], note: "Meet prep: snatch and clean & jerk doubles." },
    { host: "h5", level: "intermediate", gym: "Iron Works, Main St", d: 3, m: 12 * 60 + 15, focus: "Upper", want: 2, partners: ["h1"], note: "" },
    { host: "h6", level: "beginner", gym: "Campus Rec Center", d: 4, m: 16 * 60, focus: "Arms & shoulders", want: 1, partners: [], note: "Easy session, good vibes only.", open: "women" },
    { host: "h7", level: "advanced", gym: "Riverside Fitness", d: 5, m: 19 * 60, focus: "Pull", want: 4, partners: ["h2"], note: "Weighted pull-ups and rows." },
    { host: "h4", level: "advanced", gym: "Forge Barbell Club", d: 6, m: 10 * 60, focus: TEST_DAY, want: 8, partners: ["h2", "h5"], note: "Monthly Test Day: weigh in, then bench, squat, deadlift singles. Mile on the track after." },
  ];
  const sessions = rows.map((r, i) => {
    const date = day(r.d);
    return {
      id: "s" + (i + 1), sample: true, host: hosts[r.host], level: r.level, gym: r.gym, date, start_min: r.m, tz: TZ,
      starts_at: instantIn(date, r.m, TZ).toISOString(), focus: r.focus, partners_wanted: r.want, note: r.note, open_to: r.open || "everyone",
      partners: r.partners.map((p) => hosts[p]), created_at: now.toISOString(),
    };
  });
  return { sessions, me: null, reports: [], members: hosts, links: [], messages: [], results: sampleResults(hosts, now), ...sampleTraining(hosts, now) };
}

/* Last month's sample Test Days: witnessed results that fill the Verified maxes board. */
function sampleResults(hosts, now) {
  const day = addDays(todayIn(TZ, now), -24), out = [];
  const at = { "Forge Barbell Club": ["h2", "h4", "h7", "h5"], "Iron Works, Main St": ["h1", "h3", "h6"] };
  let n = 0;
  for (const [gym, who] of Object.entries(at)) {
    who.forEach((id, i) => {
      const h = hosts[id], st = h.stats, bw = st.weight_kg, witness = who[(i + 1) % who.length];
      const r = (event, value) => out.push({ id: "tr" + ++n, session_id: "past-" + gym, lifter_id: id, event, value, bodyweight_kg: bw, gym, done_on: day, entered_by: who[0], confirmed_by: witness, status: "confirmed", sample: true });
      r("bench", st.bench); r("squat", st.squat); r("deadlift", st.deadlift);
      if (st.mile && st.cardio >= 35) r("mile", st.mile);
    });
  }
  return out;
}

/* Six weeks of made-up training for the sample members, built from their stats so the numbers make sense. */
function sampleTraining(hosts, now) {
  let seedN = 7; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return (seedN - 1) / 2147483646; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const today = todayIn(TZ, now);
  const r25 = (kg) => Math.max(2.5, Math.round(kg / 2.5) * 2.5);
  const gyms = { h1: "Iron Works, Main St", h2: "Forge Barbell Club", h3: "Northside Community Gym", h4: "Forge Barbell Club", h5: "Iron Works, Main St", h6: "Campus Rec Center", h7: "Riverside Fitness" };
  const plans = {
    push: (st, f) => [{ ex: "bench", top: st.bench }, { ex: "ohp", top: st.bench * 0.62 }, { ex: "incline", top: st.bench * 0.78 }],
    pull: (st, f) => [{ ex: "deadlift", top: st.deadlift }, { ex: "row", top: st.bench * 0.8 }, { ex: "curl", top: st.curl || st.bench * 0.25 }],
    legs: (st, f) => [{ ex: "squat", top: st.squat }, { ex: "rdl", top: st.deadlift * 0.6 }, { ex: "lunge", top: st.squat * 0.3 }],
  };
  const TITLES = { push: ["Push day", "Bench + shoulders", "Upper push"], pull: ["Pull day", "Deadlifts and rows", "Back day"], legs: ["Leg day", "Squat day", "Legs, again"] };
  const NOTES = ["", "", "Felt strong today.", "Last set was a grind.", "Moved well, kept rest short.", "New shoes helped.", "Tired but got it done.", ""];
  const workouts = [];
  let n = 0;
  for (const h of Object.values(hosts)) {
    const st = h.stats, runner = st.cardio >= 40 || h.id === "h4";
    const cycle = ["push", "pull", "legs"]; let ci = Math.floor(rnd() * 3);
    for (let d = 41; d >= 0; d--) {
      if (rnd() > (h.level === "beginner" ? 0.36 : 0.52)) continue;
      const day = addDays(today, -d), wk = (41 - d) / 7, grow = 0.86 + wk * 0.022;  // slow progress over the six weeks
      const base = { id: "w" + ++n, author: h.id, sample: true, done_on: day, tz: TZ, gym: gyms[h.id], feel: 2 + Math.floor(rnd() * 4), visibility: rnd() < 0.8 ? "everyone" : "connections", with: [], lifts: [], cardio: [], created_at: new Date(Date.parse(day + "T18:00:00Z") + rnd() * 3e6).toISOString() };
      if (runner && rnd() < 0.4) {
        const km = Math.round((3 + rnd() * 7) * 10) / 10, pace = (st.mile / 1.609) * (1.12 + rnd() * 0.2) / Math.min(1.04, grow + 0.12);
        base.cardio.push({ ex: "run", km, sec: Math.round(km * pace) });
        base.title = km > 8 ? "Long run" : pick(["Easy run", "Tempo run", "Morning run"]);
        base.duration_min = Math.round((km * pace) / 60); base.gym = "";
      } else {
        const kind = cycle[ci++ % 3];
        base.lifts = plans[kind](st).map((p) => {
          const top = r25(p.top * (0.72 + rnd() * 0.08) * grow), reps = pick([3, 5, 5, 8]);
          return { ex: p.ex, sets: Array.from({ length: 3 + Math.floor(rnd() * 2) }, () => ({ reps, kg: top })) };
        });
        if (rnd() < 0.25 && st.cardio) base.cardio.push({ ex: pick(["rower", "ride", "stairs"]), km: 0, sec: 600 + Math.round(rnd() * 900) });
        base.title = pick(TITLES[kind]); base.duration_min = 45 + Math.floor(rnd() * 40);
      }
      base.notes = pick(NOTES);
      workouts.push(base);
    }
  }
  // two partner sessions, logged once and crediting both
  // partner sessions, logged once and crediting both; the partner confirmed they were there
  const PAIRS = { h1: "h6", h6: "h1", h2: "h7", h7: "h2", h4: "h2", h5: "h1", h3: "h5" };
  for (const w of workouts) if (w.lifts.length && PAIRS[w.author] && rnd() < 0.45) { w.with = [PAIRS[w.author]]; w.confirmed = [PAIRS[w.author]]; if (!w.notes) w.notes = "Partner session. Spotted each other on the top sets."; }
  // records each workout set, against that member's earlier ones
  workouts.sort((a, b) => a.done_on.localeCompare(b.done_on));
  const seen = {};
  for (const w of workouts) { w.prs = findPRs(w, seen[w.author] || []); (seen[w.author] ||= []).push(w); }
  const SAYS = ["Strong week!", "That squat is moving.", "Pace is getting quick.", "Great work.", "Save me a rack next time.", "Clean numbers.", "Rest day tomorrow, you've earned it."];
  const ids = Object.keys(hosts), spots = {}, comments = [];
  for (const w of workouts) {
    if (w.visibility !== "everyone") continue;
    spots[w.id] = ids.filter((i) => i !== w.author && rnd() < 0.3 + (w.prs.length ? 0.3 : 0));
    if (rnd() < 0.22) comments.push({ id: "c" + ++n, wid: w.id, author: pick(ids.filter((i) => i !== w.author)), body: pick(SAYS), created_at: new Date(Date.parse(w.created_at) + 36e5).toISOString() });
  }
  return { workouts, spots, comments };
}
function demo() {
  let db = store.get(DEMO_KEY);
  // re-seed once every sample has gone past, so the demo never shows an empty board
  if (!db || !db.members || !db.workouts || !db.results || !db.sessions.some((s) => Date.parse(s.starts_at) > Date.now())) {
    const old = db || {}; db = seed();
    db.me = old.me || null; db.links = old.links || []; db.messages = old.messages || [];
    if (db.me) seedMine(db);
    if (old.workouts) {  // keep what you logged, your comments and your spots
      db.workouts.push(...old.workouts.filter((w) => w.author === "me"));
      db.comments.push(...(old.comments || []).filter((c) => c.author === "me" && db.workouts.some((w) => w.id === c.wid)));
      for (const [wid, who] of Object.entries(old.spots || {})) if (who.includes("me") && db.workouts.some((w) => w.id === wid)) (db.spots[wid] ||= []).push("me");
    }
    saveDemo(db);
  }
  if (!db.reviews) { db.reviews = sampleReviews(); saveDemo(db); }
  return db;
}
/* Demo: partner reviews between sample members, as if they'd trained together. */
function sampleReviews() {
  const at = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const R = (id, from, about, outcome, tags, note, d) => ({ id, session_id: "sample", from, about, outcome, tags, note, hidden: false, at: at(d), sample: true });
  return [
    R("rv1", "h6", "h1", "great", ["spotter", "easy"], "Maya talked me through my first 60 kg squat. Felt safe the whole time.", 1),
    R("rv2", "h7", "h2", "great", ["pushed", "on_time"], "Dev doesn't let you skip the last set. Best push day in months.", 2),
    R("rv3", "h1", "h5", "good", ["on_time", "form"], "Jonah fixed my deadlift setup in two minutes.", 3),
    R("rv4", "h2", "h4", "great", ["spotter", "pushed"], "Rhea spots bench like a pro and keeps the pace up.", 2),
    R("rv5", "h5", "h3", "good", ["easy"], "Sam was easy to train with and showed up early.", 5),
    R("rv6", "h4", "h7", "great", ["form", "spotter"], "Leo's cues on squat depth helped a lot.", 4),
    R("rv7", "h3", "h6", "great", ["easy", "on_time"], "Ana kept it fun. Already booked our next leg day.", 6),
    R("rv8", "h1", "h2", "great", ["spotter"], "Spotted my heavy single and called the lift-off perfectly.", 7),
    R("rv9", "h2", "h7", "good", ["pushed"], "Good energy, we hit every set we planned.", 8),
  ];
}
function reviewsAbout(db, id, self) {
  const rows = (db.reviews || []).filter((r) => r.about === id && r.outcome !== "no_show" && !r.hidden).sort((a, b) => b.at.localeCompare(a.at));
  const tags = {}; rows.forEach((r) => r.tags.forEach((t) => { tags[t] = (tags[t] || 0) + 1; }));
  return { count: rows.length, great: rows.filter((r) => r.outcome === "great").length, tags,
    recent: rows.filter((r) => r.note).slice(0, 5).map((r) => ({ ...(self ? { id: r.id } : {}), from: shortName((personOf(db, r.from) || { name: "Member" }).name), outcome: r.outcome, tags: r.tags, note: r.note, at: r.at, sample: !!r.sample })) };
}
const saveDemo = (db) => store.set(DEMO_KEY, db);
const pub = (p) => ({ id: p.id, name: shortName(p.name), level: p.level || null });
const view = (s, me) => ({ ...s, host: pub(s.host), partners: s.partners.map(pub), mine: !!me && s.host.id === me.id, joined: !!me && s.partners.some((p) => p.id === me.id) });
const needMe = (db) => { if (!db.me) fail("Sign in first."); return db.me; };
const myOpen = (db, me) => db.sessions.find((s) => s.host.id === me.id && Date.parse(s.starts_at) > Date.now());

const linkOf = (db, a, b) => db.links.find((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
function memberOf(db, id) {
  const me = db.me, m = id === "me" ? me : db.members[id];
  if (!m) return null;
  const link = me && id !== "me" ? linkOf(db, me.id, id) : null;
  const connection = id === (me && me.id) ? "self" : !me || !link ? "none"
    : link.status === "accepted" ? "connected" : link.status === "pending" ? (link.from === me.id ? "outgoing" : "incoming") : link.from === me.id ? "outgoing" : "none";
  const open = connection === "self" || connection === "connected";
  return { id: m.id, name: shortName(m.name), level: m.level || null, connection, note: connection === "incoming" ? link.note : "", sample: id !== "me",
    ...(open ? { sex: m.sex || null, stats: m.stats || {}, contact: m.contact || "" } : {}), reviews: reviewsAbout(db, m.id, connection === "self") };
}

/* ── training (demo) ── */
const personOf = (db, id) => (id === "me" ? db.me : db.members[id]);
const isConnected = (db, a, b) => { const l = linkOf(db, a, b); return !!l && l.status === "accepted"; };
/** What another member may see: yours always; theirs if public, or connections-only and you're connected. Hidden ones vanish. */
const canSee = (db, w) => !w.hidden && (w.author === (db.me && db.me.id) || w.visibility === "everyone" || (w.visibility === "connections" && db.me && isConnected(db, db.me.id, w.author)));
function workoutView(db, w) {
  const me = db.me, author = personOf(db, w.author) || { id: w.author, name: "Member" };
  const spots = (db.spots[w.id] || []);
  return {
    id: w.id, sample: !!w.sample, author: pub(author), mine: !!me && w.author === me.id, title: w.title, done_on: w.done_on, created_at: w.created_at,
    gym: w.gym || "", notes: w.notes || "", feel: w.feel ?? null, visibility: w.visibility, kind: w.kind || (w.lifts.length && w.cardio.length ? "mixed" : w.lifts.length ? "lift" : "cardio"),
    lifts: w.lifts, cardio: w.cardio, duration_min: w.duration_min ?? null, prs: w.prs || [],
    with: (w.with || []).map((id) => personOf(db, id)).filter(Boolean).map(pub),
    spots: spots.length, spotted: !!me && spots.includes(me.id), comments: db.comments.filter((c) => c.wid === w.id && !c.hidden).length,
    verified: (w.confirmed || []).length > 0, confirmed_by: (w.confirmed || []).map((id) => personOf(db, id)).filter(Boolean).map(pub),
    can_confirm: !!me && w.author !== me.id && (w.with || []).includes(me.id) && !(w.confirmed || []).includes(me.id),
    flags: !!me && (w.author === me.id || me.role === "moderator") ? (w.flags || []) : [], cleared: !!w.cleared,
  };
}
const newest = (a, b) => b.done_on.localeCompare(a.done_on) || String(b.created_at).localeCompare(String(a.created_at));
function demoReply(db, to) {
  const lines = ["Sample reply: sounds good, see you there.", "Sample reply: I'm in. Bring chalk.", "Sample reply: can't this week, next one?", "Sample reply: nice! what did you hit?"];
  setTimeout(() => {
    const d = demo(); if (!d.me || !isConnected(d, "me", to)) return;
    d.messages.push({ id: "msg" + Date.now(), from: to, to: "me", body: lines[Math.floor(Math.random() * lines.length)], at: new Date().toISOString(), read: false });
    saveDemo(d); document.dispatchEvent(new CustomEvent("spotme:messages"));
  }, 2200);
}
function sampleReports(db) {
  const w = db.workouts.find((x) => x.sample && x.visibility === "everyone");
  const c = db.comments[0];
  const s = db.sessions[1];
  return [
    { id: "r1", kind: "session", subject: s && s.id, reason: "Spam or fake", text: "Sample report: this host never shows up.", at: new Date(Date.now() - 72e5).toISOString(), reporter: "h5", count: 2, status: "open" },
    { id: "r2", kind: "comment", subject: c && c.id, reason: "Unsafe or harassing", text: "", at: new Date(Date.now() - 36e5).toISOString(), reporter: "h6", count: 1, status: "open" },
    { id: "r3", kind: "workout", subject: w && w.id, reason: "Wrong level or misleading", text: "Sample report: these numbers look made up.", at: new Date(Date.now() - 18e5).toISOString(), reporter: "h3", count: 1, status: "open" },
    { id: "r4", kind: "user", subject: "h7", reason: "Something else", text: "Sample report: asked for my number in a comment.", at: new Date(Date.now() - 9e5).toISOString(), reporter: "h1", count: 1, status: "open" },
  ].filter((r) => r.subject);
}
function reportSubject(db, r) {
  if (r.kind === "session") { const s = db.sessions.find((x) => x.id === r.subject); return s ? { label: `Session: ${s.focus} at ${s.gym}`, body: s.note, member: pub(s.host), hidden: !!s.hidden } : null; }
  if (r.kind === "workout") { const w = db.workouts.find((x) => x.id === r.subject); return w ? { label: `Workout: ${w.title}`, body: w.notes, member: pub(personOf(db, w.author)), hidden: !!w.hidden } : null; }
  if (r.kind === "comment") { const c = db.comments.find((x) => x.id === r.subject); return c ? { label: "Comment", body: c.body, member: pub(personOf(db, c.author)), hidden: !!c.hidden } : null; }
  if (r.kind === "message") { const m = db.messages.find((x) => x.id === r.subject); return m ? { label: "Message", body: m.body, member: pub(personOf(db, m.from)), hidden: false } : null; }
  const m = personOf(db, r.subject); return m ? { label: "Member", body: "", member: pub(m), hidden: false } : null;
}
function testDayView(db, s) {
  const me = db.me, people = [s.host, ...s.partners];
  return {
    id: s.id, gym: s.gym, date: s.date, start_min: s.start_min, starts_at: s.starts_at, sample: !!s.sample, host: pub(s.host), mine: !!me && s.host.id === me.id,
    attendees: people.map((p) => ({ ...pub(personOf(db, p.id) || p), me: !!me && p.id === me.id })),
    results: db.results.filter((r) => r.session_id === s.id).map((r) => ({
      id: r.id, lifter_id: r.lifter_id, event: r.event, value: r.value, bodyweight_kg: r.bodyweight_kg, status: r.status,
      confirmed_by: r.confirmed_by ? pub(personOf(db, r.confirmed_by) || { id: r.confirmed_by, name: "Member" }) : null,
      can_confirm: !!me && r.status === "pending" && r.lifter_id !== me.id && r.entered_by !== me.id,
      can_remove: !!me && r.entered_by === me.id && r.status !== "confirmed",
    })),
  };
}
/** A witness confirms: a plausible result counts at once (and raises the lifter's stats); an outlandish one waits for a moderator. */
function settleResult(db, r, witnessId) {
  const p = personOf(db, r.lifter_id) || {};
  r.confirmed_by = witnessId;
  r.status = resultLooksWrong(r, p.sex) ? "flagged" : "confirmed";
  if (r.status === "confirmed") raiseFromResult(p, r);
}
function raiseFromResult(p, r) {
  if (!p) return;
  const st = (p.stats ||= {});
  if (r.event === "mile") { if (!st.mile || r.value < st.mile) st.mile = r.value; }
  else if (!st[r.event] || r.value > st[r.event]) st[r.event] = r.value;
}
const needMod = (db) => { const me = needMe(db); if (me.role !== "moderator") fail("Moderators only."); return me; };

const demoApi = {
  async board() {
    const db = demo();
    return { me: db.me ? { ...db.me } : null, sessions: db.sessions.filter((s) => Date.parse(s.starts_at) > Date.now()).map((s) => view(s, db.me)) };
  },
  async saveProfile({ name, level, stats, contact }) {
    const db = demo(); const me = needMe(db);
    if (name != null) { const n = checkName(name); if (!n.ok) fail(n.reason); me.name = n.value; }
    if (level !== undefined) { if (level && !LEVELS.some((l) => l.id === level)) fail("Pick a level."); me.level = level || null; }
    if (stats !== undefined) { const st = checkStats(stats); if (!st.ok) fail(st.reason); const { sex, ...rest } = st.value; me.stats = rest; if ("sex" in stats) me.sex = sex || null; }
    if (contact !== undefined) me.contact = String(contact || "").replace(/\s+/g, " ").trim().slice(0, 80);
    db.sessions.forEach((s) => { if (s.host.id === me.id) s.host = { ...me }; s.partners = s.partners.map((p) => (p.id === me.id ? { ...me } : p)); });
    saveDemo(db); return { me: { ...me } };
  },
  async post(input) {
    const db = demo(); const me = needMe(db);
    if (myOpen(db, me)) fail("You already have an open session. Edit or delete it to post a new one.");
    const c = checkSession({ ...input, tz: TZ }); if (!c.ok) fail(c.reason);
    const s = { id: "m" + Date.now(), host: { ...me }, ...c.value, partners: [], created_at: new Date().toISOString() };
    db.sessions.push(s); saveDemo(db); return { session: view(s, me) };
  },
  async edit(id, input) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === id);
    if (!s || s.host.id !== me.id) fail("Only the host can edit this session.");
    const c = checkSession({ ...input, tz: s.tz || TZ }); if (!c.ok) fail(c.reason);
    if (c.value.partners_wanted < s.partners.length) fail(`${s.partners.length} people have joined. Partners wanted can't go below that.`);
    Object.assign(s, c.value); saveDemo(db); return { session: view(s, me) };
  },
  async remove(id) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === id);
    if (!s || s.host.id !== me.id) fail("Only the host can delete this session.");
    db.sessions = db.sessions.filter((x) => x.id !== id); saveDemo(db); return { ok: true };
  },
  async join(id) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === id);
    if (!s || Date.parse(s.starts_at) <= Date.now()) fail("This session has already started.");
    if (s.host.id === me.id) fail("You're hosting this one.");
    if (s.partners.some((p) => p.id === me.id)) fail("You've already joined.");
    if (s.partners.length >= s.partners_wanted) fail("This session is full.");
    if (!canJoinOpenTo(s.open_to, me.sex)) fail("This session is for one group only. Set Men or Women on your profile if it applies to you.");
    s.partners.push({ ...me }); saveDemo(db); return { session: view(s, me) };
  },
  async leave(id) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === id);
    if (!s) fail("That session is gone.");
    s.partners = s.partners.filter((p) => p.id !== me.id); saveDemo(db); return { session: view(s, me) };
  },
  async report(kind, id, reason, text) {
    const db = demo(); needMe(db);
    if (kind === "comment") { const c = db.comments.find((x) => x.id === id); if (!c) fail("That comment is gone."); }
    if (kind === "message") { const m = db.messages.find((x) => x.id === id); if (!m || m.to !== db.me.id) fail("You can report messages sent to you."); }
    db.reports.push({ id: "r" + Date.now(), kind, subject: id, reason, text: String(text || "").slice(0, 280), at: new Date().toISOString(), reporter: db.me.id, count: 1, status: "open" });
    saveDemo(db); return { ok: true };
  },
  async calendarLink() { return { url: "" }; },
  async toReview() {
    const db = demo(), me = needMe(db);
    const done = new Set((db.reviews || []).filter((r) => r.from === me.id).map((r) => `${r.session_id}:${r.about}`));
    const items = db.sessions.filter((s) => !s.cancelled && reviewOpen(s.starts_at) && (s.host.id === me.id || s.partners.some((p) => p.id === me.id)))
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
      .map((s) => ({ session: { id: s.id, focus: s.focus, gym: s.gym, date: s.date, start_min: s.start_min, tz: s.tz, starts_at: s.starts_at },
        people: [s.host, ...s.partners].filter((p) => p.id !== me.id && !done.has(`${s.id}:${p.id}`)).map(pub) }))
      .filter((i) => i.people.length);
    return { items };
  },
  async review(sessionId, subjectId, input) {
    const db = demo(), me = needMe(db);
    if (subjectId === me.id) fail("You can't review yourself.");
    const c = checkReview(input); if (!c.ok) fail(c.reason);
    const s = db.sessions.find((x) => x.id === sessionId);
    if (!s || s.cancelled) fail("That session isn't there anymore.");
    if (!reviewOpen(s.starts_at)) fail(Date.parse(s.starts_at) > Date.now() ? "You can review once the session has started." : "Reviews close 14 days after a session.");
    const people = [s.host.id, ...s.partners.map((p) => p.id)];
    if (!people.includes(me.id) || !people.includes(subjectId)) fail("You can only review people you were in a session with.");
    if ((db.reviews || []).some((r) => r.session_id === s.id && r.from === me.id && r.about === subjectId)) fail("You've already reviewed them for this session.");
    (db.reviews ||= []).push({ id: "rv" + Date.now(), session_id: s.id, from: me.id, about: subjectId, ...c.value, hidden: false, at: new Date().toISOString() });
    saveDemo(db); return { ok: true };
  },
  async reviewHide(id) {
    const db = demo(), me = needMe(db);
    const r = (db.reviews || []).find((x) => x.id === id);
    if (!r || r.about !== me.id) fail("You can only hide reviews about you.");
    r.hidden = true; saveDemo(db); return { ok: true };
  },
  async reviewsWall() {
    const db = demo();
    return { reviews: (db.reviews || []).filter((r) => r.outcome !== "no_show" && !r.hidden && r.note).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 24).map((r) => {
      const a = personOf(db, r.from) || { id: r.from, name: "Member" }, b = personOf(db, r.about) || { id: r.about, name: "Member" };
      return { from: pub(a), about: pub(b), outcome: r.outcome, tags: r.tags, note: r.note, at: r.at, sample: !!r.sample };
    }) };
  },
  async member(id) { const db = demo(); const m = memberOf(db, id); if (!m) fail("That member isn't here."); return { member: m }; },
  async connect(id, note) {
    const db = demo(); const me = needMe(db);
    if (!db.members[id]) fail("That member isn't here.");
    const hit = contactIn(note); if (hit) fail(`Take out "${hit}". Share contact details once you're connected.`);
    const link = linkOf(db, me.id, id);
    if (link && link.from === id && link.status === "pending") link.status = "accepted";
    else if (!link) db.links.push({ from: me.id, to: id, status: "pending", note: String(note || "").slice(0, 80) });
    saveDemo(db);
    // sample members say yes after a moment, so the demo can show a connection
    setTimeout(() => { const d = demo(); const l = linkOf(d, "me", id); if (l && l.status === "pending" && l.from === "me") { l.status = "accepted"; saveDemo(d); document.dispatchEvent(new CustomEvent("spotme:connections")); } }, 2500);
    return { member: memberOf(db, id) };
  },
  async respond(id, accept) {
    const db = demo(); const me = needMe(db);
    const link = db.links.find((l) => l.from === id && l.to === me.id && l.status === "pending");
    if (!link) fail("That request is gone.");
    link.status = accept ? "accepted" : "declined"; saveDemo(db); return { member: memberOf(db, id) };
  },
  async disconnect(id) { const db = demo(); const me = needMe(db); db.links = db.links.filter((l) => l !== linkOf(db, me.id, id)); saveDemo(db); return { ok: true }; },
  async connections() {
    const db = demo(); const me = needMe(db);
    const all = db.links.filter((l) => l.from === me.id || l.to === me.id).map((l) => memberOf(db, l.from === me.id ? l.to : l.from)).filter(Boolean);
    return { incoming: all.filter((m) => m.connection === "incoming"), outgoing: all.filter((m) => m.connection === "outgoing"), connected: all.filter((m) => m.connection === "connected") };
  },

  /* ── training ── */
  async logWorkout(input) {
    const db = demo(); const me = needMe(db);
    if (me.banned) fail("Your account can't post right now.");
    const c = checkWorkout(input, { tz: TZ }); if (!c.ok) fail(c.reason);
    const bad = c.value.with.find((id) => !isConnected(db, me.id, id)); if (bad) fail("You can tag people you're connected with.");
    const history = db.workouts.filter((w) => w.author === me.id);
    const w = { id: "mw" + Date.now(), author: me.id, ...c.value, created_at: new Date().toISOString() };
    w.prs = findPRs(w, history);
    w.flags = flagsFor(w, history, { sex: me.sex, weight_kg: (me.stats || {}).weight_kg });
    const patch = statsFrom(w, me.stats || {});
    if (Object.keys(patch).length) me.stats = { ...(me.stats || {}), ...patch };
    db.workouts.push(w); saveDemo(db);
    return { workout: workoutView(db, w), prs: w.prs, stats: patch, me: { ...me } };
  },
  async deleteWorkout(id) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id); if (!w || w.author !== me.id) fail("Only you can delete your workout.");
    db.workouts = db.workouts.filter((x) => x !== w); db.comments = db.comments.filter((c) => c.wid !== id); delete db.spots[id];
    saveDemo(db); return { ok: true };
  },
  async feed(scope = "all") {
    const db = demo(); const me = db.me;
    let list = db.workouts.filter((w) => canSee(db, w));
    if (scope === "mine") list = me ? list.filter((w) => w.author === me.id || (w.with || []).includes(me.id)) : [];
    else if (scope === "connections") list = me ? list.filter((w) => w.author === me.id || isConnected(db, me.id, w.author)) : [];
    return { workouts: list.sort(newest).slice(0, 40).map((w) => workoutView(db, w)) };
  },
  async comments(id) {
    const db = demo(); const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    const me = db.me;
    return { comments: db.comments.filter((c) => c.wid === id && !c.hidden).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((c) => ({
      id: c.id, body: c.body, created_at: c.created_at, author: pub(personOf(db, c.author) || { id: c.author, name: "Member" }),
      mine: !!me && c.author === me.id, can_delete: !!me && (c.author === me.id || w.author === me.id) })) };
  },
  async spot(id, on) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    if (w.author === me.id) fail("You can't spot your own workout.");
    const list = (db.spots[id] ||= []);
    if (on && !list.includes(me.id)) list.push(me.id);
    if (!on) db.spots[id] = list.filter((x) => x !== me.id);
    saveDemo(db); return { spots: db.spots[id].length, spotted: !!on };
  },
  async comment(id, body) {
    const db = demo(); const me = needMe(db);
    if (me.banned) fail("Your account can't post right now.");
    const w = db.workouts.find((x) => x.id === id); if (!w || !canSee(db, w)) fail("That workout is gone.");
    const c = checkComment(body); if (!c.ok) fail(c.reason);
    db.comments.push({ id: "mc" + Date.now(), wid: id, author: me.id, body: c.value, created_at: new Date().toISOString() });
    saveDemo(db); return { ok: true };
  },
  async deleteComment(id) {
    const db = demo(); const me = needMe(db);
    const c = db.comments.find((x) => x.id === id); const w = c && db.workouts.find((x) => x.id === c.wid);
    if (!c || (c.author !== me.id && (!w || w.author !== me.id))) fail("You can delete your own comments, and comments on your workouts.");
    db.comments = db.comments.filter((x) => x !== c); saveDemo(db); return { ok: true };
  },
  async progress() {
    const db = demo(); const me = needMe(db);
    return { workouts: db.workouts.filter((w) => w.author === me.id).sort(newest).map((w) => workoutView(db, w)) };
  },
  async memberWorkouts(id) {
    const db = demo();
    return { workouts: db.workouts.filter((w) => w.author === id && canSee(db, w)).sort(newest).slice(0, 30).map((w) => workoutView(db, w)) };
  },
  /** kind: maxes | week | consistency | connections. opts: { metric, event, sex, gym } */
  async leaderboard(kind = "maxes", opts = {}) {
    const db = demo(); const me = db.me; const today = todayIn(TZ), start = weekStart(today);
    const ok = (p) => p && !p.banned && (!opts.sex || p.sex === opts.sex);
    const row = (p, value, extra = {}) => ({ member: pub(p), me: !!me && p.id === me.id, sample: p.id !== "me", value, ...extra });
    const everyone = [...Object.values(db.members), ...(me ? [me] : [])];
    if (kind === "maxes") {
      const event = opts.event || "total";
      const res = db.results.filter((r) => r.status === "confirmed" && (!opts.gym || r.gym === opts.gym));
      const rows = maxesBoard(res, event).map((r) => ({ r, p: personOf(db, r.lifter_id) })).filter(({ p }) => ok(p)).map(({ r, p }) => row(p, r.score, r));
      return { rows, gyms: [...new Set(db.results.filter((r) => r.status === "confirmed").map((r) => r.gym))].sort(), week_start: start };
    }
    if (kind === "week") {
      const metric = opts.metric || "volume_bw";
      const rows = everyone.filter(ok).map((p) => row(p, boardScore(db.workouts.filter((w) => w.author === p.id && w.done_on >= start && !w.hidden && w.visibility === "everyone" && (w.confirmed || []).length), metric, (p.stats || {}).weight_kg),
        { noWeight: metric === "volume_bw" && !(p.stats || {}).weight_kg })).filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
      return { rows, week_start: start };
    }
    if (kind === "consistency") {
      const rows = everyone.filter(ok).map((p) => row(p, trainingDays(db.workouts.filter((w) => w.author === p.id && w.visibility === "everyone" && countsOnBoards({ ...w, verified: (w.confirmed || []).length })), today)))
        .filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
      return { rows, week_start: start };
    }
    if (!me) return { rows: [], week_start: start };
    const metric = opts.metric || "volume_bw";
    const rows = everyone.filter((p) => ok(p) && (p.id === me.id || isConnected(db, me.id, p.id))).map((p) => {
      const ws = db.workouts.filter((w) => w.author === p.id && w.done_on >= start && w.visibility !== "only_me" && countsOnBoards({ ...w, verified: (w.confirmed || []).length }));
      return row(p, boardScore(ws, metric, (p.stats || {}).weight_kg), { noWeight: metric === "volume_bw" && !(p.stats || {}).weight_kg });
    }).filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value);
    return { rows, week_start: start };
  },

  /* ── verification ── */
  async confirmWorkout(id) {
    const db = demo(); const me = needMe(db);
    const w = db.workouts.find((x) => x.id === id);
    if (!w || !(w.with || []).includes(me.id) || w.author === me.id) fail("Only a partner tagged on this workout can confirm it.");
    if (!isConnected(db, me.id, w.author)) fail("You can confirm workouts for people you're connected with.");
    if ((w.confirmed || []).includes(me.id)) return { workout: workoutView(db, w) };
    const month = w.done_on.slice(0, 7);
    const used = db.workouts.filter((x) => x.author === w.author && x.done_on.slice(0, 7) === month && (x.confirmed || []).includes(me.id)).length;
    if (used >= PAIR_CAP) fail(`You've confirmed ${PAIR_CAP} of ${shortName(personOf(db, w.author).name)}'s workouts this month. The limit keeps the boards honest.`);
    (w.confirmed ||= []).push(me.id); saveDemo(db);
    return { workout: workoutView(db, w) };
  },
  async toConfirm() {
    const db = demo(); const me = needMe(db);
    const since = addDays(todayIn(TZ), -14);
    const workouts = db.workouts.filter((w) => w.done_on >= since && w.author !== me.id && (w.with || []).includes(me.id) && !(w.confirmed || []).includes(me.id)).map((w) => workoutView(db, w));
    const mineIn = new Set(db.sessions.filter((s) => s.focus === TEST_DAY && (s.host.id === me.id || s.partners.some((p) => p.id === me.id))).map((s) => s.id));
    const results = db.results.filter((r) => r.status === "pending" && mineIn.has(r.session_id) && r.lifter_id !== me.id && r.entered_by !== me.id).length;
    return { workouts, results };
  },
  /** Test Days you hosted or joined that have started (last 14 days), with attendees and results. */
  async testDays() {
    const db = demo(); const me = needMe(db);
    const since = Date.now() - 14 * 864e5;
    const list = db.sessions.filter((s) => s.focus === TEST_DAY && Date.parse(s.starts_at) <= Date.now() && Date.parse(s.starts_at) > since && (s.host.id === me.id || s.partners.some((p) => p.id === me.id)));
    return { testDays: list.sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map((s) => testDayView(db, s)) };
  },
  async recordResult(sessionId, input) {
    const db = demo(); const me = needMe(db);
    const s = db.sessions.find((x) => x.id === sessionId);
    if (!s || s.focus !== TEST_DAY || s.host.id !== me.id) fail("Only the host records Test Day results.");
    if (Date.parse(s.starts_at) > Date.now()) fail("Record results once the Test Day has started.");
    if (Date.now() - Date.parse(s.starts_at) > 7 * 864e5) fail("Results can be added for 7 days after a Test Day.");
    if (![s.host.id, ...s.partners.map((p) => p.id)].includes(input.lifter_id)) fail("Pick someone who was at this Test Day.");
    const c = checkResult(input); if (!c.ok) fail(c.reason);
    const r = { id: "r" + Date.now(), session_id: s.id, lifter_id: input.lifter_id, ...c.value, gym: s.gym, done_on: s.date, entered_by: me.id, confirmed_by: null, status: "pending" };
    db.results = db.results.filter((x) => !(x.session_id === s.id && x.lifter_id === r.lifter_id && x.event === r.event && x.status !== "confirmed"));
    db.results.push(r); saveDemo(db);
    // demo: another sample attendee confirms after a moment, so you can see the whole flow
    const witness = [s.host, ...s.partners].find((p) => p.id !== me.id && p.id !== r.lifter_id && db.members[p.id]);
    if (witness) setTimeout(() => { const d = demo(); const x = d.results.find((y) => y.id === r.id); if (x && x.status === "pending") { settleResult(d, x, witness.id); saveDemo(d); document.dispatchEvent(new CustomEvent("spotme:results")); } }, 2500);
    return { testDay: testDayView(db, s) };
  },
  async removeResult(id) {
    const db = demo(); const me = needMe(db);
    const r = db.results.find((x) => x.id === id);
    if (!r || r.entered_by !== me.id || r.status === "confirmed") fail("You can remove results you entered that aren't confirmed yet.");
    db.results = db.results.filter((x) => x !== r); saveDemo(db); return { ok: true };
  },
  async confirmResult(id) {
    const db = demo(); const me = needMe(db);
    const r = db.results.find((x) => x.id === id);
    const s = r && db.sessions.find((x) => x.id === r.session_id);
    if (!r || !s || ![s.host.id, ...s.partners.map((p) => p.id)].includes(me.id)) fail("Only someone who was at the Test Day can confirm.");
    if (r.lifter_id === me.id) fail("Someone else has to confirm your own result.");
    if (r.entered_by === me.id) fail("Another attendee has to confirm the results you entered.");
    if (r.status !== "pending") return { ok: true, status: r.status };
    settleResult(db, r, me.id); saveDemo(db);
    return { ok: true, status: r.status };
  },
  async inbox() {
    const db = demo(); const me = needMe(db);
    const threads = new Map();
    for (const m of db.messages) {
      if (m.from !== me.id && m.to !== me.id) continue;
      const other = m.from === me.id ? m.to : m.from;
      const t = threads.get(other) || { member: pub(personOf(db, other) || { id: other, name: "Member" }), unread: 0, last: null };
      if (!t.last || m.at > t.last.at) t.last = { body: m.body, at: m.at, mine: m.from === me.id };
      if (m.to === me.id && !m.read) t.unread++;
      threads.set(other, t);
    }
    const list = [...threads.values()].sort((a, b) => b.last.at.localeCompare(a.last.at));
    return { threads: list, unread: list.reduce((n, t) => n + t.unread, 0) };
  },
  async thread(id) {
    const db = demo(); const me = needMe(db);
    const msgs = db.messages.filter((m) => (m.from === me.id && m.to === id) || (m.from === id && m.to === me.id)).sort((a, b) => a.at.localeCompare(b.at));
    msgs.forEach((m) => { if (m.to === me.id) m.read = true; });
    saveDemo(db);
    return { member: memberOf(db, id), connected: isConnected(db, me.id, id), messages: msgs.map((m) => ({ id: m.id, body: m.body, at: m.at, mine: m.from === me.id })) };
  },
  async send(id, body) {
    const db = demo(); const me = needMe(db);
    if (!isConnected(db, me.id, id)) fail("You can message people you're connected with.");
    const c = checkComment(body, WLIMITS.message); if (!c.ok) fail(c.reason);
    const m = { id: "msg" + Date.now(), from: me.id, to: id, body: c.value, at: new Date().toISOString(), read: false };
    db.messages.push(m); saveDemo(db);
    if (db.members[id]) demoReply(db, id);
    return { message: { id: m.id, body: m.body, at: m.at, mine: true } };
  },
  async saveSettings({ email_ok }) {
    const db = demo(); const me = needMe(db);
    me.email_ok = !!email_ok; saveDemo(db); return { me: { ...me } };
  },
  async deleteAccount() {
    const db = demo(); const me = needMe(db);
    db.sessions = db.sessions.filter((s) => s.host.id !== me.id).map((s) => ({ ...s, partners: s.partners.filter((p) => p.id !== me.id) }));
    db.workouts = db.workouts.filter((w) => w.author !== me.id);
    db.comments = db.comments.filter((c) => c.author !== me.id);
    for (const k of Object.keys(db.spots)) db.spots[k] = db.spots[k].filter((x) => x !== me.id);
    db.messages = db.messages.filter((m) => m.from !== me.id && m.to !== me.id);
    db.results = db.results.filter((r) => r.lifter_id !== me.id);
    db.links = db.links.filter((l) => l.from !== me.id && l.to !== me.id);
    db.me = null; saveDemo(db); return { ok: true };
  },
  /** Demo only: six weeks of sample training in your name, so the charts have something to show. */
  async demoHistory() {
    const db = demo(); const me = needMe(db);
    const st = { weight_kg: 80, bench: 90, squat: 120, deadlift: 150, curl: 16, mile: 510, cardio: 45, ...(me.stats || {}) };
    const t = sampleTraining({ me: { id: "me", level: me.level || "intermediate", sex: me.sex, stats: st } }, new Date());
    db.workouts = db.workouts.filter((w) => !(w.author === "me" && w.sample));
    db.workouts.push(...t.workouts.map((w) => ({ ...w, id: "mh-" + w.id, gym: w.gym || "", sample: true, with: [] })));
    saveDemo(db); return { ok: true };
  },
  /** Demo only: try the moderator tools with sample reports. */
  async demoModerator(on) {
    const db = demo(); const me = needMe(db);
    me.role = on ? "moderator" : "member";
    if (on && !db.reports.some((r) => r.status === "open")) db.reports.push(...sampleReports(db));
    // and one flagged workout and one flagged Test Day result to review
    if (on && !db.workouts.some((w) => w.id === "w-flag")) {
      db.workouts.push({ id: "w-flag", author: "h3", sample: true, title: "Huge day??", done_on: todayIn(TZ), tz: TZ, gym: "Northside Community Gym", visibility: "everyone", with: [], confirmed: [], notes: "Sample: new deadlift PR",
        lifts: [{ ex: "deadlift", sets: [{ reps: 3, kg: 300 }] }], cardio: [], duration_min: 50, prs: [], created_at: new Date().toISOString(), flags: [{ ex: "deadlift", why: "above_elite", value: 330, limit: 324 }] });
      db.results.push({ id: "tr-flag", session_id: "past-x", lifter_id: "h6", event: "bench", value: 140, bodyweight_kg: 66, gym: "Campus Rec Center", done_on: addDays(todayIn(TZ), -4), entered_by: "h1", confirmed_by: "h3", status: "flagged", sample: true });
    }
    saveDemo(db); return { me: { ...me } };
  },
  async modFlags() {
    const db = demo(); needMod(db);
    const workouts = db.workouts.filter((w) => (w.flags || []).length && !(w.confirmed || []).length && !w.cleared && !w.rejected).map((w) => workoutView(db, w));
    const results = db.results.filter((r) => r.status === "flagged").map((r) => ({ id: r.id, event: r.event, value: r.value, bodyweight_kg: r.bodyweight_kg, gym: r.gym, done_on: r.done_on,
      member: pub(personOf(db, r.lifter_id) || { id: r.lifter_id, name: "Member" }), confirmed_by: pub(personOf(db, r.confirmed_by) || { id: r.confirmed_by, name: "Member" }) }));
    return { workouts, results };
  },
  async modClear(type, id, ok) {
    const db = demo(); needMod(db);
    if (type === "workout") { const w = db.workouts.find((x) => x.id === id); if (!w) fail("That workout is gone."); if (ok) w.cleared = true; else w.rejected = true; }
    else { const r = db.results.find((x) => x.id === id); if (!r) fail("That result is gone."); r.status = ok ? "confirmed" : "rejected"; if (ok) raiseFromResult(personOf(db, r.lifter_id), r); }
    saveDemo(db); return { ok: true };
  },
  async modReports() {
    const db = demo(); needMod(db);
    const open = db.reports.filter((r) => r.status === "open");
    return { reports: open.map((r) => ({ id: r.id, kind: r.kind, reason: r.reason, text: r.text || "", at: r.at, count: open.filter((x) => x.kind === r.kind && x.subject === r.subject).length,
      reporter: pub(personOf(db, r.reporter) || { id: r.reporter, name: "Member" }), subject: reportSubject(db, r) })).sort((a, b) => b.at.localeCompare(a.at)) };
  },
  async modResolve(id, { outcome, hide, ban, note }) {
    const db = demo(); needMod(db);
    const r = db.reports.find((x) => x.id === id); if (!r) fail("That report is gone.");
    const sub = reportSubject(db, r);
    if (hide) {
      const list = { session: db.sessions, workout: db.workouts, comment: db.comments }[r.kind];
      const item = list && list.find((x) => x.id === r.subject); if (item) item.hidden = true;
      if (r.kind === "session") db.sessions = db.sessions.filter((x) => !x.hidden);
    }
    if (ban && sub && sub.member && db.members[sub.member.id]) db.members[sub.member.id].banned = true;
    // one decision closes every open report on the same thing
    db.reports.forEach((x) => { if (x.status === "open" && x.kind === r.kind && x.subject === r.subject) { x.status = outcome === "dismissed" ? "dismissed" : "actioned"; x.resolution = String(note || "").slice(0, 200); } });
    saveDemo(db); return { ok: true };
  },
};

const liveApi = {
  board: () => call("board"),
  saveProfile: (p) => call("profile_save", p),
  post: (s) => call("post", { session: { ...s, tz: TZ } }),
  edit: (id, s) => call("edit", { id, session: s }),
  remove: (id) => call("delete", { id }),
  join: (id) => call("join", { id }),
  leave: (id) => call("leave", { id }),
  calendarLink: () => call("calendar_link"),
  member: (id) => call("member", { id }),
  connect: (id, note) => call("connect", { id, note }),
  respond: (id, accept) => call("respond", { id, accept }),
  disconnect: (id) => call("disconnect", { id }),
  connections: () => call("connections"),
  toReview: () => call("to_review"),
  review: (sessionId, subjectId, r) => call("review", { session_id: sessionId, subject_id: subjectId, ...r }),
  reviewHide: (id) => call("review_hide", { id }),
  reviewsWall: () => call("reviews_wall"),
  logWorkout: (w) => call("log_workout", { workout: { ...w, tz: TZ } }, "spotme-train"),
  deleteWorkout: (id) => call("delete_workout", { id }, "spotme-train"),
  feed: (scope) => call("feed", { scope }, "spotme-train"),
  comments: (id) => call("comments", { id }, "spotme-train"),
  spot: (id, on) => call("spot", { id, on }, "spotme-train"),
  comment: (id, body) => call("comment", { id, body }, "spotme-train"),
  deleteComment: (id) => call("delete_comment", { id }, "spotme-train"),
  progress: () => call("progress", {}, "spotme-train"),
  memberWorkouts: (id) => call("member_workouts", { id }, "spotme-train"),
  leaderboard: (kind, opts) => call("leaderboard", { kind, ...opts, tz: TZ }, "spotme-train"),
  confirmWorkout: (id) => call("confirm_workout", { id }, "spotme-train"),
  toConfirm: () => call("to_confirm", {}, "spotme-train"),
  testDays: () => call("test_days", {}, "spotme-train"),
  recordResult: (session_id, r) => call("record_result", { session_id, ...r }, "spotme-train"),
  removeResult: (id) => call("remove_result", { id }, "spotme-train"),
  confirmResult: (id) => call("confirm_result", { id }, "spotme-train"),
  modFlags: () => call("mod_flags", {}, "spotme-train"),
  modClear: (type, id, ok) => call("mod_clear", { type, id, ok }, "spotme-train"),
  inbox: () => call("inbox", {}, "spotme-train"),
  thread: (id) => call("thread", { id }, "spotme-train"),
  send: (id, body) => call("send", { id, body }, "spotme-train"),
  saveSettings: (p) => call("settings_save", p, "spotme-train"),
  deleteAccount: () => call("delete_account", {}, "spotme-train"),
  modReports: () => call("mod_reports", {}, "spotme-train"),
  modResolve: (id, p) => call("mod_resolve", { id, ...p }, "spotme-train"),
};
liveApi.report = (kind, id, reason, text) => call("report", { kind, id, reason, text }, kind === "session" || kind === "user" ? "spotme" : "spotme-train");

export const api = LIVE ? liveApi : demoApi;
export const signedIn = () => (LIVE ? !!auth : !!(store.get(DEMO_KEY) || {}).me);
export const viewerTz = TZ;
