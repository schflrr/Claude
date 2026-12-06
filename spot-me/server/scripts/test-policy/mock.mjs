// An in-memory stand-in for the Supabase client: the query calls the Spot Me functions make, the three RPCs
// (same rules as schema.sql), auth.getUser, and the unique keys that matter (sent_messages, lift_reports).
// Grown from Lumevina's test-policy/mock.mjs.
export function makeDb(seed = {}, users = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const T = (n) => (tables[n] ??= []);
  let n = 0;
  const DEFAULTS = { lift_reports: { status: "open", details: "" }, lifters: { email_ok: true, banned_at: null, sex: null, stats: {}, contact: "", role: "member" }, lift_connections: { note: "" }, workouts: { hidden_at: null, with_ids: [], prs: [], flags: [], cleared_at: null, rejected_at: null, gym: "", notes: "" }, test_results: { status: "pending", confirmed_by: null }, workout_comments: { hidden_at: null }, lift_messages: { read_at: null }, lift_reviews: { tags: [], note: "", hidden_at: null } }; // column defaults from schema.sql
  const UNIQUE = { sent_messages: ["kind", "ref"], lift_reports: ["reporter_id", "subject_type", "subject_id"], lift_partners: ["session_id", "lifter_id"], lift_connections: ["requester_id", "addressee_id"], workout_spots: ["workout_id", "lifter_id"], workout_confirms: ["workout_id", "lifter_id"], lift_reviews: ["session_id", "reviewer_id", "subject_id"] };
  const from = (name) => {
    const q = { op: "select", filters: [], patch: null, rows: null, single: false, maybe: false, count: false, head: false, order: null };
    const b = {
      select(_c, o) { if (o?.count) { q.count = true; q.head = !!o.head; } return b; },
      insert(r) { q.op = "insert"; q.rows = Array.isArray(r) ? r : [r]; return b; },
      update(p) { q.op = "update"; q.patch = p; return b; },
      delete() { q.op = "delete"; return b; },
      eq(k, v) { q.filters.push((r) => r[k] === v); return b; },
      is(k, v) { q.filters.push((r) => (r[k] ?? null) === v); return b; },
      in(k, a) { q.filters.push((r) => a.includes(r[k])); return b; },
      gt(k, v) { q.filters.push((r) => r[k] > v); return b; },
      gte(k, v) { q.filters.push((r) => r[k] >= v); return b; },
      lte(k, v) { q.filters.push((r) => r[k] <= v); return b; },
      lt(k, v) { q.filters.push((r) => r[k] < v); return b; },
      neq(k, v) { q.filters.push((r) => r[k] !== v); return b; },
      order(k) { q.order = k; return b; }, limit() { return b; },
      maybeSingle() { q.maybe = true; return b; }, single() { q.single = true; return b; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    const run = () => {
      const t = T(name);
      const hit = () => t.filter((r) => q.filters.every((f) => f(r)));
      if (q.op === "insert") {
        const keys = UNIQUE[name];
        for (const r of q.rows) if (keys && t.some((x) => keys.every((k) => x[k] === r[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
        const added = q.rows.map((r) => ({ id: r.id ?? `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, created_at: new Date().toISOString(), ...DEFAULTS[name], ...r }));
        t.push(...added);
        return { data: q.single || q.maybe ? added[0] : added, error: null };
      }
      if (q.op === "update") { hit().forEach((r) => Object.assign(r, q.patch)); return { data: null, error: null }; }
      if (q.op === "delete") { hit().forEach((r) => t.splice(t.indexOf(r), 1)); return { data: null, error: null }; }
      let rows = hit();
      if (q.order) rows = [...rows].sort((a, b) => String(a[q.order]).localeCompare(String(b[q.order])));
      if (q.count && q.head) return { data: null, count: rows.length, error: null };
      if (q.maybe || q.single) return { data: rows[0] ? { ...rows[0] } : null, error: null };
      return { data: rows.map((r) => ({ ...r })), error: null };
    };
    return b;
  };
  const now = () => new Date().toISOString();
  const rpcs = {
    lift_post({ p_host, p_row }) {
      if (T("lift_sessions").some((s) => s.host_id === p_host && s.status === "open" && !s.hidden_at && s.starts_at > now())) return { reason: "open_exists" };
      const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
      T("lift_sessions").push({ id, host_id: p_host, ...p_row, status: "open", hidden_at: null, created_at: now(), updated_at: now() });
      return { id };
    },
    lift_join({ p_session, p_lifter }) {
      const s = T("lift_sessions").find((x) => x.id === p_session);
      if (!s || s.status !== "open" || s.hidden_at) return "gone";
      if (s.starts_at <= now()) return "started";
      if (s.host_id === p_lifter) return "host";
      if (s.open_to && s.open_to !== "everyone") {
        const who = T("lifters").find((l) => l.id === p_lifter)?.sex;
        if (!who || (s.open_to === "women" && who !== "female") || (s.open_to === "men" && who !== "male")) return "open_to";
      }
      const ps = T("lift_partners").filter((p) => p.session_id === p_session);
      if (ps.some((p) => p.lifter_id === p_lifter)) return "already";
      if (ps.length >= s.partners_wanted) return "full";
      T("lift_partners").push({ session_id: p_session, lifter_id: p_lifter, joined_at: now() });
      return "ok";
    },
    lift_edit({ p_session, p_host, p_row }) {
      const s = T("lift_sessions").find((x) => x.id === p_session);
      if (!s || s.host_id !== p_host) return "not_host";
      if (s.status !== "open" || s.hidden_at) return "gone";
      if (s.starts_at <= now()) return "started";
      if (p_row.partners_wanted < T("lift_partners").filter((p) => p.session_id === p_session).length) return "below_joined";
      const { tz: _tz, ...rest } = p_row;
      Object.assign(s, rest, { updated_at: now() });
      return "ok";
    },
  };
  return {
    from, tables,
    rpc: async (fn, args) => ({ data: rpcs[fn](args), error: null }),
    auth: {
      getUser: async (jwt) => ({ data: { user: users[jwt] ?? null } }),
      // deleting the auth user cascades to everything that references the member (schema.sql: on delete cascade)
      admin: { deleteUser: async (id) => {
        const refs = { lifters: ["id"], lift_sessions: ["host_id"], lift_partners: ["lifter_id"], lift_connections: ["requester_id", "addressee_id"], lift_messages: ["sender_id", "recipient_id"],
          lift_reports: ["reporter_id"], workouts: ["lifter_id"], workout_spots: ["lifter_id"], workout_comments: ["lifter_id"], workout_confirms: ["lifter_id"], test_results: ["lifter_id"], lift_reviews: ["reviewer_id", "subject_id"] };
        for (const [t, cols] of Object.entries(refs)) tables[t] = T(t).filter((r) => !cols.some((c) => r[c] === id));
        const sids = new Set(T("lift_sessions").map((s) => s.id)), wids = new Set(T("workouts").map((w) => w.id));
        tables.lift_partners = T("lift_partners").filter((p) => sids.has(p.session_id));
        tables.lift_reviews = T("lift_reviews").filter((x) => sids.has(x.session_id));
        tables.workout_spots = T("workout_spots").filter((x) => wids.has(x.workout_id));
        tables.workout_comments = T("workout_comments").filter((x) => wids.has(x.workout_id));
        delete users[Object.keys(users).find((k) => users[k].id === id)];
        return { error: null };
      } },
    },
  };
}

// The network: only the email service may be called.
export function makeNet() {
  const net = { emails: [] };
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes("api.resend.com/emails")) {
      const body = JSON.parse(init.body);
      net.emails.push({ to: body.to, subject: body.subject, text: String(body.html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() });
      return { ok: true, status: 200, json: async () => ({ id: "em_1" }) };
    }
    throw new Error("unexpected network call in test: " + u);
  };
  return net;
}
