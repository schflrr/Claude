// Spot Me: a small brake on the public calls (carried over from the Lumevina backend).
//
// Anyone can call post, join, leave and report. This counts recent calls per caller (their IP, and the
// member's email when signed in) in request_log (schema.sql) and says when it's too many, so a script
// can't flood the board, spam joins or bury a moderator in reports. Real members never get near the limits.
//
//   if (await tooMany(db, req, "post", 6, 60, email)) return json({ message: "..." }, 429);
//
// Old rows are cleared on the way through, so the table stays small.

// deno-lint-ignore-file no-explicit-any

/** The caller's address, as the platform saw it. */
export const ipOf = (req: Request) =>
  (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

/**
 * Wrong guesses at a secret (the studio key, the calendar link). `tooManyMisses` only looks; `noteMiss` writes one
 * down. Checked BEFORE the secret is looked at, so a caller who has missed `max` times in `minutes` is turned away
 * without a guess being weighed, even a right one: guessing can't be sped up by rotating through a wordlist.
 * Evelyn's own address is never near it. Fails open like tooMany (a backstop, not the lock: the key is the lock).
 */
export async function tooManyMisses(db: any, req: Request, what: string, max: number, minutes: number): Promise<boolean> {
  try {
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const { count } = await db.from("request_log").select("key", { count: "exact", head: true }).eq("key", `${what}:miss:${ipOf(req)}`).gte("at", since);
    return (count ?? 0) >= max;
  } catch (e) {
    console.error("request_log", String(e));
    return false;
  }
}
export async function noteMiss(db: any, req: Request, what: string): Promise<void> {
  try { await db.from("request_log").insert({ key: `${what}:miss:${ipOf(req)}` }); } catch (e) { console.error("request_log", String(e)); }
}

/**
 * Note this call and say whether the caller has made more than `max` of this
 * kind in the last `minutes`. Fails open: if the table is missing or the
 * database is slow, the call goes through (the brake is a backstop, not the lock).
 */
export async function tooMany(db: any, req: Request, what: string, max: number, minutes: number, email?: string | null): Promise<boolean> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const keys = [`${what}:ip:${ipOf(req)}`, ...(email ? [`${what}:email:${email.toLowerCase()}`] : [])];
  try {
    await db.from("request_log").insert(keys.map((key) => ({ key })));
    for (const key of keys) {
      const { count } = await db.from("request_log").select("key", { count: "exact", head: true }).eq("key", key).gte("at", since);
      if ((count ?? 0) > max) return true;
    }
    if (Math.random() < 0.05) await db.from("request_log").delete().lt("at", new Date(Date.now() - 864e5).toISOString());
  } catch (e) {
    console.error("request_log", String(e));
  }
  return false;
}
