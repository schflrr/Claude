/* Spot Me: turning a member's own numbers into a level, using strength and running standards that are
   split by sex and scaled by bodyweight.

   Loaded by the browser and (as an identical copy) by the server. `npm test` fails if the copies drift.

   WHERE THE NUMBERS COME FROM, AND HOW SURE THEY ARE
   The lift thresholds are bodyweight multiples in the shape of the widely used crowd-sourced strength
   standards (public lift logs from lifters around the world, split by sex). The mile and cardio thresholds
   are general running and endurance norms. They are approximate starting points, not a ranking, and the app
   says so where it shows them. Every number lives in STANDARDS below: change one there and every screen
   and the server follow.

   Each row gives the minimum for Intermediate, Advanced and Elite. Anything below Intermediate is Beginner.
   Lifts: one-rep max ÷ bodyweight (curl: one dumbbell, one arm). Mile: seconds, lower is better.
   Cardio: minutes of continuous moderate cardio (running, rowing, cycling), higher is better. */

export const SEXES = [
  { id: "male", name: "Men" },
  { id: "female", name: "Women" },
];

export const STANDARDS = {
  bench:    { label: "Bench press",   kind: "lift",  male: [1.25, 1.75, 2.0],  female: [0.75, 1.0, 1.5] },
  squat:    { label: "Squat",         kind: "lift",  male: [1.5, 2.25, 2.75],  female: [1.25, 1.5, 2.0] },
  deadlift: { label: "Deadlift",      kind: "lift",  male: [2.0, 2.5, 3.0],    female: [1.25, 1.75, 2.5] },
  curl:     { label: "Dumbbell curl", kind: "lift",  male: [0.3, 0.45, 0.6],   female: [0.2, 0.3, 0.4] },
  mile:     { label: "Mile time",     kind: "time",  male: [540, 420, 345],    female: [630, 495, 405] },
  cardio:   { label: "Cardio",        kind: "mins",  male: [30, 60, 120],      female: [30, 60, 120] },
};

export const TIERS = ["beginner", "intermediate", "advanced", "elite"];

/* General body-fat ranges (the familiar fitness-chart bands), shown as a label, never scored. */
const BODY_FAT = {
  male:   [[6, "Very lean"], [14, "Athletic"], [18, "Fit"], [25, "Average"], [Infinity, "Above average"]],
  female: [[14, "Very lean"], [21, "Athletic"], [25, "Fit"], [32, "Average"], [Infinity, "Above average"]],
};

/* ── units: everything is stored metric (kg, cm, seconds, minutes) ── */
export const LB = 0.45359237;
export const toKg = (v, unit) => (unit === "lb" ? Number(v) * LB : Number(v));
export const fromKg = (kg, unit) => (unit === "lb" ? kg / LB : kg);
export const round1 = (n) => Math.round(n * 10) / 10;

/** "7:45" or "7.5" → seconds. null when it can't be read or isn't between 3 and 40 minutes. */
export function parseMile(v) {
  const t = String(v ?? "").trim();
  if (!t) return null;
  let s;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (m) s = Number(m[1]) * 60 + Number(m[2]);
  else if (/^\d{1,2}(\.\d+)?$/.test(t)) s = Math.round(Number(t) * 60);
  else return null;
  return s >= 180 && s <= 2400 ? s : null;
}
export const fmtMile = (s) => (s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/* What a member can enter, and the sane range for each (metric). */
const RANGE = {
  height_cm: [120, 230], weight_kg: [30, 300], body_fat: [3, 60],
  bench: [5, 500], squat: [5, 600], deadlift: [5, 600], curl: [1, 120], mile: [180, 2400], cardio: [1, 600],
};

/**
 * Cleans a stats object (already metric). Unknown keys are dropped, empty values removed.
 * Returns { ok, value } or { ok: false, reason }.
 */
export function checkStats(input) {
  const s = input || {}, out = {};
  if (s.sex != null && s.sex !== "") {
    if (!SEXES.some((x) => x.id === s.sex)) return { ok: false, reason: "Pick Men or Women." };
    out.sex = s.sex;
  }
  if (s.unit === "kg" || s.unit === "lb") out.unit = s.unit;
  for (const [k, [lo, hi]] of Object.entries(RANGE)) {
    if (s[k] == null || s[k] === "") continue;
    const n = Number(s[k]);
    if (!Number.isFinite(n) || n < lo || n > hi) return { ok: false, reason: `Check your ${labelOf(k)}.`, field: k };
    out[k] = k === "mile" || k === "cardio" ? Math.round(n) : round1(n);
  }
  return { ok: true, value: out };
}
const labelOf = (k) => (STANDARDS[k] ? STANDARDS[k].label.toLowerCase() : { height_cm: "height", weight_kg: "weight", body_fat: "body fat" }[k] || k);

/** 0–3 for one stat (Beginner…Elite), or null when it can't be scored (missing number, sex or bodyweight). */
export function tierFor(key, stats) {
  const std = STANDARDS[key], sex = stats && stats.sex;
  if (!std || !sex || !std[sex] || stats[key] == null) return null;
  const v = Number(stats[key]);
  if (std.kind === "lift") {
    if (!stats.weight_kg) return null;
    const ratio = v / stats.weight_kg;
    return std[sex].filter((min) => ratio >= min).length;
  }
  if (std.kind === "time") return std[sex].filter((max) => v <= max).length;
  return std[sex].filter((min) => v >= min).length;
}

/**
 * The full read-out: each scored stat with its tier and how far to the next, plus an overall level
 * (the average tier of everything scored, rounded). overall is null until at least one stat can be scored.
 */
export function assess(stats) {
  const rows = Object.keys(STANDARDS).map((key) => {
    const tier = tierFor(key, stats);
    if (tier == null) return null;
    const std = STANDARDS[key], sex = stats.sex, next = tier < 3 ? std[sex][tier] : null;
    let nextText = "";
    if (next != null) {
      if (std.kind === "lift") nextText = `${round1(fromKg(next * stats.weight_kg, stats.unit || "kg"))} ${stats.unit || "kg"} for ${TIERS[tier + 1]}`;
      else if (std.kind === "time") nextText = `${fmtMile(next)} for ${TIERS[tier + 1]}`;
      else nextText = `${next} min for ${TIERS[tier + 1]}`;
    }
    const ratio = std.kind === "lift" ? round1((stats[key] / stats.weight_kg) * 100) / 100 : null;
    return { key, label: std.label, tier, level: TIERS[tier], ratio, next: nextText };
  }).filter(Boolean);
  const overall = rows.length ? TIERS[Math.round(rows.reduce((a, r) => a + r.tier, 0) / rows.length)] : null;
  return { rows, overall };
}

export function bodyFatLabel(bf, sex) {
  if (bf == null || !BODY_FAT[sex]) return "";
  return BODY_FAT[sex].find(([max]) => bf < max)[1];
}
