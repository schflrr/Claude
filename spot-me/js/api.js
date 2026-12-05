/* Spot Me: sign-in and the data calls, live or demo, behind one interface.

   Live (js/config.js filled in): Supabase Auth's emailed magic link (the same four-call flow as the Lumevina
   site: /otp, the link lands with tokens in the hash, /user, /token refresh) and the `spotme` edge function.
   The email always comes from the verified token on the server, never from the page.

   Demo (config blank): sample sessions and a pretend sign-in, kept in localStorage. Same calls, same answers,
   so the board can't tell the difference. */

import { LEVELS, checkSession, checkName, shortName, instantIn, ymdIn, contactIn, canJoinOpenTo } from "./levels.js";
import { checkStats } from "./standards.js";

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
  saveDemo(db);
  return { sent: false };
}

export async function signOut() {
  if (LIVE) {
    if (auth) authCall("/logout", {}, auth.access).catch(() => {});
    clearTimeout(refreshTimer); keepAuth(null); return;
  }
  const db = demo(); db.me = null; saveDemo(db);
}

/* ════════════ live calls ════════════ */
async function call(action, body = {}) {
  const t = await token();
  const res = await fetch(BASE + "/functions/v1/spotme", {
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
  ];
  const sessions = rows.map((r, i) => {
    const date = day(r.d);
    return {
      id: "s" + (i + 1), sample: true, host: hosts[r.host], level: r.level, gym: r.gym, date, start_min: r.m, tz: TZ,
      starts_at: instantIn(date, r.m, TZ).toISOString(), focus: r.focus, partners_wanted: r.want, note: r.note, open_to: r.open || "everyone",
      partners: r.partners.map((p) => hosts[p]), created_at: now.toISOString(),
    };
  });
  return { sessions, me: null, reports: [], members: hosts, links: [] };
}
function demo() {
  let db = store.get(DEMO_KEY);
  // re-seed once every sample has gone past, so the demo never shows an empty board
  if (!db || !db.members || !db.sessions.some((s) => Date.parse(s.starts_at) > Date.now())) {
    const me = db && db.me, links = (db && db.links) || []; db = seed(); db.me = me || null; db.links = links; saveDemo(db);
  }
  return db;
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
    ...(open ? { sex: m.sex || null, stats: m.stats || {}, contact: m.contact || "" } : {}) };
}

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
    db.reports.push({ kind, id, reason, text: String(text || "").slice(0, 280), at: new Date().toISOString() }); saveDemo(db); return { ok: true };
  },
  async calendarLink() { return { url: "" }; },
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
};

const liveApi = {
  board: () => call("board"),
  saveProfile: (p) => call("profile_save", p),
  post: (s) => call("post", { session: { ...s, tz: TZ } }),
  edit: (id, s) => call("edit", { id, session: s }),
  remove: (id) => call("delete", { id }),
  join: (id) => call("join", { id }),
  leave: (id) => call("leave", { id }),
  report: (kind, id, reason, text) => call("report", { kind, id, reason, text }),
  calendarLink: () => call("calendar_link"),
  member: (id) => call("member", { id }),
  connect: (id, note) => call("connect", { id, note }),
  respond: (id, accept) => call("respond", { id, accept }),
  disconnect: (id) => call("disconnect", { id }),
  connections: () => call("connections"),
};

export const api = LIVE ? liveApi : demoApi;
export const signedIn = () => (LIVE ? !!auth : !!(store.get(DEMO_KEY) || {}).me);
export const viewerTz = TZ;
