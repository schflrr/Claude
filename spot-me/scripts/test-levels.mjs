// Spot Me: the shared rules (js/levels.js), and that the server's copy is the same file.
//   npm test   (or: node scripts/test-levels.mjs)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assess, tierFor, checkStats, parseMile, fmtMile, bodyFatLabel, toKg } from "../js/standards.js";
import { estimateLevel, isNear, checkSession, contactIn, whenLabel, instantIn, shortName, matches, openCounts, upcoming, checkName } from "../js/levels.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ok  " + name); };

test("browser and server use the same rules file", () => {
  const a = readFileSync(new URL("../js/levels.js", import.meta.url), "utf8");
  const b = readFileSync(new URL("../server/functions/_shared/levels.js", import.meta.url), "utf8");
  assert.equal(a, b, "copy js/levels.js to server/functions/_shared/levels.js");
  const c = readFileSync(new URL("../js/standards.js", import.meta.url), "utf8");
  const d = readFileSync(new URL("../server/functions/_shared/standards.js", import.meta.url), "utf8");
  assert.equal(c, d, "copy js/standards.js to server/functions/_shared/standards.js");
});

test("standards: split by sex and scaled by bodyweight", () => {
  // the same 100 kg bench at 80 kg bodyweight: 1.25x
  assert.equal(tierFor("bench", { sex: "male", weight_kg: 80, bench: 100 }), 1, "men: intermediate");
  assert.equal(tierFor("bench", { sex: "female", weight_kg: 80, bench: 100 }), 2, "women: advanced");
  assert.equal(tierFor("bench", { sex: "male", weight_kg: 80, bench: 99 }), 0);
  assert.equal(tierFor("deadlift", { sex: "male", weight_kg: 80, deadlift: 240 }), 3);
  assert.equal(tierFor("bench", { weight_kg: 80, bench: 100 }), null, "no sex, no score");
  assert.equal(tierFor("bench", { sex: "male", bench: 100 }), null, "lifts need bodyweight");
  assert.equal(tierFor("mile", { sex: "male", mile: 420 }), 2); assert.equal(tierFor("mile", { sex: "female", mile: 420 }), 2);
  assert.equal(tierFor("mile", { sex: "female", mile: 400 }), 3); assert.equal(tierFor("mile", { sex: "male", mile: 700 }), 0);
  assert.equal(tierFor("cardio", { sex: "female", cardio: 60 }), 2);
  const a = assess({ sex: "male", unit: "kg", weight_kg: 80, bench: 100, squat: 180, deadlift: 200, mile: 480 });
  assert.equal(a.rows.length, 4); assert.equal(a.overall, "advanced");  // tiers 1,2,2,1 -> 1.5 -> rounds up
  assert.equal(a.rows[0].next, "140 kg for advanced");
  assert.equal(assess({}).overall, null);
  assert.equal(assess({ sex: "male", unit: "lb", weight_kg: toKg(200, "lb"), bench: toKg(225, "lb") }).rows[0].next, "250 lb for intermediate");
});

test("stats: units, ranges, mile parsing, body fat label", () => {
  assert.equal(parseMile("7:45"), 465); assert.equal(parseMile("7.5"), 450); assert.equal(parseMile("abc"), null); assert.equal(parseMile("1:00"), null);
  assert.equal(fmtMile(465), "7:45");
  assert.deepEqual(checkStats({ sex: "female", weight_kg: "61.23", bench: "", other: 3 }).value, { sex: "female", weight_kg: 61.2 });
  assert.equal(checkStats({ sex: "x" }).ok, false); assert.equal(checkStats({ height_cm: 400 }).field, "height_cm");
  assert.equal(bodyFatLabel(15, "male"), "Fit"); assert.equal(bodyFatLabel(15, "female"), "Athletic"); assert.equal(bodyFatLabel(null, "male"), "");
});

test("estimator: total / bodyweight, boundaries at 3, 4.5 and 6", () => {
  assert.equal(estimateLevel(100, 100, 80, 119).level, "beginner");      // 2.99
  assert.equal(estimateLevel(100, 100, 80, 120).level, "intermediate");  // 3.00
  assert.equal(estimateLevel(100, 150, 100, 199).level, "intermediate"); // 4.49
  assert.equal(estimateLevel(100, 150, 100, 200).level, "advanced");     // 4.50
  assert.equal(estimateLevel(80, 180, 120, 179).level, "advanced");      // 5.99
  assert.equal(estimateLevel(80, 180, 120, 180).level, "elite");         // 6.00
  assert.equal(estimateLevel(180, 315, 225, 405).ratio, 5.25, "pounds work too");
  assert.equal(estimateLevel(0, 1, 1, 1), null); assert.equal(estimateLevel("", 1, 1, 1), null); assert.equal(estimateLevel(80, -1, 1, 1), null);
});

test("near my level is the same level or one step either side", () => {
  assert.ok(isNear("beginner", "intermediate")); assert.ok(isNear("advanced", "advanced"));
  assert.ok(!isNear("beginner", "advanced")); assert.ok(!isNear("elite", "intermediate")); assert.ok(!isNear("elite", null));
});

test("session checks", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const ok = { level: "elite", gym: "  Forge  Barbell ", date: "2026-12-06", start_min: 1080, focus: "Olympic lifts", partners_wanted: 3, note: "", tz: "America/Los_Angeles" };
  const r = checkSession(ok, now);
  assert.ok(r.ok); assert.equal(r.value.gym, "Forge Barbell"); assert.equal(r.value.starts_at, "2026-12-07T02:00:00.000Z");
  for (const [patch, field] of [[{ level: "pro" }, "level"], [{ gym: "x" }, "gym"], [{ gym: "y".repeat(61) }, "gym"], [{ date: "12/06" }, "date"],
    [{ start_min: 1083 }, "time"], [{ focus: "Cardio" }, "focus"], [{ partners_wanted: 0 }, "partners"], [{ partners_wanted: 5 }, "partners"],
    [{ note: "n".repeat(161) }, "note"], [{ date: "2026-12-04" }, "time"], [{ date: "2027-03-01" }, "date"]]) {
    assert.equal(checkSession({ ...ok, ...patch }, now).field, field, JSON.stringify(patch));
  }
  assert.equal(checkSession({ ...ok, tz: "Not/AZone" }, now).value.tz, "UTC");
});

test("contact details stay off the board", () => {
  assert.equal(contactIn("Iron Works, 1234 Main St"), "");
  assert.equal(contactIn("Heavy triple at 315, 3x5 after"), "");
  for (const t of ["call 818-555-0134", "me@mail.com", "see www.gym.com", "gymbros.io", "dm @lift_bro", "https://x.co/a"]) assert.ok(contactIn(t), t);
});

test("timing labels", () => {
  const now = new Date("2026-12-05T20:00:00Z");
  assert.equal(whenLabel("2026-12-05", 1080, now, "UTC"), "Today 6:00 PM");
  assert.equal(whenLabel("2026-12-06", 450, now, "UTC"), "Tomorrow 7:30 AM");
  assert.equal(whenLabel("2026-12-12", 720, now, "UTC"), "Sat, Dec 12 · 12:00 PM");
  // daylight saving: 2:30 AM on the March change in Los Angeles doesn't exist, the hour after does
  assert.equal(instantIn("2027-03-14", 180, "America/Los_Angeles").toISOString(), "2027-03-14T10:00:00.000Z");
  assert.equal(instantIn("2026-07-01", 0, "America/New_York").toISOString(), "2026-07-01T04:00:00.000Z");
});

test("names, filters, counts", () => {
  assert.equal(shortName("maya lopez"), "maya L."); assert.equal(shortName("Cher"), "Cher"); assert.equal(shortName(""), "Member");
  assert.ok(!checkName("  ").ok); assert.equal(checkName(" Sam  O. ").value, "Sam O.");
  const s = { level: "advanced", gym: "Forge", focus: "Pull", host: { name: "Dev P." }, partners: [1], partners_wanted: 1, starts_at: "2099-01-01T00:00:00Z" };
  assert.ok(matches(s, "all", "", null)); assert.ok(matches(s, "near", "", "elite")); assert.ok(!matches(s, "near", "", "beginner"));
  assert.ok(matches(s, "advanced", "dev", null)); assert.ok(matches(s, "all", "pull", null)); assert.ok(!matches(s, "beginner", "", null));
  assert.equal(openCounts([s, { ...s, partners: [] }]).advanced, 1, "full sessions aren't open");
  assert.equal(upcoming([{ starts_at: "2000-01-01T00:00:00Z" }, s]).length, 1, "past sessions hidden");
});

console.log(`levels: ${passed} tests passed`);
