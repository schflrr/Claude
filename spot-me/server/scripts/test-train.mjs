// Spot Me server tests for the training side: the real `spotme-train` function under Node, with the fake
// database and email service from test-policy/. Who can see what is the point of most of these.
//
//   npm test

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { todayIn, addDays } from "../functions/_shared/workouts.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const net = makeNet();

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", M = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const users = {
  "tok-a": { id: A, email: "alex@example.com", user_metadata: { name: "Alex Rivera" } },
  "tok-b": { id: B, email: "bea@example.com", user_metadata: { name: "Bea Chen" } },
  "tok-c": { id: C, email: "cal@example.com", user_metadata: { name: "Cal Ford" } },
  "tok-m": { id: M, email: "mod@example.com", user_metadata: { name: "Mo D" } },
};
const L = (id, email, name, extra = {}) => ({ id, email, display_name: name, level: "intermediate", sex: "male", stats: { unit: "kg", weight_kg: 80, bench: 100 }, contact: "", email_ok: true, banned_at: null, role: "member", ...extra });
globalThis.__db = makeDb({
  lifters: [L(A, "alex@example.com", "Alex Rivera"), L(B, "bea@example.com", "Bea Chen", { sex: "female", stats: { weight_kg: 60 } }), L(C, "cal@example.com", "Cal Ford"), L(M, "mod@example.com", "Mo D", { role: "moderator" })],
  lift_connections: [{ requester_id: A, addressee_id: B, status: "accepted", note: "" }],
}, users);
const db = globalThis.__db;

await import("../functions/spotme-train/index.ts");
const [train] = handlers;
const call = async (action, body = {}, tok) => {
  const res = await train(new Request("https://x/functions/v1/spotme-train", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  return { status: res.status, ...(await res.json()) };
};
const today = todayIn("UTC");
const lift = (kg, reps = 5, extra = {}) => ({ done_on: today, tz: "UTC", visibility: "everyone", lifts: [{ ex: "bench", sets: [{ reps, kg }, { reps, kg }] }], ...extra });
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

let w1, w2, bRun;
await test("log: checked on the server, saved, and a new best raises the profile stat", async () => {
  assert.equal((await call("log_workout", { workout: lift(100) })).status, 401);
  assert.match((await call("log_workout", { workout: { done_on: today, lifts: [] } }, "tok-a")).message, /at least one lift/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { done_on: addDays(today, 2) }) }, "tok-a")).message, /hasn't happened/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { notes: "text me 818 555 0134" }) }, "tok-a")).message, /Contact details/);
  assert.match((await call("log_workout", { workout: lift(100, 5, { with: [C] }) }, "tok-a")).message, /connected/);
  const r = await call("log_workout", { workout: lift(100, 5, { with: [B], title: "Bench day" }) }, "tok-a");
  assert.equal(r.status, 200); w1 = r.workout.id;
  assert.equal(r.workout.title, "Bench day"); assert.deepEqual(r.workout.with.map((p) => p.name), ["Bea C."]);
  assert.deepEqual(r.prs, [], "a first try isn't a record");
  assert.equal(r.stats.bench, 116.7, "5 x 100 kg is about 116.7 kg one-rep max, more than the 100 on the profile");
  assert.equal(db.tables.lifters.find((l) => l.id === A).stats.bench, 116.7);
  assert.equal(db.tables.workouts[0].volume_kg, 1000);
  const r2 = await call("log_workout", { workout: lift(105, 5, { visibility: "connections" }) }, "tok-a");
  w2 = r2.workout.id;
  assert.equal(r2.prs.length, 1); assert.equal(r2.prs[0].type, "e1rm"); assert.equal(r2.prs[0].prev, 116.7);
});

await test("feed: public for everyone, connections-only for connections, only-me for the owner", async () => {
  const w3 = (await call("log_workout", { workout: lift(60, 5, { visibility: "only_me" }) }, "tok-a")).workout.id;
  const ids = async (tok, scope = "all") => (await call("feed", { scope }, tok)).workouts.map((w) => w.id);
  assert.deepEqual((await ids()).sort(), [w1], "visitor: the public one");
  assert.deepEqual((await ids("tok-c")).sort(), [w1], "stranger: the public one");
  assert.deepEqual((await ids("tok-b")).sort(), [w1, w2].sort(), "connection: public + connections");
  assert.deepEqual((await ids("tok-a")).sort(), [w1, w2, w3].sort(), "owner: everything");
  assert.deepEqual(await ids("tok-c", "connections"), [], "no connections, empty");
  assert.deepEqual((await call("member_workouts", { id: A }, "tok-c")).workouts.map((w) => w.id), [w1]);
  assert.equal((await call("comments", { id: w2 }, "tok-c")).status, 404, "can't read comments on what you can't see");
  assert.ok(!JSON.stringify(await call("feed", {}, "tok-c")).includes("@example.com"), "no emails in the feed");
});

await test("spots: once per person, not on your own, only on what you can see", async () => {
  assert.equal((await call("spot", { id: w1, on: true }, "tok-a")).status, 400);
  assert.equal((await call("spot", { id: w2, on: true }, "tok-c")).status, 404);
  assert.deepEqual(await call("spot", { id: w1, on: true }, "tok-c"), { status: 200, spots: 1, spotted: true });
  assert.equal((await call("spot", { id: w1, on: true }, "tok-c")).spots, 1, "a second tap doesn't count twice");
  assert.equal((await call("spot", { id: w1, on: true }, "tok-b")).spots, 2);
  assert.equal((await call("spot", { id: w1, on: false }, "tok-b")).spots, 1);
  const f = (await call("feed", {}, "tok-c")).workouts.find((w) => w.id === w1);
  assert.equal(f.spotted, true); assert.equal(f.spots, 1);
});

await test("comments: the owner is emailed once a day per workout; delete by author or owner", async () => {
  net.emails.length = 0;
  assert.match((await call("comment", { id: w1, body: "   " }, "tok-c")).message, /Write something/);
  assert.equal((await call("comment", { id: w1, body: "Strong!" }, "tok-c")).status, 200);
  assert.equal((await call("comment", { id: w1, body: "Again" }, "tok-b")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "alex@example.com"); assert.match(net.emails[0].subject, /Cal F\. commented/);
  const cs = (await call("comments", { id: w1 }, "tok-c")).comments;
  assert.equal(cs.length, 2); assert.equal(cs[0].mine, true); assert.equal(cs[1].can_delete, false);
  assert.equal((await call("delete_comment", { id: cs[1].id }, "tok-c")).status, 403);
  assert.equal((await call("delete_comment", { id: cs[1].id }, "tok-a")).status, 200, "the workout's owner can tidy their comments");
  assert.equal((await call("feed", {}, "tok-c")).workouts.find((w) => w.id === w1).comments, 1);
});

await test("leaderboards: verified week needs a partner's confirmation; consistency and connections are self-reported", async () => {
  bRun = (await call("log_workout", { workout: { done_on: today, tz: "UTC", visibility: "everyone", cardio: [{ ex: "run", km: 5, sec: 1500 }] } }, "tok-b")).workout.id;
  const board = async (kind, opts = {}, tok) => (await call("leaderboard", { kind, tz: "UTC", ...opts }, tok)).rows.map((r) => [r.member.name, r.value]);
  assert.deepEqual(await board("week"), [], "nothing confirmed yet");
  assert.deepEqual((await board("consistency")).sort(), [["Alex R.", 1], ["Bea C.", 1]]);
  assert.deepEqual(await board("consistency", { sex: "female" }), [["Bea C.", 1]]);
  // Bea was tagged on Alex's bench day: she confirms
  assert.equal((await call("confirm_workout", { id: w1 }, "tok-c")).status, 403, "only a tagged partner");
  const r = await call("confirm_workout", { id: w1 }, "tok-b");
  assert.equal(r.workout.verified, true); assert.deepEqual(r.workout.confirmed_by.map((p) => p.name), ["Bea C."]);
  assert.deepEqual(await board("week"), [["Alex R.", 13]], "1000 kg / 80 kg bodyweight, confirmed and public");
  assert.deepEqual(await board("week", { metric: "count" }), [["Alex R.", 1]]);
  assert.deepEqual((await board("connections", { metric: "count" }, "tok-a")).sort(), [["Alex R.", 2], ["Bea C.", 1]], "you + connections: connections-only workouts count, only-me ones never");
  assert.deepEqual(await board("connections", {}, undefined), [], "needs a sign-in");
  assert.ok((await board("week", {}, "tok-c")).some(([n, v]) => n === "Cal F." && v === 0), "you're shown even at zero");
});

await test("confirmations: tagged + connected only, and one partner confirms at most 4 workouts a month for the same person", async () => {
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await call("log_workout", { workout: lift(60, 5, { with: [B], done_on: addDays(today, -i) }) }, "tok-a")).workout.id);
  assert.equal((await call("to_confirm", {}, "tok-b")).workouts.length, 5);
  const sameMonth = (await Promise.all(ids.map(async (id) => db.tables.workouts.find((w) => w.id === id)))).filter((w) => w.done_on.slice(0, 7) === today.slice(0, 7));
  // w1 (confirmed above) already counts for this month
  let okCount = 0, capped = 0;
  for (const w of sameMonth) { const r = await call("confirm_workout", { id: w.id }, "tok-b"); if (r.status === 200) okCount++; else { capped++; assert.match(r.message, /limit keeps the boards honest/); } }
  assert.equal(okCount, Math.min(sameMonth.length, 3), "4 a month, including the one from before");
  assert.equal(capped, Math.max(0, sameMonth.length - 3));
  assert.equal((await call("confirm_workout", { id: w1 }, "tok-b")).status, 200, "confirming again is harmless");
});

await test("flags: far past elite, or a jump of more than 10%, stays off the boards until confirmed or cleared", async () => {
  const big = await call("log_workout", { workout: lift(200, 5, { title: "Huge bench" }) }, "tok-c");   // 233 kg est. at 80 kg bodyweight
  assert.equal(big.workout.flags[0].why, "above_elite");
  const jump = await call("log_workout", { workout: lift(115, 5) }, "tok-a");   // 134 est. vs 122.5 best: +9.4%, fine
  assert.deepEqual(jump.workout.flags, []);
  const jump2 = await call("log_workout", { workout: lift(130, 5) }, "tok-a");  // 151.7 vs 134.2: +13%
  assert.equal(jump2.workout.flags[0].why, "jump");
  const before = (await call("leaderboard", { kind: "consistency", tz: "UTC" })).rows.find((r) => r.member.name === "Cal F.");
  assert.equal(before, undefined, "Cal's only workout is flagged, so he isn't on the board");
  assert.deepEqual((await call("feed", {}, "tok-b")).workouts.find((w) => w.id === big.workout.id).flags, [], "flags are only shown to the owner and moderators");
  assert.equal((await call("mod_flags", {}, "tok-a")).status, 403);
  const q = await call("mod_flags", {}, "tok-m");
  assert.ok(q.workouts.some((w) => w.id === big.workout.id)); assert.ok(q.workouts.some((w) => w.id === jump2.workout.id));
  await call("mod_clear", { type: "workout", id: big.workout.id, ok: true }, "tok-m");
  assert.equal((await call("leaderboard", { kind: "consistency", tz: "UTC" })).rows.find((r) => r.member.name === "Cal F.").value, 1, "cleared: it counts");
  assert.ok(!(await call("mod_flags", {}, "tok-m")).workouts.some((w) => w.id === big.workout.id));
});

await test("Test Day: the host records, another attendee confirms, then it's on Verified maxes", async () => {
  const sid = "22222222-2222-4222-8222-222222222222";
  db.tables.lift_sessions = [...(db.tables.lift_sessions || []), { id: sid, host_id: C, status: "open", focus: "Test day", gym: "Forge", level: "advanced", date: addDays(today, -1), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() - 864e5).toISOString(), partners_wanted: 8 }];
  db.tables.lift_partners = [...(db.tables.lift_partners || []), { session_id: sid, lifter_id: A }, { session_id: sid, lifter_id: M }];
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180, bodyweight_kg: 81 }, "tok-a")).status, 403, "only the host records");
  assert.match((await call("record_result", { session_id: sid, lifter_id: B, event: "squat", value: 100, bodyweight_kg: 60 }, "tok-c")).message, /was at this Test Day/);
  assert.match((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180 }, "tok-c")).message, /weigh-in/);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 175, bodyweight_kg: 81 }, "tok-c")).status, 200);
  assert.equal((await call("record_result", { session_id: sid, lifter_id: A, event: "squat", value: 180, bodyweight_kg: 81 }, "tok-c")).status, 200, "a correction replaces the unconfirmed one");
  assert.equal((await call("record_result", { session_id: sid, lifter_id: C, event: "deadlift", value: 230, bodyweight_kg: 80 }, "tok-c")).status, 200, "the host can record their own");
  assert.equal((await call("record_result", { session_id: sid, lifter_id: M, event: "bench", value: 260, bodyweight_kg: 80 }, "tok-c")).status, 200);
  const td = (await call("test_days", {}, "tok-a")).testDays[0];
  assert.equal(td.attendees.length, 3); assert.equal(td.results.length, 3);
  const squat = td.results.find((r) => r.event === "squat"), dl = td.results.find((r) => r.event === "deadlift"), bench = td.results.find((r) => r.event === "bench");
  assert.equal(squat.value, 180); assert.equal(squat.can_confirm, false, "not your own");
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-a")).status, 403);
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-c")).status, 403, "not the one who entered it");
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-b")).status, 403, "not someone who wasn't there");
  assert.equal((await call("to_confirm", {}, "tok-m")).results, 2);
  assert.equal((await call("confirm_result", { id: squat.id }, "tok-m")).status, "confirmed");
  assert.equal((await call("confirm_result", { id: dl.id }, "tok-a")).status, "confirmed");
  assert.equal((await call("confirm_result", { id: bench.id }, "tok-a")).status, "flagged", "260 kg bench at 80 kg: a moderator looks first");
  assert.equal(db.tables.lifters.find((l) => l.id === A).stats.squat, 180, "a witnessed max raises the stats");
  const maxes = await call("leaderboard", { kind: "maxes", event: "squat", tz: "UTC" });
  assert.deepEqual(maxes.rows.map((r) => [r.member.name, r.kg, r.ratio]), [["Alex R.", 180, 2.22]]); assert.deepEqual(maxes.gyms, ["Forge"]);
  assert.deepEqual((await call("leaderboard", { kind: "maxes", event: "bench", tz: "UTC" })).rows, [], "flagged isn't counted");
  assert.deepEqual((await call("leaderboard", { kind: "maxes", event: "total", tz: "UTC" })).rows, [], "a total needs all three lifts");
  const flagged = (await call("mod_flags", {}, "tok-m")).results;
  assert.equal(flagged.length, 1);
  await call("mod_clear", { type: "result", id: flagged[0].id, ok: false }, "tok-m");
  assert.equal(db.tables.test_results.find((r) => r.id === flagged[0].id).status, "rejected");
  // too early: a Test Day that hasn't started
  const later = "33333333-3333-4333-8333-333333333333";
  db.tables.lift_sessions.push({ id: later, host_id: C, status: "open", focus: "Test day", gym: "Forge", date: addDays(today, 2), start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 2 * 864e5).toISOString(), partners_wanted: 8 });
  assert.match((await call("record_result", { session_id: later, lifter_id: C, event: "bench", value: 100, bodyweight_kg: 80 }, "tok-c")).message, /once the Test Day has started/);
});

await test("messages: connections only; read receipts; a nudge email without the message, once a day", async () => {
  net.emails.length = 0;
  assert.equal((await call("send", { id: A, body: "hi" }, "tok-c")).status, 403, "not connected");
  assert.equal((await call("send", { id: B, body: "Bench Thursday?" }, "tok-a")).status, 200);
  assert.equal((await call("send", { id: B, body: "6pm" }, "tok-a")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "bea@example.com");
  assert.ok(!net.emails[0].text.includes("Bench Thursday"), "the email never carries the message");
  let inbox = await call("inbox", {}, "tok-b");
  assert.equal(inbox.unread, 2); assert.equal(inbox.threads[0].member.name, "Alex R."); assert.equal(inbox.threads[0].last.body, "6pm");
  const t = await call("thread", { id: A }, "tok-b");
  assert.equal(t.connected, true); assert.deepEqual(t.messages.map((m) => [m.body, m.mine]), [["Bench Thursday?", false], ["6pm", false]]);
  inbox = await call("inbox", {}, "tok-b"); assert.equal(inbox.unread, 0);
  assert.equal((await call("thread", { id: A }, "tok-c")).messages.length, 0, "can't read other people's threads");
});

await test("reports: only what you can see; messages only by the recipient; 3 reports hide a workout", async () => {
  const msg = db.tables.lift_messages[0];
  assert.equal((await call("report", { kind: "message", id: msg.id, reason: "Spam or fake" }, "tok-c")).status, 403);
  assert.equal((await call("report", { kind: "message", id: msg.id, reason: "Spam or fake" }, "tok-b")).status, 200);
  assert.equal((await call("report", { kind: "workout", id: w2, reason: "Spam or fake" }, "tok-c")).status, 404);
  for (const t of ["tok-c", "tok-b", "tok-m"]) assert.equal((await call("report", { kind: "workout", id: w1, reason: "Wrong level or misleading" }, t)).status, 200);
  assert.ok(db.tables.workouts.find((w) => w.id === w1).hidden_at, "hidden after 3");
  assert.ok(!(await call("feed", {}, "tok-c")).workouts.some((w) => w.id === w1));
  assert.ok((await call("feed", { scope: "mine" }, "tok-a")).workouts.some((w) => w.id === w1), "the owner still sees it");
});

await test("moderators: only they see the queue; one decision closes every report on it; bans stick", async () => {
  assert.equal((await call("mod_reports", {}, "tok-a")).status, 403);
  const q = await call("mod_reports", {}, "tok-m");
  const onW1 = q.reports.filter((r) => r.kind === "workout");
  assert.equal(onW1.length, 3); assert.equal(onW1[0].count, 3); assert.equal(onW1[0].subject.member.name, "Alex R.");
  assert.equal((await call("mod_resolve", { id: onW1[0].id, outcome: "dismissed", note: "Real numbers" }, "tok-m")).status, 200);
  assert.equal(db.tables.lift_reports.filter((r) => r.subject_id === w1 && r.status === "dismissed").length, 3);
  const m = q.reports.find((r) => r.kind === "message");
  await call("mod_resolve", { id: m.id, outcome: "actioned", ban: true }, "tok-m");
  assert.ok(db.tables.lifters.find((l) => l.id === A).banned_at, "the sender is banned");
  assert.equal((await call("log_workout", { workout: lift(50) }, "tok-a")).status, 403);
  assert.equal((await call("send", { id: B, body: "hi" }, "tok-a")).status, 403);
  assert.ok(!(await call("feed", {}, "tok-c")).workouts.some((w) => w.author.id === A), "banned members drop out of feeds");
  assert.ok((await call("feed", {}, "tok-c")).workouts.length > 0, "everyone else is still there");
  db.tables.lifters.find((l) => l.id === A).banned_at = null;
});

await test("settings and account deletion", async () => {
  assert.equal((await call("settings_save", { email_ok: false }, "tok-b")).me.email_ok, false);
  net.emails.length = 0;
  await call("comment", { id: bRun, body: "Quick pace" }, "tok-a");   // would email her, but she switched emails off
  assert.equal(net.emails.length, 0);
  const tomorrow = addDays(today, 1);
  db.tables.lift_sessions = [{ id: "11111111-1111-4111-8111-111111111111", host_id: B, status: "open", focus: "Legs", gym: "Iron Works", date: tomorrow, start_min: 1080, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString() }];
  db.tables.lift_partners = [{ session_id: "11111111-1111-4111-8111-111111111111", lifter_id: C }];
  assert.equal((await call("delete_account", {}, "tok-b")).status, 200);
  assert.equal(net.emails.length, 1); assert.equal(net.emails[0].to, "cal@example.com"); assert.match(net.emails[0].subject, /Session off/);
  assert.ok(!db.tables.lifters.some((l) => l.id === B)); assert.ok(!db.tables.workouts.some((w) => w.lifter_id === B));
  assert.ok(!db.tables.lift_messages.some((m) => m.recipient_id === B)); assert.equal(db.tables.lift_sessions.length, 0);
  assert.equal((await call("progress", {}, "tok-b")).status, 401, "the sign-in is gone too");
});

console.log(`train: ${passed} tests passed`);
