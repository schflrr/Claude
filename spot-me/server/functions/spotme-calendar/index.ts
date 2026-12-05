// Spot Me: Supabase Edge Function `spotme-calendar`. One member's private calendar feed (.ics).
//
// GET ?t=<token>. The token comes from the `spotme` function's calendar_link action; only its sha256 is stored
// (lifters.feed_token_hash), the Bite Club way, so a database leak doesn't leak feed links. Every session the member
// hosts or joined, from two weeks back to two months ahead; cancelled ones stay in as STATUS:CANCELLED so calendar
// apps remove them. Ten wrong tokens from one address in a quarter hour and it's turned away (Lumevina's guard).
//
// Deploy:  supabase functions deploy spotme-calendar --no-verify-jwt

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { noteMiss, tooManyMisses } from "../_shared/guard.ts";
import { buildFeed, hashFeedToken, type FeedSession } from "../_shared/calendar.ts";
import { site } from "../_shared/mail.ts";
import { shortName } from "../_shared/levels.js";

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (await tooManyMisses(db, req, "calendar", 10, 15)) return new Response("slow down", { status: 429 });
  const t = new URL(req.url).searchParams.get("t") ?? "";
  const { data: me } = t.length >= 40 ? await db.from("lifters").select("id, display_name").eq("feed_token_hash", hashFeedToken(t)).maybeSingle() : { data: null };
  if (!me) { await noteMiss(db, req, "calendar"); return new Response("not found", { status: 404 }); }

  const from = new Date(Date.now() - 14 * 864e5).toISOString(), to = new Date(Date.now() + 62 * 864e5).toISOString();
  const { data: joined } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id);
  const joinedIds = (joined ?? []).map((j: any) => j.session_id);
  const { data: hosted } = await db.from("lift_sessions").select("*").eq("host_id", me.id).gte("starts_at", from).lte("starts_at", to);
  const { data: others } = joinedIds.length
    ? await db.from("lift_sessions").select("*").in("id", joinedIds).gte("starts_at", from).lte("starts_at", to)
    : { data: [] as any[] };
  const rows = [...(hosted ?? []), ...(others ?? [])].filter((s: any) => !s.hidden_at || s.host_id === me.id);
  const ids = rows.map((r: any) => r.id);
  const { data: links } = ids.length ? await db.from("lift_partners").select("session_id, lifter_id").in("session_id", ids) : { data: [] as any[] };
  const people = [...new Set([...rows.map((r: any) => r.host_id), ...(links ?? []).map((l: any) => l.lifter_id)])];
  const { data: names } = people.length ? await db.from("lifters").select("id, display_name").in("id", people) : { data: [] as any[] };
  const nameOf = new Map((names ?? []).map((n: any) => [n.id, shortName(n.display_name)]));

  const sessions: FeedSession[] = rows.map((s: any) => ({
    id: s.id, starts_at: s.starts_at, gym: s.gym, focus: s.focus, level: s.level, note: s.note,
    status: s.status === "cancelled" || s.hidden_at ? "cancelled" : "open", hosting: s.host_id === me.id,
    hostName: nameOf.get(s.host_id) ?? "Member", updated_at: s.updated_at,
    partnerNames: (links ?? []).filter((l: any) => l.session_id === s.id && l.lifter_id !== me.id).map((l: any) => nameOf.get(l.lifter_id) ?? "Member"),
  }));
  return new Response(buildFeed(sessions, { site: site() }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" },
  });
});
