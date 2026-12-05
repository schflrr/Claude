// Spot Me: Supabase Edge Function `spotme-reminders`. Run every hour by pg_cron (schema.sql, bottom).
//
// A reminder email to the host and every partner of each session starting within REMIND_HOURS (default 3),
// once per person per session (the sent_messages ledger, as in Lumevina's client-reminders). Sessions nobody
// joined are skipped: there's no one to meet. Members who turned email off (lifters.email_ok) are skipped.
//
// POST {} + x-cron-key: <CRON_KEY>  → { reminded }
// Deploy:  supabase functions deploy spotme-reminders --no-verify-jwt
// Secrets: CRON_KEY (24+ characters), REMIND_HOURS (optional), RESEND_API_KEY, FROM_EMAIL, SITE_URL

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { cronGate } from "../_shared/cron.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";
import { shortName, whenLabel } from "../_shared/levels.js";

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const g = await cronGate(db, req);
  if (g) return new Response(JSON.stringify({ reason: g.reason }), { status: g.status });

  const hours = Math.min(48, Math.max(1, Number(Deno.env.get("REMIND_HOURS") ?? 3) || 3));
  const now = new Date();
  const { data: soon } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null)
    .gt("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + hours * 36e5).toISOString());
  let reminded = 0;

  for (const s of soon ?? []) {
    const { data: links } = await db.from("lift_partners").select("lifter_id").eq("session_id", s.id);
    const ids = (links ?? []).map((l: any) => l.lifter_id);
    if (!ids.length) continue;
    const { data: people } = await db.from("lifters").select("id, email, display_name, email_ok").in("id", [s.host_id, ...ids]);
    const byId = new Map((people ?? []).map((p: any) => [p.id, p]));
    const host = byId.get(s.host_id);
    const when = whenLabel(String(s.date).slice(0, 10), s.start_min, now, s.tz);
    for (const id of [s.host_id, ...ids]) {
      const p = byId.get(id);
      if (!p || p.email_ok === false) continue;
      const { error: dup } = await db.from("sent_messages").insert({ kind: "lift_reminder", ref: `${s.id}:${id}`, email: p.email });
      if (dup) continue;
      const others = [s.host_id, ...ids].filter((x) => x !== id).map((x) => shortName(byId.get(x)?.display_name)).join(", ");
      const hosting = id === s.host_id;
      const ok = await sendEmail(p.email, `Lifting ${when}: ${s.focus} at ${s.gym}`, page(`${when}: ${s.focus}`,
        para(`${s.gym}. ${hosting ? "You're hosting" : `Hosted by ${shortName(host?.display_name)}`}. Lifting with: ${others}.`) +
        (s.note ? para(`Note: ${s.note}`) : "") +
        para("Can't make it? Leave the session from the board so the others know."),
        site() ? { href: `${site()}/#mine`, label: "Open my sessions" } : undefined));
      if (ok) reminded++;
    }
  }
  return new Response(JSON.stringify({ reminded }), { headers: { "Content-Type": "application/json" } });
});
