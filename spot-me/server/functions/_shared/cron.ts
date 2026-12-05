// Spot Me: the gate on scheduled jobs (from Lumevina's cronGate). The hourly pg_cron job sends the
// CRON_KEY secret in the x-cron-key header. A short or missing key keeps the job shut, wrong keys are
// written down, and an address with ten misses in a quarter hour is turned away before its guess is read.

// deno-lint-ignore-file no-explicit-any
import { noteMiss, tooManyMisses } from "./guard.ts";

/** Same-length, constant-time comparison. */
export const sameText = (want: string, got: string) => {
  if (want.length !== got.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
};

/** null when the caller may run the job, otherwise the status and reason to send back. */
export async function cronGate(db: any, req: Request): Promise<null | { status: number; reason: string }> {
  if (await tooManyMisses(db, req, "cron", 10, 15)) return { status: 429, reason: "too_many_tries" };
  const want = Deno.env.get("CRON_KEY") ?? "";
  const got = req.headers.get("x-cron-key") ?? "";
  if (want.length < 24 || !sameText(want, got)) { await noteMiss(db, req, "cron"); return { status: 401, reason: "cron_key" }; }
  return null;
}
