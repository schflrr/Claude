// Spot Me: Supabase Edge Function `spotme-train`. The training side: the workout log, the feed, spots and
// comments, leaderboards, messages between connections, the moderator queue, settings and account deletion.
//
// Same skeleton as `spotme`: a service-role client, the member read from their own sign-in token, a rate limit
// per action. The rules for a workout live in _shared/workouts.js, the same file the page uses.
//
// Who sees a workout: its owner always; everyone else only if it isn't hidden and it's shared with Everyone,
// or with Connections and they're connected. Nobody sees another member's email.
//
// POST { action: "log_workout", workout }        → { workout, prs, stats, me }   member: new bests raise their stats
// POST { action: "delete_workout", id }          → { ok }                        owner
// POST { action: "feed", scope }                 → { workouts }                  anyone; scope all | connections | mine
// POST { action: "comments", id }                → { comments }                  anyone who can see the workout
// POST { action: "spot", id, on }                → { spots, spotted }            member
// POST { action: "comment", id, body }           → { ok }                        member: the owner is emailed (once a day per workout)
// POST { action: "delete_comment", id }          → { ok }                        the comment's author or the workout's owner
// POST { action: "progress" }                    → { workouts }                  member: their own log
// POST { action: "member_workouts", id }         → { workouts }                  anyone: what they're allowed to see
// POST { action: "leaderboard", metric, sex, scope, tz } → { rows, week_start }
// POST { action: "inbox" }                       → { threads, unread }           member
// POST { action: "thread", id }                  → { member, connected, messages }  member: marks them read
// POST { action: "send", id, body }              → { message }                   connections only: a nudge email, once a day per pair
// POST { action: "report", kind, id, reason, text? } → { ok }                    workout | comment | message
// POST { action: "settings_save", email_ok }     → { me }
// POST { action: "delete_account" }              → { ok }                        hosted sessions are called off, partners told
// POST { action: "mod_reports" }                 → { reports }                   moderators
// POST { action: "mod_resolve", id, outcome, hide?, ban?, note? } → { ok }       moderators
//
// Deploy:  supabase functions deploy spotme-train --no-verify-jwt   (same secrets as spotme)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkName, shortName, whenLabel, LIMITS } from "../_shared/levels.js";
import { checkStats } from "../_shared/standards.js";
import { checkWorkout, checkComment, summarize, findPRs, statsFrom, boardScore, weekStart, todayIn, WLIMITS } from "../_shared/workouts.js";
import { tooMany } from "../_shared/guard.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
const HIDE_AFTER_REPORTS = 3;

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  const say = (message: string, status = 400) => json({ message }, status);
  if (req.method !== "POST") return say("POST only", 405);

  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ── who is asking (null for a visitor) ──
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  let me: any = null;
  if (jwt && jwt !== Deno.env.get("SUPABASE_ANON_KEY")) {
    const { data } = await db.auth.getUser(jwt);
    const u = data?.user;
    if (u?.email) {
      const { data: row } = await db.from("lifters").select("*").eq("id", u.id).maybeSingle();
      me = row;
      if (!me) {
        const fallback = checkName(u.user_metadata?.name || String(u.email).split("@")[0]);
        me = { id: u.id, email: String(u.email).toLowerCase(), display_name: fallback.ok ? fallback.value : "Member", level: null, email_ok: true, banned_at: null, role: "member", stats: {} };
        await db.from("lifters").insert(me);
      }
    }
  }
  const needMe = () => (me ? null : say("Sign in first.", 401));
  const needGood = () => needMe() ?? (me.banned_at ? say("Your account can't post right now. Contact the moderators if you think that's a mistake.", 403) : null);
  const needMod = () => needMe() ?? (me.role === "moderator" ? null : say("Moderators only.", 403));
  const slow = async (what: string, max: number, minutes: number) => (await tooMany(db, req, what, max, minutes, me?.email)) ? say("That's a lot in a short time. Try again in a few minutes.", 429) : null;
  const meView = () => ({ id: me.id, name: me.display_name, level: me.level ?? null, sex: me.sex ?? null, stats: me.stats ?? {}, contact: me.contact ?? "", role: me.role ?? "member", email_ok: me.email_ok !== false });
  const pub = (l: any) => ({ id: l.id, name: shortName(l.display_name), level: l.level ?? null });
  const people = async (ids: string[]) => {
    const uniq = [...new Set(ids)].filter(Boolean);
    if (!uniq.length) return new Map();
    const { data } = await db.from("lifters").select("id, display_name, level, sex, stats, banned_at").in("id", uniq);
    return new Map((data ?? []).map((l: any) => [l.id, l]));
  };

  // ── connections ──
  async function connectedIds(): Promise<Set<string>> {
    if (!me) return new Set();
    const { data: a } = await db.from("lift_connections").select("addressee_id").eq("requester_id", me.id).eq("status", "accepted");
    const { data: b } = await db.from("lift_connections").select("requester_id").eq("addressee_id", me.id).eq("status", "accepted");
    return new Set([...(a ?? []).map((r: any) => r.addressee_id), ...(b ?? []).map((r: any) => r.requester_id)]);
  }
  const canSee = (w: any, friends: Set<string>) => !!w && (me?.id === w.lifter_id || (!w.hidden_at && (w.visibility === "everyone" || (w.visibility === "connections" && friends.has(w.lifter_id)))));
  async function oneWorkout(id: string) {
    if (!UUID.test(String(id))) return null;
    const { data } = await db.from("workouts").select("*").eq("id", id).maybeSingle();
    return data;
  }

  // ── a workout the way the page shows it ──
  async function views(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((w) => w.id);
    const { data: spots } = await db.from("workout_spots").select("workout_id, lifter_id").in("workout_id", ids);
    const { data: comments } = await db.from("workout_comments").select("workout_id").in("workout_id", ids).is("hidden_at", null);
    const who = await people([...rows.map((w) => w.lifter_id), ...rows.flatMap((w) => w.with_ids ?? [])]);
    return rows.map((w) => {
      const sp = (spots ?? []).filter((s: any) => s.workout_id === w.id);
      const author = who.get(w.lifter_id);
      return {
        id: w.id, author: author ? pub(author) : { id: w.lifter_id, name: "Member", level: null }, mine: !!me && w.lifter_id === me.id,
        title: w.title, done_on: String(w.done_on).slice(0, 10), created_at: w.created_at, gym: w.gym ?? "", notes: w.notes ?? "", feel: w.feel ?? null,
        visibility: w.visibility, kind: w.kind, lifts: w.lifts ?? [], cardio: w.cardio ?? [], duration_min: w.duration_min ?? null, prs: w.prs ?? [],
        with: (w.with_ids ?? []).map((id: string) => who.get(id)).filter(Boolean).map(pub),
        spots: sp.length, spotted: !!me && sp.some((s: any) => s.lifter_id === me.id),
        comments: (comments ?? []).filter((c: any) => c.workout_id === w.id).length,
      };
    });
  }
  const newest = (a: any, b: any) => String(b.done_on).localeCompare(String(a.done_on)) || String(b.created_at).localeCompare(String(a.created_at));

  switch (body.action) {
    case "log_workout": {
      const no = needGood() ?? await slow("workout", 40, 24 * 60); if (no) return no;
      const tz = typeof body.workout?.tz === "string" && body.workout.tz.length < 60 ? body.workout.tz : "UTC";
      const c = checkWorkout(body.workout, { tz });
      if (!c.ok) return say(c.reason);
      const v: any = c.value;
      if (v.with.length) {
        const friends = await connectedIds();
        if (v.with.some((id: string) => !UUID.test(id) || !friends.has(id))) return say("You can tag people you're connected with.");
      }
      const { data: history } = await db.from("workouts").select("lifts, cardio, done_on").eq("lifter_id", me.id);
      const prs = findPRs(v, history ?? []);
      const s = summarize(v);
      const { data: row, error } = await db.from("workouts").insert({
        lifter_id: me.id, title: v.title, kind: v.kind, done_on: v.done_on, tz: v.tz, duration_min: v.duration_min, gym: v.gym, notes: v.notes,
        feel: v.feel, visibility: v.visibility, lifts: v.lifts, cardio: v.cardio, with_ids: v.with, prs,
        volume_kg: s.volume, distance_km: s.km, minutes: s.minutes,
      }).select("*").single();
      if (error || !row) { console.error("log_workout", error); return say("Couldn't save the workout just now. Try again.", 500); }
      // new bests raise the profile stats (only ever up for lifts and cardio, down for the mile)
      const patch = statsFrom(v, me.stats ?? {});
      if (Object.keys(patch).length) {
        const merged = checkStats({ ...(me.stats ?? {}), ...patch });
        if (merged.ok) { const { sex: _s, ...rest } = merged.value as any; await db.from("lifters").update({ stats: rest }).eq("id", me.id); me.stats = rest; }
      }
      const [view] = await views([row]);
      return json({ workout: view, prs, stats: patch, me: meView() });
    }

    case "delete_workout": {
      const no = needMe(); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!w || w.lifter_id !== me.id) return say("Only you can delete your workout.", 403);
      await db.from("workouts").delete().eq("id", w.id);
      return json({ ok: true });
    }

    case "feed": {
      const scope = ["all", "connections", "mine"].includes(body.scope) ? body.scope : "all";
      if (scope !== "all" && !me) return json({ workouts: [] });
      const friends = await connectedIds();
      let rows: any[] = [];
      if (scope === "mine") {
        const { data } = await db.from("workouts").select("*").eq("lifter_id", me.id).order("done_on", { ascending: false }).limit(60);
        rows = data ?? [];
      } else {
        const authors = [...friends, ...(me ? [me.id] : [])];
        const { data: theirs } = authors.length ? await db.from("workouts").select("*").in("lifter_id", authors).order("created_at", { ascending: false }).limit(120) : { data: [] };
        rows = theirs ?? [];
        if (scope === "all") {
          const { data: pubs } = await db.from("workouts").select("*").eq("visibility", "everyone").is("hidden_at", null).order("created_at", { ascending: false }).limit(120);
          const seen = new Set(rows.map((r) => r.id));
          rows.push(...(pubs ?? []).filter((r: any) => !seen.has(r.id)));
        }
      }
      // banned members' workouts drop out of other people's feeds
      const who = await people(rows.map((r) => r.lifter_id));
      rows = rows.filter((w) => canSee(w, friends) && (w.lifter_id === me?.id || !who.get(w.lifter_id)?.banned_at));
      return json({ workouts: await views(rows.sort(newest).slice(0, 40)) });
    }

    case "comments": {
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      const { data } = await db.from("workout_comments").select("*").eq("workout_id", w.id).is("hidden_at", null).order("created_at");
      const who = await people((data ?? []).map((c: any) => c.lifter_id));
      return json({ comments: (data ?? []).map((c: any) => ({
        id: c.id, body: c.body, created_at: c.created_at, author: who.get(c.lifter_id) ? pub(who.get(c.lifter_id)) : { id: c.lifter_id, name: "Member", level: null },
        mine: !!me && c.lifter_id === me.id, can_delete: !!me && (c.lifter_id === me.id || w.lifter_id === me.id),
      })) });
    }

    case "spot": {
      const no = needMe() ?? await slow("spot", 300, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      if (w.lifter_id === me.id) return say("You can't spot your own workout.");
      if (body.on === true) await db.from("workout_spots").insert({ workout_id: w.id, lifter_id: me.id });   // a repeat is a duplicate key: ignored
      else await db.from("workout_spots").delete().eq("workout_id", w.id).eq("lifter_id", me.id);
      const { count } = await db.from("workout_spots").select("lifter_id", { count: "exact", head: true }).eq("workout_id", w.id);
      return json({ spots: count ?? 0, spotted: body.on === true });
    }

    case "comment": {
      const no = needGood() ?? await slow("comment", 60, 60); if (no) return no;
      const w = await oneWorkout(body.id);
      if (!canSee(w, await connectedIds())) return say("That workout is gone.", 404);
      const c = checkComment(body.body);
      if (!c.ok) return say(c.reason);
      await db.from("workout_comments").insert({ workout_id: w.id, lifter_id: me.id, body: c.value });
      if (w.lifter_id !== me.id) {
        const day = new Date().toISOString().slice(0, 10);
        const { error: dup } = await db.from("sent_messages").insert({ kind: "workout_comment", ref: `${w.id}:${day}`, email: null });
        if (!dup) {
          const { data: owner } = await db.from("lifters").select("email, email_ok").eq("id", w.lifter_id).maybeSingle();
          if (owner && owner.email_ok !== false) await sendEmail(owner.email, `${shortName(me.display_name)} commented on ${w.title}`, page("New comment",
            para(`${shortName(me.display_name)} commented on your workout “${w.title}”.`) + para("Open the feed to read it and reply."),
            site() ? { href: `${site()}/#you`, label: "See it" } : undefined));
        }
      }
      return json({ ok: true });
    }

    case "delete_comment": {
      const no = needMe(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That comment is gone.", 404);
      const { data: c } = await db.from("workout_comments").select("*").eq("id", body.id).maybeSingle();
      const w = c ? await oneWorkout(c.workout_id) : null;
      if (!c || (c.lifter_id !== me.id && w?.lifter_id !== me.id)) return say("You can delete your own comments, and comments on your workouts.", 403);
      await db.from("workout_comments").delete().eq("id", c.id);
      return json({ ok: true });
    }

    case "progress": {
      const no = needMe(); if (no) return no;
      const { data } = await db.from("workouts").select("*").eq("lifter_id", me.id).order("done_on", { ascending: false }).limit(500);
      return json({ workouts: await views((data ?? []).sort(newest)) });
    }

    case "member_workouts": {
      if (!UUID.test(String(body.id))) return json({ workouts: [] });
      const friends = await connectedIds();
      const { data } = await db.from("workouts").select("*").eq("lifter_id", body.id).order("done_on", { ascending: false }).limit(60);
      return json({ workouts: await views((data ?? []).filter((w: any) => canSee(w, friends)).sort(newest).slice(0, 30)) });
    }

    case "leaderboard": {
      const metric = ["volume_bw", "km", "minutes", "count"].includes(body.metric) ? body.metric : "volume_bw";
      const sex = body.sex === "male" || body.sex === "female" ? body.sex : "";
      const scope = body.scope === "connections" && me ? "connections" : "all";
      const tz = typeof body.tz === "string" && body.tz.length < 60 ? body.tz : "UTC";
      const start = weekStart(todayIn(tz));
      const friends = await connectedIds();
      const { data } = await db.from("workouts").select("lifter_id, visibility, lifts, cardio, duration_min, done_on").gte("done_on", start).is("hidden_at", null).limit(5000);
      const counts = (w: any) => w.visibility === "everyone" || (me && w.lifter_id === me.id) || (scope === "connections" && w.visibility === "connections" && friends.has(w.lifter_id));
      const byLifter = new Map<string, any[]>();
      for (const w of data ?? []) if (counts(w)) byLifter.set(w.lifter_id, [...(byLifter.get(w.lifter_id) ?? []), w]);
      if (me && !byLifter.has(me.id)) byLifter.set(me.id, []);
      const who = await people([...byLifter.keys()]);
      const rows = [...byLifter].map(([id, ws]) => ({ l: who.get(id), ws })).filter(({ l }) => l && !l.banned_at)
        .filter(({ l }) => !sex || l.sex === sex)
        .filter(({ l }) => scope !== "connections" || l.id === me.id || friends.has(l.id))
        .map(({ l, ws }) => ({ member: pub(l), me: !!me && l.id === me.id, value: boardScore(ws, metric, l.stats?.weight_kg), noWeight: metric === "volume_bw" && !l.stats?.weight_kg }))
        .filter((r) => r.value > 0 || r.me).sort((a, b) => b.value - a.value).slice(0, 100);
      return json({ rows, week_start: start });
    }

    case "inbox": {
      const no = needMe(); if (no) return no;
      const { data: out } = await db.from("lift_messages").select("*").eq("sender_id", me.id).order("created_at", { ascending: false }).limit(300);
      const { data: inn } = await db.from("lift_messages").select("*").eq("recipient_id", me.id).order("created_at", { ascending: false }).limit(300);
      const threads = new Map<string, any>();
      for (const m of [...(out ?? []), ...(inn ?? [])]) {
        const other = m.sender_id === me.id ? m.recipient_id : m.sender_id;
        const t = threads.get(other) ?? { other, unread: 0, last: null };
        if (!t.last || m.created_at >= t.last.at) t.last = { body: m.body, at: m.created_at, mine: m.sender_id === me.id };
        if (m.recipient_id === me.id && !m.read_at) t.unread++;
        threads.set(other, t);
      }
      const who = await people([...threads.keys()]);
      const list = [...threads.values()].filter((t) => who.get(t.other)).map((t) => ({ member: pub(who.get(t.other)), unread: t.unread, last: t.last }))
        .sort((a, b) => b.last.at.localeCompare(a.last.at));
      return json({ threads: list, unread: list.reduce((n, t) => n + t.unread, 0) });
    }

    case "thread": {
      const no = needMe(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That member isn't here.", 404);
      const { data: them } = await db.from("lifters").select("id, display_name, level").eq("id", body.id).maybeSingle();
      if (!them) return say("That member isn't here.", 404);
      const { data: a } = await db.from("lift_messages").select("*").eq("sender_id", me.id).eq("recipient_id", body.id);
      const { data: b } = await db.from("lift_messages").select("*").eq("sender_id", body.id).eq("recipient_id", me.id);
      const all = [...(a ?? []), ...(b ?? [])].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at))).slice(-200);
      if ((b ?? []).some((m: any) => !m.read_at)) await db.from("lift_messages").update({ read_at: new Date().toISOString() }).eq("sender_id", body.id).eq("recipient_id", me.id).is("read_at", null);
      return json({ member: pub(them), connected: (await connectedIds()).has(body.id), messages: all.map((m: any) => ({ id: m.id, body: m.body, at: m.created_at, mine: m.sender_id === me.id })) });
    }

    case "send": {
      const no = needGood() ?? await slow("message", 120, 60); if (no) return no;
      if (!UUID.test(String(body.id)) || !(await connectedIds()).has(body.id)) return say("You can message people you're connected with.", 403);
      const c = checkComment(body.body, WLIMITS.message);
      if (!c.ok) return say(c.reason);
      const { data: m, error } = await db.from("lift_messages").insert({ sender_id: me.id, recipient_id: body.id, body: c.value }).select("*").single();
      if (error || !m) { console.error("send", error); return say("Couldn't send just now. Try again.", 500); }
      // a nudge (never the message itself) at most once a day per pair
      const day = new Date().toISOString().slice(0, 10);
      const { error: dup } = await db.from("sent_messages").insert({ kind: "message_nudge", ref: `${me.id}:${body.id}:${day}`, email: null });
      if (!dup) {
        const { data: them } = await db.from("lifters").select("email, email_ok").eq("id", body.id).maybeSingle();
        if (them && them.email_ok !== false) await sendEmail(them.email, `New message from ${shortName(me.display_name)}`, page("You have a message",
          para(`${shortName(me.display_name)} sent you a message on Spot Me.`) + para("Messages stay on Spot Me. Open People to read and reply."),
          site() ? { href: `${site()}/#people`, label: "Read it" } : undefined));
      }
      return json({ message: { id: m.id, body: m.body, at: m.created_at, mine: true } });
    }

    case "report": {
      const no = needMe() ?? await slow("report", 10, 24 * 60); if (no) return no;
      const kind = ["workout", "comment", "message"].includes(body.kind) ? body.kind : "";
      if (!kind || !UUID.test(String(body.id))) return say("Pick what you're reporting.");
      const reason = String(body.reason ?? "");
      if (!REASONS.includes(reason)) return say("Pick a reason.");
      const details = String(body.text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, LIMITS.reason);
      const friends = await connectedIds();
      let excerpt = "";
      if (kind === "workout") { const w = await oneWorkout(body.id); if (!canSee(w, friends) || w.lifter_id === me.id) return say("That workout is gone.", 404); excerpt = `${w.title}: ${w.notes}`; }
      if (kind === "comment") {
        const { data: c } = await db.from("workout_comments").select("*").eq("id", body.id).maybeSingle();
        if (!c || !canSee(await oneWorkout(c.workout_id), friends)) return say("That comment is gone.", 404); excerpt = c.body;
      }
      if (kind === "message") {
        const { data: m } = await db.from("lift_messages").select("*").eq("id", body.id).maybeSingle();
        if (!m || m.recipient_id !== me.id) return say("You can report messages sent to you.", 403); excerpt = m.body;
      }
      const { error } = await db.from("lift_reports").insert({ reporter_id: me.id, subject_type: kind, subject_id: body.id, reason, details });
      if (error && error.code !== "23505") { console.error("report", error); return say("Couldn't send the report just now. Try again.", 500); }
      if (error) return json({ ok: true });
      const { count } = await db.from("lift_reports").select("id", { count: "exact", head: true }).eq("subject_type", kind).eq("subject_id", body.id).eq("status", "open");
      let hidden = false;
      if ((kind === "workout" || kind === "comment") && (count ?? 0) >= HIDE_AFTER_REPORTS) {
        await db.from(kind === "workout" ? "workouts" : "workout_comments").update({ hidden_at: new Date().toISOString() }).eq("id", body.id).is("hidden_at", null);
        hidden = true;
      }
      const mod = Deno.env.get("MODERATOR_EMAIL");
      if (mod) await sendEmail(mod, `Report: ${reason} (${kind})${hidden ? " hidden" : ""}`, page(`New report: ${reason}`,
        para(`A ${kind} was reported. Open reports on it: ${count ?? 1}.`) + para(`“${excerpt.slice(0, 300)}”`) + (details ? para(`What they said: ${details}`) : "") +
        (hidden ? para(`It reached ${HIDE_AFTER_REPORTS} reports and is hidden.`) : "") + para("Decide in the Moderate tab on Spot Me."),
        site() ? { href: `${site()}/#mod`, label: "Open the queue" } : undefined));
      return json({ ok: true });
    }

    case "settings_save": {
      const no = needMe(); if (no) return no;
      const email_ok = body.email_ok === true;
      await db.from("lifters").update({ email_ok }).eq("id", me.id);
      me.email_ok = email_ok;
      return json({ me: meView() });
    }

    case "delete_account": {
      const no = needMe() ?? await slow("delete", 5, 60); if (no) return no;
      // call off the sessions they're hosting, and tell the partners
      const { data: hosting } = await db.from("lift_sessions").select("*").eq("host_id", me.id).eq("status", "open").gt("starts_at", new Date().toISOString());
      for (const s of hosting ?? []) {
        const { data: ps } = await db.from("lift_partners").select("lifter_id").eq("session_id", s.id);
        const ids = (ps ?? []).map((p: any) => p.lifter_id);
        if (ids.length) {
          const { data: to } = await db.from("lifters").select("email, email_ok").in("id", ids);
          for (const p of (to ?? []).filter((x: any) => x.email_ok !== false)) {
            await sendEmail(p.email, `Session off: ${s.focus}`, page("This session is off",
              para(`The host closed their Spot Me account, so the session you joined is off:`) +
              para(`${s.focus} · ${whenLabel(String(s.date).slice(0, 10), s.start_min, new Date(), s.tz)} · ${s.gym}`) + para("There may be another one at your level on the board."),
              site() ? { href: `${site()}/#board`, label: "See the board" } : undefined));
          }
        }
      }
      // the auth user goes; every row of theirs follows by "on delete cascade"
      const { error } = await db.auth.admin.deleteUser(me.id);
      if (error) { console.error("delete_account", error); return say("Couldn't delete the account just now. Try again, or contact the moderators.", 500); }
      return json({ ok: true });
    }

    case "mod_reports": {
      const no = needMod(); if (no) return no;
      const { data } = await db.from("lift_reports").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(200);
      const reports = data ?? [];
      const who = await people(reports.map((r: any) => r.reporter_id));
      const out = [];
      for (const r of reports) {
        let subject: any = null;
        if (r.subject_type === "session") {
          const { data: s } = await db.from("lift_sessions").select("*").eq("id", r.subject_id).maybeSingle();
          if (s) { const h = (await people([s.host_id])).get(s.host_id); subject = { label: `Session: ${s.focus} at ${s.gym}`, body: s.note ?? "", member: h ? pub(h) : { id: s.host_id, name: "Member" }, hidden: !!s.hidden_at }; }
        } else if (r.subject_type === "workout") {
          const w = await oneWorkout(r.subject_id);
          if (w) { const a = (await people([w.lifter_id])).get(w.lifter_id); subject = { label: `Workout: ${w.title}`, body: w.notes ?? "", member: a ? pub(a) : { id: w.lifter_id, name: "Member" }, hidden: !!w.hidden_at }; }
        } else if (r.subject_type === "comment") {
          const { data: c } = await db.from("workout_comments").select("*").eq("id", r.subject_id).maybeSingle();
          if (c) { const a = (await people([c.lifter_id])).get(c.lifter_id); subject = { label: "Comment", body: c.body, member: a ? pub(a) : { id: c.lifter_id, name: "Member" }, hidden: !!c.hidden_at }; }
        } else if (r.subject_type === "message") {
          const { data: m } = await db.from("lift_messages").select("*").eq("id", r.subject_id).maybeSingle();
          if (m) { const a = (await people([m.sender_id])).get(m.sender_id); subject = { label: "Message", body: m.body, member: a ? pub(a) : { id: m.sender_id, name: "Member" }, hidden: false }; }
        } else {
          const a = (await people([r.subject_id])).get(r.subject_id);
          if (a) subject = { label: "Member", body: "", member: pub(a), hidden: false };
        }
        out.push({ id: r.id, kind: r.subject_type, reason: r.reason, text: r.details ?? "", at: r.created_at,
          count: reports.filter((x: any) => x.subject_type === r.subject_type && x.subject_id === r.subject_id).length,
          reporter: who.get(r.reporter_id) ? pub(who.get(r.reporter_id)) : { id: r.reporter_id, name: "Member" }, subject });
      }
      return json({ reports: out });
    }

    case "mod_resolve": {
      const no = needMod(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That report is gone.", 404);
      const { data: r } = await db.from("lift_reports").select("*").eq("id", body.id).maybeSingle();
      if (!r) return say("That report is gone.", 404);
      const now = new Date().toISOString();
      const table: Record<string, string> = { session: "lift_sessions", workout: "workouts", comment: "workout_comments" };
      if (body.hide === true && table[r.subject_type]) await db.from(table[r.subject_type]).update({ hidden_at: now }).eq("id", r.subject_id);
      if (body.ban === true) {
        let who = r.subject_type === "lifter" ? r.subject_id : null;
        if (r.subject_type === "session") who = (await db.from("lift_sessions").select("host_id").eq("id", r.subject_id).maybeSingle()).data?.host_id;
        if (r.subject_type === "workout") who = (await oneWorkout(r.subject_id))?.lifter_id;
        if (r.subject_type === "comment") who = (await db.from("workout_comments").select("lifter_id").eq("id", r.subject_id).maybeSingle()).data?.lifter_id;
        if (r.subject_type === "message") who = (await db.from("lift_messages").select("sender_id").eq("id", r.subject_id).maybeSingle()).data?.sender_id;
        if (who && who !== me.id) await db.from("lifters").update({ banned_at: now }).eq("id", who);
      }
      // one decision closes every open report on the same thing
      const status = body.outcome === "dismissed" ? "dismissed" : "actioned";
      const resolution = String(body.note ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200) || null;
      await db.from("lift_reports").update({ status, resolved_at: now, resolution }).eq("subject_type", r.subject_type).eq("subject_id", r.subject_id).eq("status", "open");
      return json({ ok: true });
    }

    default:
      return say("Unknown action.");
  }
});
