// Spot Me: Supabase Edge Function `spotme`. Every call the board makes.
//
// The skeleton is Lumevina's: a service-role client, the member read from their own sign-in token
// (Authorization: Bearer <access token>, never an email in the body), a rate limit per action, then the work.
// Other members only ever see a short name ("Maya L.") and a level: never an email.
//
// POST { action: "board" }                              → { me, sessions }           anyone (signed in adds me/mine/joined)
// POST { action: "profile_save", name?, level? }        → { me }                     member
// POST { action: "post", session }                      → { session }                member: one upcoming open session each
// POST { action: "edit", id, session }                  → { session }                host: partners are emailed if time/place changed
// POST { action: "delete", id }                         → { ok }                     host: partners are emailed
// POST { action: "join", id }                           → { session }                member: the host is emailed
// POST { action: "leave", id }                          → { session }                member: the host is emailed
// POST { action: "report", kind, id, reason, text? }    → { ok }                     member: moderators are emailed; 3 reports hide a session
// POST { action: "calendar_link" }                      → { url }                    member: a new private feed link (the old one stops working)
// POST { action: "member", id }                         → { member }                 anyone: name + level; stats and contact only for accepted connections
// POST { action: "connect", id, note? }                 → { member }                 member: a request (or accepts theirs); they're emailed
// POST { action: "respond", id, accept }                → { member }                 member: answer a request sent to you
// POST { action: "disconnect", id }                     → { ok }                     member: remove a connection or cancel a request
// POST { action: "connections" }                        → { incoming, outgoing, connected }
// POST { action: "to_review" }                          → { items: [{ session, people }] }   member: partners from sessions in the last 14 days not yet reviewed
// POST { action: "review", session_id, subject_id, outcome, tags?, note? } → { ok }        member: only people who shared that session, once each
// POST { action: "review_hide", id }                    → { ok }                     member: hide a review written about you
// POST { action: "reviews_wall" }                       → { reviews }                anyone: recent public reviews (never no-shows)
//
// The training side (workouts, feed, messages, moderation, settings) is the `spotme-train` function.
//
// Failures: { message } (a sentence the page shows as is) with an HTTP error status.
//
// Deploy:  supabase functions deploy spotme --no-verify-jwt
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY (provided by Supabase), RESEND_API_KEY, FROM_EMAIL,
//          SITE_URL, MODERATOR_EMAIL (where reports go)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkName, checkReview, checkSession, contactIn, levelById, reviewOpen, shortName, whenLabel, LIMITS, REVIEW_LIMITS } from "../_shared/levels.js";
import { checkStats } from "../_shared/standards.js";
import { tooMany } from "../_shared/guard.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";
import { createFeedToken } from "../_shared/calendar.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
const HIDE_AFTER_REPORTS = 3;

const JOIN_SAYS: Record<string, [number, string]> = {
  gone: [404, "That session is no longer on the board."],
  started: [409, "This session has already started."],
  host: [409, "You're hosting this one."],
  already: [409, "You've already joined."],
  full: [409, "This session is full."],
  open_to: [403, "This session is for one group only. Set Men or Women on your profile if it applies to you."],
};
const EDIT_SAYS: Record<string, [number, string]> = {
  not_host: [403, "Only the host can edit this session."],
  gone: [404, "That session is no longer on the board."],
  started: [409, "This session has already started, so it can't be changed."],
  below_joined: [409, "More people have joined than that. Partners wanted can't go below the number who joined."],
};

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
        me = { id: u.id, email: String(u.email).toLowerCase(), display_name: fallback.ok ? fallback.value : "Member", level: null, email_ok: true, banned_at: null };
        await db.from("lifters").insert(me);
      }
    }
  }
  const needMe = () => (me ? null : say("Sign in first.", 401));
  const needGood = () => needMe() ?? (me.banned_at ? say("Your account can't post or join right now. Contact the moderators if you think that's a mistake.", 403) : null);
  const slow = async (what: string, max: number, minutes: number) => (await tooMany(db, req, what, max, minutes, me?.email)) ? say("That's a lot in a short time. Try again in a few minutes.", 429) : null;
  const meView = () => ({ id: me.id, name: me.display_name, level: me.level ?? null, sex: me.sex ?? null, stats: me.stats ?? {}, contact: me.contact ?? "", role: me.role ?? "member", email_ok: me.email_ok !== false });
  const cleanLine = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

  // ── connections: one row per pair, whoever asked first ──
  async function linkWith(other: string) {
    const { data: a } = await db.from("lift_connections").select("*").eq("requester_id", me.id).eq("addressee_id", other).maybeSingle();
    if (a) return a;
    const { data: b } = await db.from("lift_connections").select("*").eq("requester_id", other).eq("addressee_id", me.id).maybeSingle();
    return b;
  }
  const stateOf = (link: any) => !link ? "none" : link.status === "accepted" ? "connected"
    : link.status === "pending" ? (link.requester_id === me?.id ? "outgoing" : "incoming") : link.requester_id === me?.id ? "outgoing" : "none";
  async function memberView(id: string) {
    const { data: m } = await db.from("lifters").select("id, display_name, level, sex, stats, contact").eq("id", id).maybeSingle();
    if (!m) return null;
    const self = !!me && me.id === id;
    const link = me && !self ? await linkWith(id) : null;
    const connection = self ? "self" : me ? stateOf(link) : "none";
    const open = self || connection === "connected";
    return {
      id: m.id, name: shortName(m.display_name), level: m.level ?? null, connection,
      note: connection === "incoming" ? link?.note ?? "" : "",
      ...(open ? { sex: m.sex ?? null, stats: m.stats ?? {}, contact: m.contact ?? "" } : {}),
      reviews: await reviewSummary(id, self),
    };
  }
  // ── partner reviews: public ones only (no-shows and hidden reviews never leave the database) ──
  async function reviewSummary(id: string, self: boolean) {
    const { data } = await db.from("lift_reviews").select("id, reviewer_id, outcome, tags, note, created_at")
      .eq("subject_id", id).neq("outcome", "no_show").is("hidden_at", null).order("created_at", { ascending: false }).limit(200);
    const rows = data ?? [];
    const tags: Record<string, number> = {};
    rows.forEach((r: any) => (r.tags ?? []).forEach((t: string) => { tags[t] = (tags[t] ?? 0) + 1; }));
    const recent = rows.filter((r: any) => r.note).slice(0, 5);
    const { data: by } = recent.length ? await db.from("lifters").select("id, display_name").in("id", recent.map((r: any) => r.reviewer_id)) : { data: [] };
    const name = new Map((by ?? []).map((l: any) => [l.id, shortName(l.display_name)]));
    return {
      count: rows.length, great: rows.filter((r: any) => r.outcome === "great").length, tags,
      recent: recent.map((r: any) => ({ ...(self ? { id: r.id } : {}), from: name.get(r.reviewer_id) ?? "Member", outcome: r.outcome, tags: r.tags ?? [], note: r.note, at: r.created_at })),
    };
  }
  // the people in a session: host plus everyone who joined
  async function peopleIn(s: any) { return [s.host_id, ...(await partnerIds(s.id))]; }

  // ── reading sessions the way other members see them ──
  async function decorate(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const { data: links } = await db.from("lift_partners").select("session_id, lifter_id, joined_at").in("session_id", ids).order("joined_at");
    const people = [...new Set([...rows.map((r) => r.host_id), ...(links ?? []).map((l: any) => l.lifter_id)])];
    const { data: lifters } = await db.from("lifters").select("id, display_name, level").in("id", people);
    const who = new Map((lifters ?? []).map((l: any) => [l.id, { id: l.id, name: shortName(l.display_name), level: l.level ?? null }]));
    return rows.map((r) => {
      const partners = (links ?? []).filter((l: any) => l.session_id === r.id).map((l: any) => who.get(l.lifter_id)).filter(Boolean);
      return {
        id: r.id, level: r.level, gym: r.gym, date: String(r.date).slice(0, 10), start_min: r.start_min, tz: r.tz, starts_at: r.starts_at,
        focus: r.focus, partners_wanted: r.partners_wanted, note: r.note ?? "", open_to: r.open_to ?? "everyone", created_at: r.created_at,
        host: who.get(r.host_id) ?? { id: r.host_id, name: "Member", level: null }, partners,
        mine: !!me && r.host_id === me.id, joined: !!me && partners.some((p: any) => p.id === me.id),
      };
    });
  }
  const one = async (id: string) => {
    const { data } = await db.from("lift_sessions").select("*").eq("id", id).maybeSingle();
    return data;
  };
  const emailsOf = async (ids: string[]) => {
    if (!ids.length) return [];
    const { data } = await db.from("lifters").select("id, email, display_name, email_ok").in("id", ids);
    return (data ?? []).filter((l: any) => l.email_ok !== false);
  };
  const partnerIds = async (sid: string) => {
    const { data } = await db.from("lift_partners").select("lifter_id").eq("session_id", sid);
    return (data ?? []).map((p: any) => p.lifter_id);
  };
  const facts = (s: any) => `${s.focus} · ${whenLabel(String(s.date).slice(0, 10), s.start_min, new Date(), s.tz)} · ${s.gym}`;
  const board = site() ? { href: `${site()}/#mine`, label: "Open my sessions" } : undefined;

  switch (body.action) {
    case "board": {
      const { data } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null)
        .gt("starts_at", new Date().toISOString()).order("starts_at").limit(200);
      return json({ me: me ? meView() : null, sessions: await decorate(data ?? []) });
    }

    case "profile_save": {
      const no = needMe() ?? await slow("profile", 30, 60); if (no) return no;
      const patch: any = {};
      if (body.name != null) { const n = checkName(body.name); if (!n.ok) return say(n.reason); patch.display_name = n.value; }
      if (body.level !== undefined) {
        if (body.level !== null && !levelById(body.level)) return say("Pick a level.");
        patch.level = body.level;
      }
      if (body.stats !== undefined) {
        const st = checkStats(body.stats);
        if (!st.ok) return say(st.reason);
        const { sex, ...rest } = st.value as any;
        patch.stats = rest;
        if (body.stats && "sex" in body.stats) patch.sex = sex ?? null;
      }
      if (body.contact !== undefined) patch.contact = cleanLine(body.contact, 80);
      if (Object.keys(patch).length) { await db.from("lifters").update(patch).eq("id", me.id); Object.assign(me, patch); }
      return json({ me: meView() });
    }

    case "post": {
      const no = needGood() ?? await slow("post", 6, 60); if (no) return no;
      const c = checkSession(body.session);
      if (!c.ok) return say(c.reason);
      const { data, error } = await db.rpc("lift_post", { p_host: me.id, p_row: c.value });
      if (error) { console.error("post", error); return say("Couldn't post just now. Try again.", 500); }
      if (data?.reason === "open_exists") return say("You already have an open session. Edit or delete it to post a new one.", 409);
      // the level they post at is a good hint for their profile when they haven't set one
      if (!me.level) await db.from("lifters").update({ level: c.value.level }).eq("id", me.id);
      const [s] = await decorate([await one(data.id)]);
      return json({ session: s });
    }

    case "edit": {
      const no = needGood() ?? await slow("edit", 20, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const before = await one(body.id);
      if (!before || before.host_id !== me.id) return say("Only the host can edit this session.", 403);
      const c = checkSession({ ...body.session, tz: before.tz });
      if (!c.ok) return say(c.reason);
      const { data: r, error } = await db.rpc("lift_edit", { p_session: body.id, p_host: me.id, p_row: c.value });
      if (error) { console.error("edit", error); return say("Couldn't save just now. Try again.", 500); }
      if (r !== "ok") { const [st, m] = EDIT_SAYS[r] ?? [400, "Couldn't save that."]; return say(m, st); }
      const after = await one(body.id);
      const moved = before.starts_at !== after.starts_at || before.gym !== after.gym;
      if (moved) {
        for (const p of await emailsOf(await partnerIds(body.id))) {
          await sendEmail(p.email, `Session changed: ${after.focus} with ${shortName(me.display_name)}`, page("Your session changed",
            para(`${shortName(me.display_name)} changed the session you joined. It's now:`) + para(facts(after)) +
            para("Can't make the new time? Leave the session from the board so someone else can take your spot."), board));
        }
      }
      const [s] = await decorate([after]);
      return json({ session: s });
    }

    case "delete": {
      const no = needMe() ?? await slow("edit", 20, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const s = await one(body.id);
      if (!s || s.host_id !== me.id) return say("Only the host can delete this session.", 403);
      if (s.status !== "open") return json({ ok: true });
      await db.from("lift_sessions").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", s.id);
      if (Date.parse(s.starts_at) > Date.now()) {
        for (const p of await emailsOf(await partnerIds(s.id))) {
          await sendEmail(p.email, `Session off: ${s.focus} with ${shortName(me.display_name)}`, page("This session is off",
            para(`${shortName(me.display_name)} called off the session you joined:`) + para(facts(s)) + para("There may be another one at your level on the board."),
            site() ? { href: `${site()}/#board`, label: "See the board" } : undefined));
        }
      }
      return json({ ok: true });
    }

    case "join": {
      const no = needGood() ?? await slow("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const { data: r, error } = await db.rpc("lift_join", { p_session: body.id, p_lifter: me.id });
      if (error) { console.error("join", error); return say("Couldn't join just now. Try again.", 500); }
      if (r !== "ok") { const [st, m] = JOIN_SAYS[r] ?? [400, "Couldn't join that session."]; return say(m, st); }
      const s = await one(body.id);
      const [view] = await decorate([s]);
      // tell the host once per person (a leave-and-rejoin doesn't send a second email)
      const { error: dup } = await db.from("sent_messages").insert({ kind: "lift_join", ref: `${s.id}:${me.id}`, email: null });
      if (!dup) {
        const [host] = await emailsOf([s.host_id]);
        if (host) {
          const lv = me.level ? ` (${levelById(me.level)?.name})` : "";
          await sendEmail(host.email, `${shortName(me.display_name)} joined your ${s.focus} session`, page("Someone's spotting you",
            para(`${shortName(me.display_name)}${lv} joined your session. ${view.partners.length}/${s.partners_wanted} partners so far.`) + para(facts(s)) +
            para("Agree on a meeting spot inside the gym before you start."), board));
        }
      }
      return json({ session: view });
    }

    case "leave": {
      const no = needMe() ?? await slow("join", 30, 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That session is no longer on the board.", 404);
      const s = await one(body.id);
      if (!s) return say("That session is no longer on the board.", 404);
      const { data: was } = await db.from("lift_partners").select("lifter_id").eq("session_id", s.id).eq("lifter_id", me.id).maybeSingle();
      if (was) {
        await db.from("lift_partners").delete().eq("session_id", s.id).eq("lifter_id", me.id);
        if (s.status === "open" && Date.parse(s.starts_at) > Date.now()) {
          const [host] = await emailsOf([s.host_id]);
          if (host) await sendEmail(host.email, `${shortName(me.display_name)} can't make your ${s.focus} session`, page("A spot opened up",
            para(`${shortName(me.display_name)} left your session, so it's open on the board again.`) + para(facts(s)), board));
        }
      }
      const [view] = await decorate([s]);
      return json({ session: view });
    }

    case "report": {
      const no = needMe() ?? await slow("report", 10, 24 * 60); if (no) return no;
      const kind = body.kind === "user" ? "lifter" : body.kind === "session" ? "session" : "";
      if (!kind || !UUID.test(String(body.id))) return say("Pick what you're reporting.");
      const reason = String(body.reason ?? "");
      if (!REASONS.includes(reason)) return say("Pick a reason.");
      const details = String(body.text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, LIMITS.reason);
      if (kind === "lifter" && body.id === me.id) return say("You can't report yourself.");
      const { error } = await db.from("lift_reports").insert({ reporter_id: me.id, subject_type: kind, subject_id: body.id, reason, details });
      if (error && error.code !== "23505") { console.error("report", error); return say("Couldn't send the report just now. Try again.", 500); }
      if (error) return json({ ok: true });  // they already reported it: say thanks again, change nothing
      const { count } = await db.from("lift_reports").select("id", { count: "exact", head: true }).eq("subject_type", kind).eq("subject_id", body.id).eq("status", "open");
      let hidden = false;
      if (kind === "session" && (count ?? 0) >= HIDE_AFTER_REPORTS) {
        await db.from("lift_sessions").update({ hidden_at: new Date().toISOString() }).eq("id", body.id).is("hidden_at", null);
        hidden = true;
      }
      const mod = Deno.env.get("MODERATOR_EMAIL");
      if (mod) {
        const what = kind === "session" ? await one(body.id) : null;
        await sendEmail(mod, `Report: ${reason}${hidden ? " (session hidden)" : ""}`, page(`New report: ${reason}`,
          para(`${kind === "session" ? "Session" : "Member"} ${body.id}, reported by member ${me.id}. Open reports on it: ${count ?? 1}.`) +
          (what ? para(`${facts(what)}. Note: ${what.note || "none"}`) : "") +
          (details ? para(`What they said: ${details}`) : "") +
          (hidden ? para(`The session reached ${HIDE_AFTER_REPORTS} reports and is hidden from the board. Clear lift_sessions.hidden_at to put it back.`) : "") +
          `<p style="font-size:12px;color:#a7a095">Record the outcome in lift_reports (status, resolution). To stop a member posting or joining, set lifters.banned_at.</p>`));
      }
      return json({ ok: true });
    }

    case "calendar_link": {
      const no = needMe() ?? await slow("calendar", 10, 60); if (no) return no;
      const { token, tokenHash } = createFeedToken();
      await db.from("lifters").update({ feed_token_hash: tokenHash }).eq("id", me.id);
      const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
      return json({ url: `${base}/functions/v1/spotme-calendar?t=${token}` });
    }

    case "member": {
      if (!UUID.test(String(body.id))) return say("That member isn't here.", 404);
      const m = await memberView(body.id);
      return m ? json({ member: m }) : say("That member isn't here.", 404);
    }

    case "connect": {
      const no = needGood() ?? await slow("connect", 20, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id)) || body.id === me.id) return say("Pick someone to connect with.");
      const note = cleanLine(body.note, 80);
      const hit = contactIn(note);
      if (hit) return say(`Take out "${hit}". Share contact details once you're connected.`);
      const { data: them } = await db.from("lifters").select("id, email, display_name, email_ok").eq("id", body.id).maybeSingle();
      if (!them) return say("That member isn't here.", 404);
      const link = await linkWith(body.id);
      if (link?.status === "accepted") return json({ member: await memberView(body.id) });
      if (link && link.requester_id === body.id) {
        if (link.status === "pending") {
          // they asked first: asking back is a yes
          await db.from("lift_connections").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("requester_id", body.id).eq("addressee_id", me.id);
          if (them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} accepted your request`, page("You're connected",
            para(`You and ${shortName(me.display_name)} are connected on Spot Me. You can now see each other's stats and contact line.`),
            site() ? { href: `${site()}/#people`, label: "See connections" } : undefined));
          return json({ member: await memberView(body.id) });
        }
        // they declined you before: a fresh request from you starts over, in your name
        await db.from("lift_connections").delete().eq("requester_id", body.id).eq("addressee_id", me.id);
      } else if (link) {
        return json({ member: await memberView(body.id) });   // already asked (or they declined): no second email
      }
      await db.from("lift_connections").insert({ requester_id: me.id, addressee_id: body.id, status: "pending", note });
      if (them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} wants to connect on Spot Me`, page("New connection request",
        para(`${shortName(me.display_name)}${me.level ? ` (${levelById(me.level)?.name})` : ""} would like to connect.`) + (note ? para(`“${note}”`) : "") +
        para("Connected members see each other's stats and contact line. Say yes or no on the board."),
        site() ? { href: `${site()}/#people`, label: "Answer the request" } : undefined));
      return json({ member: await memberView(body.id) });
    }

    case "respond": {
      const no = needMe() ?? await slow("connect", 40, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That request is gone.", 404);
      const { data: link } = await db.from("lift_connections").select("*").eq("requester_id", body.id).eq("addressee_id", me.id).maybeSingle();
      if (!link || link.status !== "pending") return say("That request is gone.", 404);
      const accept = body.accept === true;
      await db.from("lift_connections").update({ status: accept ? "accepted" : "declined", responded_at: new Date().toISOString() }).eq("requester_id", body.id).eq("addressee_id", me.id);
      if (accept) {
        const { data: them } = await db.from("lifters").select("email, email_ok").eq("id", body.id).maybeSingle();
        if (them && them.email_ok !== false) await sendEmail(them.email, `${shortName(me.display_name)} accepted your request`, page("You're connected",
          para(`You and ${shortName(me.display_name)} are connected on Spot Me. You can now see each other's stats and contact line.`),
          site() ? { href: `${site()}/#people`, label: "See connections" } : undefined));
      }
      return json({ member: await memberView(body.id) });
    }

    case "disconnect": {
      const no = needMe(); if (no) return no;
      if (!UUID.test(String(body.id))) return json({ ok: true });
      await db.from("lift_connections").delete().eq("requester_id", me.id).eq("addressee_id", body.id);
      const { data: theirs } = await db.from("lift_connections").select("status").eq("requester_id", body.id).eq("addressee_id", me.id).maybeSingle();
      if (theirs?.status === "accepted") await db.from("lift_connections").delete().eq("requester_id", body.id).eq("addressee_id", me.id);
      return json({ ok: true });
    }

    case "to_review": {
      const no = needMe(); if (no) return no;
      const since = new Date(Date.now() - REVIEW_LIMITS.windowDays * 864e5).toISOString(), now = new Date().toISOString();
      const { data: joined } = await db.from("lift_partners").select("session_id").eq("lifter_id", me.id);
      const ids = (joined ?? []).map((j: any) => j.session_id);
      const { data: hosted } = await db.from("lift_sessions").select("id").eq("host_id", me.id).gte("starts_at", since).lte("starts_at", now);
      const all = [...new Set([...ids, ...(hosted ?? []).map((h: any) => h.id)])];
      if (!all.length) return json({ items: [] });
      const { data: rows } = await db.from("lift_sessions").select("*").in("id", all).neq("status", "cancelled").gte("starts_at", since).lte("starts_at", now).order("starts_at", { ascending: false });
      const { data: done } = await db.from("lift_reviews").select("session_id, subject_id").eq("reviewer_id", me.id).in("session_id", all);
      const had = new Set((done ?? []).map((d: any) => `${d.session_id}:${d.subject_id}`));
      const views = await decorate(rows ?? []);
      const items = views.map((v: any) => ({
        session: { id: v.id, focus: v.focus, gym: v.gym, date: v.date, start_min: v.start_min, tz: v.tz, starts_at: v.starts_at },
        people: [v.host, ...v.partners].filter((p: any) => p.id !== me.id && !had.has(`${v.id}:${p.id}`)),
      })).filter((i: any) => i.people.length);
      return json({ items });
    }

    case "review": {
      const no = needGood() ?? await slow("review", 30, 24 * 60); if (no) return no;
      if (!UUID.test(String(body.session_id)) || !UUID.test(String(body.subject_id))) return say("Pick a session and a partner.");
      if (body.subject_id === me.id) return say("You can't review yourself.");
      const c = checkReview(body); if (!c.ok) return say(c.reason);
      const s = await one(body.session_id);
      if (!s || s.status === "cancelled") return say("That session isn't there anymore.", 404);
      if (!reviewOpen(s.starts_at)) return say(Date.parse(s.starts_at) > Date.now() ? "You can review once the session has started." : `Reviews close ${REVIEW_LIMITS.windowDays} days after a session.`, 409);
      const people = await peopleIn(s);
      if (!people.includes(me.id) || !people.includes(body.subject_id)) return say("You can only review people you were in a session with.", 403);
      const { error } = await db.from("lift_reviews").insert({ session_id: s.id, reviewer_id: me.id, subject_id: body.subject_id, ...c.value });
      if (error?.code === "23505") return say("You've already reviewed them for this session.", 409);
      if (error) { console.error("review", error); return say("Couldn't save the review just now. Try again.", 500); }
      if (c.value.outcome === "no_show") {
        const mod = Deno.env.get("MODERATOR_EMAIL");
        if (mod) await sendEmail(mod, "No-show reported", page("A partner didn't show", para(`Member ${body.subject_id} was marked as a no-show by ${me.id}.`) + para(facts(s)) + (c.value.note ? para(`Note: ${c.value.note}`) : "")));
      }
      return json({ ok: true });
    }

    case "review_hide": {
      const no = needMe(); if (no) return no;
      if (!UUID.test(String(body.id))) return say("That review isn't there.", 404);
      const { data: r } = await db.from("lift_reviews").select("id, subject_id").eq("id", body.id).maybeSingle();
      if (!r || r.subject_id !== me.id) return say("You can only hide reviews about you.", 403);
      await db.from("lift_reviews").update({ hidden_at: new Date().toISOString() }).eq("id", r.id);
      return json({ ok: true });
    }

    case "reviews_wall": {
      const no = await slow("wall", 60, 10); if (no) return no;
      const { data } = await db.from("lift_reviews").select("reviewer_id, subject_id, outcome, tags, note, created_at")
        .neq("outcome", "no_show").is("hidden_at", null).neq("note", "").order("created_at", { ascending: false }).limit(60);
      const rows = data ?? [];
      const ids = [...new Set(rows.flatMap((r: any) => [r.reviewer_id, r.subject_id]))];
      const { data: ls } = ids.length ? await db.from("lifters").select("id, display_name, level, banned_at").in("id", ids) : { data: [] };
      const who = new Map((ls ?? []).map((l: any) => [l.id, l]));
      const ok = (id: string) => { const l: any = who.get(id); return l && !l.banned_at; };
      return json({ reviews: rows.filter((r: any) => ok(r.reviewer_id) && ok(r.subject_id)).slice(0, 24).map((r: any) => {
        const a: any = who.get(r.reviewer_id), b: any = who.get(r.subject_id);
        return { from: { name: shortName(a.display_name), level: a.level ?? null }, about: { id: b.id, name: shortName(b.display_name), level: b.level ?? null }, outcome: r.outcome, tags: r.tags ?? [], note: r.note, at: r.created_at };
      }) });
    }

    case "connections": {
      const no = needMe(); if (no) return no;
      const { data: mine } = await db.from("lift_connections").select("*").eq("requester_id", me.id);
      const { data: theirs } = await db.from("lift_connections").select("*").eq("addressee_id", me.id);
      const all = [...(mine ?? []), ...(theirs ?? [])];
      const views = await Promise.all(all.map((l: any) => memberView(l.requester_id === me.id ? l.addressee_id : l.requester_id)));
      const ok = views.filter(Boolean) as any[];
      return json({
        incoming: ok.filter((m) => m.connection === "incoming"),
        outgoing: ok.filter((m) => m.connection === "outgoing"),
        connected: ok.filter((m) => m.connection === "connected"),
      });
    }

    default:
      return say("Unknown action.");
  }
});

