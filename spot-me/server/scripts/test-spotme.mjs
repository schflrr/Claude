// Spot Me server tests: the real edge-function code (spotme, spotme-reminders, spotme-calendar) under Node,
// with a fake database (the RPCs follow schema.sql) and a fake email service. Nothing real is touched.
//
//   npm test        (or: node --import ./server/scripts/test-policy/register.mjs server/scripts/test-spotme.mjs)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { ymdIn } from "../functions/_shared/levels.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com", CRON_KEY: "k".repeat(32) };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const net = makeNet();

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const users = {
  "tok-a": { id: A, email: "alex@example.com", user_metadata: { name: "Alex Rivera" } },
  "tok-b": { id: B, email: "bea@example.com", user_metadata: { name: "Bea Chen" } },
  "tok-c": { id: C, email: "cal@example.com", user_metadata: {} },
  "tok-d": { id: D, email: "dee@example.com", user_metadata: { name: "Dee" } },
};
globalThis.__db = makeDb({}, users);
const db = globalThis.__db;

await import("../functions/spotme/index.ts");
await import("../functions/spotme-reminders/index.ts");
await import("../functions/spotme-calendar/index.ts");
const [spotme, reminders, calendar] = handlers;

const call = async (action, body = {}, tok) => {
  const res = await spotme(new Request("https://x/functions/v1/spotme", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  return { status: res.status, ...(await res.json()) };
};
const tomorrow = ymdIn(new Date(Date.now() + 864e5), "UTC");
const session = (o = {}) => ({ level: "intermediate", gym: "Iron Works", date: tomorrow, start_min: 18 * 60, focus: "Legs", partners_wanted: 2, note: "Squats", tz: "UTC", ...o });
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

await test("visitors can read the board, but not post", async () => {
  const r = await call("board");
  assert.equal(r.status, 200); assert.equal(r.me, null); assert.deepEqual(r.sessions, []);
  assert.equal((await call("post", { session: session() })).status, 401);
});

await test("first signed-in call creates the member from their sign-in name", async () => {
  const r = await call("board", {}, "tok-a");
  assert.deepEqual(r.me, { id: A, name: "Alex Rivera", level: null, sex: null, stats: {}, contact: "", role: "member", email_ok: true });
  const c = await call("board", {}, "tok-c");
  assert.equal(c.me.name, "cal");
});

let sid;
await test("post: checked on the server; the board shows short names and never emails", async () => {
  assert.match((await call("post", { session: session({ partners_wanted: 9 }) }, "tok-a")).message, /1 to 4/);
  assert.match((await call("post", { session: session({ note: "text me 818 555 0134" }) }, "tok-a")).message, /Contact details/);
  assert.match((await call("post", { session: session({ date: "2020-01-01" }) }, "tok-a")).message, /already passed/);
  const r = await call("post", { session: session() }, "tok-a");
  assert.equal(r.status, 200); sid = r.session.id;
  assert.equal(r.session.host.name, "Alex R."); assert.equal(r.session.mine, true);
  const board = await call("board", {}, "tok-b");
  assert.equal(board.sessions.length, 1);
  assert.ok(!JSON.stringify(board).includes("@example.com"), "no email on the board");
  assert.equal(db.tables.lifters.find((l) => l.id === A).level, "intermediate", "level saved to profile on first post");
});

await test("one open session per host", async () => {
  const r = await call("post", { session: session({ start_min: 19 * 60 }) }, "tok-a");
  assert.equal(r.status, 409); assert.match(r.message, /already have an open session/);
});

await test("join: emails the host once; full sessions refuse; host can't join their own", async () => {
  assert.equal((await call("join", { id: sid }, "tok-a")).status, 409);
  net.emails.length = 0;
  const j = await call("join", { id: sid }, "tok-b");
  assert.equal(j.status, 200); assert.equal(j.session.joined, true); assert.equal(j.session.partners.length, 1);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "alex@example.com"); assert.match(net.emails[0].subject, /Bea C\. joined/);
  assert.equal((await call("join", { id: sid }, "tok-b")).status, 409, "already joined");
  await call("join", { id: sid }, "tok-c");
  const full = await call("join", { id: sid }, "tok-d");
  assert.equal(full.status, 409); assert.match(full.message, /full/);
});

await test("leave frees the spot and tells the host; rejoining doesn't email again", async () => {
  net.emails.length = 0;
  const l = await call("leave", { id: sid }, "tok-c");
  assert.equal(l.session.partners.length, 1); assert.match(net.emails[0].subject, /can't make/);
  net.emails.length = 0;
  await call("join", { id: sid }, "tok-c");
  assert.equal(net.emails.length, 0, "join notice goes once per person");
});

await test("edit: host only, can't drop below who joined, partners told about a new time", async () => {
  assert.equal((await call("edit", { id: sid, session: session() }, "tok-b")).status, 403);
  assert.match((await call("edit", { id: sid, session: session({ partners_wanted: 1 }) }, "tok-a")).message, /can't go below/);
  net.emails.length = 0;
  const e = await call("edit", { id: sid, session: session({ start_min: 19 * 60, partners_wanted: 3 }) }, "tok-a");
  assert.equal(e.status, 200); assert.equal(e.session.start_min, 19 * 60);
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["bea@example.com", "cal@example.com"]);
  net.emails.length = 0;
  await call("edit", { id: sid, session: session({ start_min: 19 * 60, partners_wanted: 3, note: "new note" }) }, "tok-a");
  assert.equal(net.emails.length, 0, "a note change alone doesn't email");
});

await test("profile: name and level checked and saved", async () => {
  assert.match((await call("profile_save", { level: "legend" }, "tok-b")).message, /Pick a level/);
  const r = await call("profile_save", { name: "Bea Chen", level: "advanced" }, "tok-b");
  assert.equal(r.me.name, "Bea Chen"); assert.equal(r.me.level, "advanced");
  assert.match((await call("profile_save", { stats: { sex: "female", bench: 9999 } }, "tok-b")).message, /bench/);
  const st = await call("profile_save", { stats: { sex: "female", unit: "lb", weight_kg: 61.2, bench: 45.5, squat: 80, junk: 1 }, contact: "  ig: bea.lifts  " }, "tok-b");
  assert.equal(st.me.sex, "female"); assert.deepEqual(st.me.stats, { unit: "lb", weight_kg: 61.2, bench: 45.5, squat: 80 }); assert.equal(st.me.contact, "ig: bea.lifts");
});

await test("reminders: once per person, only sessions with partners, behind the cron key", async () => {
  const bad = await reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": "nope" } }));
  assert.equal(bad.status, 401);
  // move the session into the reminder window
  db.tables.lift_sessions.find((s) => s.id === sid).starts_at = new Date(Date.now() + 2 * 36e5).toISOString();
  const go = () => reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": env.CRON_KEY } })).then((r) => r.json());
  net.emails.length = 0;
  assert.deepEqual(await go(), { reminded: 3 });
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["alex@example.com", "bea@example.com", "cal@example.com"]);
  assert.match(net.emails.find((m) => m.to === "alex@example.com").text, /You(&#39;|')re hosting/);
  assert.deepEqual(await go(), { reminded: 0 }, "second run sends nothing");
});

await test("calendar feed: hashed token, hosted + joined sessions, wrong token refused", async () => {
  const { url } = await call("calendar_link", {}, "tok-b");
  const token = new URL(url).searchParams.get("t");
  assert.ok(token.length >= 40);
  assert.ok(!db.tables.lifters.some((l) => l.feed_token_hash === token), "the token itself isn't stored");
  const ok = await calendar(new Request(url));
  const ics = await ok.text();
  assert.equal(ok.status, 200);
  assert.match(ics, /BEGIN:VCALENDAR/); assert.match(ics, /SUMMARY:Spot Me: Legs with Alex R\./);
  assert.ok(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75), "lines folded at 75 bytes");
  assert.equal((await calendar(new Request("https://x/spotme-calendar?t=" + "x".repeat(43)))).status, 404);
});

await test("report: once per person; 3 reports hide a session; moderators emailed", async () => {
  net.emails.length = 0;
  assert.match((await call("report", { kind: "session", id: sid, reason: "Because" }, "tok-b")).message, /Pick a reason/);
  assert.equal((await call("report", { kind: "user", id: B, reason: "Spam or fake" }, "tok-b")).status, 400, "not yourself");
  for (const tok of ["tok-b", "tok-b", "tok-c"]) await call("report", { kind: "session", id: sid, reason: "Spam or fake" }, tok);
  assert.equal(db.tables.lift_reports.length, 2, "a second report from the same person changes nothing");
  assert.equal((await call("board", {}, "tok-d")).sessions.length, 1);
  await call("report", { kind: "session", id: sid, reason: "Unsafe or harassing", text: "details" }, "tok-d");
  assert.equal((await call("board", {}, "tok-d")).sessions.length, 0, "hidden after 3 reports");
  assert.ok(net.emails.every((m) => m.to === "mods@example.com")); assert.match(net.emails.at(-1).subject, /session hidden/);
});

await test("delete: host only; partners told; past sessions never on the board", async () => {
  db.tables.lift_sessions.forEach((s) => { s.hidden_at = null; });
  assert.equal((await call("delete", { id: sid }, "tok-b")).status, 403);
  net.emails.length = 0;
  assert.equal((await call("delete", { id: sid }, "tok-a")).ok, true);
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["bea@example.com", "cal@example.com"]);
  assert.equal((await call("board")).sessions.length, 0);
  // a past session is never listed
  const r = await call("post", { session: session() }, "tok-a");
  db.tables.lift_sessions.find((s) => s.id === r.session.id).starts_at = new Date(Date.now() - 60000).toISOString();
  assert.equal((await call("board")).sessions.length, 0);
});

await test("women-only sessions: only members whose profile says Women can join", async () => {
  db.tables.lifters.find((l) => l.id === D).banned_at = null;
  const r = await call("post", { session: session({ open_to: "women", start_min: 20 * 60 }) }, "tok-b");
  assert.equal(r.session.open_to, "women");
  const no = await call("join", { id: r.session.id }, "tok-c");
  assert.equal(no.status, 403); assert.match(no.message, /one group only/);
  await call("profile_save", { stats: { sex: "female" } }, "tok-c");
  assert.equal((await call("join", { id: r.session.id }, "tok-c")).status, 200);
  await call("delete", { id: r.session.id }, "tok-b");
});

await test("connections: request, accept, then stats and contact are visible; never before", async () => {
  const before = (await call("member", { id: B }, "tok-d")).member;
  assert.equal(before.connection, "none"); assert.equal(before.stats, undefined); assert.equal(before.contact, undefined);
  assert.match((await call("connect", { id: B, note: "add me 818 555 0134" }, "tok-d")).message, /once you're connected/);
  net.emails.length = 0;
  const req1 = await call("connect", { id: B, note: "Saw you at Forge" }, "tok-d");
  assert.equal(req1.member.connection, "outgoing"); assert.equal(req1.member.stats, undefined);
  assert.equal(net.emails[0].to, "bea@example.com"); assert.match(net.emails[0].subject, /wants to connect/);
  await call("connect", { id: B }, "tok-d"); assert.equal(net.emails.length, 1, "asking twice doesn't email twice");
  const inbox = await call("connections", {}, "tok-b");
  assert.equal(inbox.incoming.length, 1); assert.equal(inbox.incoming[0].note, "Saw you at Forge");
  const yes = await call("respond", { id: D, accept: true }, "tok-b");
  assert.equal(yes.member.connection, "connected");
  const after = (await call("member", { id: B }, "tok-d")).member;
  assert.equal(after.contact, "ig: bea.lifts"); assert.equal(after.stats.bench, 45.5); assert.equal(after.sex, "female");
  assert.equal((await call("connections", {}, "tok-d")).connected.length, 1);
  await call("disconnect", { id: B }, "tok-d");
  assert.equal((await call("member", { id: B }, "tok-d")).member.connection, "none");
  assert.equal((await call("member", { id: D })).member.stats, undefined, "visitors never see stats");
});

await test("connections: asking someone who already asked you is a yes; a decline isn't revealed", async () => {
  await call("connect", { id: A }, "tok-c");
  const back = await call("connect", { id: C }, "tok-a");
  assert.equal(back.member.connection, "connected");
  await call("connect", { id: A }, "tok-d");
  await call("respond", { id: D, accept: false }, "tok-a");
  assert.equal((await call("member", { id: A }, "tok-d")).member.connection, "outgoing", "the asker just sees it as still pending");
});

await test("banned members can read but not post or join", async () => {
  db.tables.lifters.find((l) => l.id === D).banned_at = new Date().toISOString();
  assert.equal((await call("board", {}, "tok-d")).status, 200);
  assert.equal((await call("post", { session: session() }, "tok-d")).status, 403);
});

await test("reviews: only people who shared a started session, once each; no-shows stay private", async () => {
  // a session that started two hours ago: C hosts, A and B joined, D was not there
  const past = new Date(Date.now() - 2 * 36e5);
  const [row] = (await db.from("lift_sessions").insert({ host_id: C, level: "intermediate", gym: "Forge", date: ymdIn(past, "UTC"), start_min: 600, tz: "UTC", starts_at: past.toISOString(), focus: "Pull", partners_wanted: 3, note: "", status: "open" }).select()).data;
  await db.from("lift_partners").insert([{ session_id: row.id, lifter_id: A }, { session_id: row.id, lifter_id: B }]);
  const todo = await call("to_review", {}, "tok-a");
  const item = todo.items.find((i) => i.session.id === row.id);
  assert.deepEqual(item.people.map((p) => p.id).sort(), [B, C].sort(), "everyone else in the session, never yourself");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", tags: ["on_time", "spotter"], note: "Great spotter on heavy rows" })).status, 401);
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", note: "dm me @alexlifts" }, "tok-a")).status, 400);
  assert.equal((await call("review", { session_id: row.id, subject_id: A, outcome: "great" }, "tok-a")).status, 400, "not yourself");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great", tags: ["on_time", "spotter"], note: "Great spotter on heavy rows" }, "tok-a")).status, 200);
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "good" }, "tok-a")).status, 409, "once per partner per session");
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "great" }, "tok-d")).status, 403, "D wasn't there");
  assert.equal((await call("review", { session_id: row.id, subject_id: A, outcome: "great" }, "tok-d")).status, 403);
  const sent = net.emails.length;
  assert.equal((await call("review", { session_id: row.id, subject_id: C, outcome: "no_show", tags: ["pushed"], note: "never came" }, "tok-b")).status, 200);
  assert.equal(net.emails.length, sent + 1, "moderators hear about no-shows");
  assert.ok(!(await call("to_review", {}, "tok-a")).items.some((i) => i.session.id === row.id && i.people.some((p) => p.id === C)), "reviewed people drop off the list");
  const m = (await call("member", { id: C }, "tok-d")).member;
  assert.equal(m.reviews.count, 1, "the no-show isn't counted publicly");
  assert.deepEqual(m.reviews.tags, { on_time: 1, spotter: 1 });
  assert.equal(m.reviews.recent[0].from, "Alex R."); assert.equal(m.reviews.recent[0].id, undefined, "ids only for the member themselves");
  const wall = (await call("reviews_wall")).reviews;
  assert.equal(wall.length, 1); assert.equal(wall[0].about.name, "cal"); assert.ok(!JSON.stringify(wall).includes("never came"));
  // the reviewed member can hide it; nobody else can
  const own = (await call("member", { id: C }, "tok-c")).member.reviews.recent[0];
  assert.equal((await call("review_hide", { id: own.id }, "tok-a")).status, 403);
  assert.equal((await call("review_hide", { id: own.id }, "tok-c")).status, 200);
  assert.equal((await call("member", { id: C }, "tok-d")).member.reviews.count, 0);
  assert.deepEqual((await call("reviews_wall")).reviews, []);
});

await test("reviews: not before a session starts, not after 14 days, not on cancelled sessions", async () => {
  const mk = async (when, status = "open") => {
    const [r] = (await db.from("lift_sessions").insert({ host_id: C, level: "intermediate", gym: "Forge", date: ymdIn(when, "UTC"), start_min: 600, tz: "UTC", starts_at: when.toISOString(), focus: "Legs", partners_wanted: 2, note: "", status }).select()).data;
    await db.from("lift_partners").insert({ session_id: r.id, lifter_id: A }); return r.id;
  };
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() + 36e5)), subject_id: C, outcome: "good" }, "tok-a")).status, 409);
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() - 15 * 864e5)), subject_id: C, outcome: "good" }, "tok-a")).status, 409);
  assert.equal((await call("review", { session_id: await mk(new Date(Date.now() - 36e5), "cancelled"), subject_id: C, outcome: "good" }, "tok-a")).status, 404);
});

console.log(`server: ${passed} tests passed`);
