/* Spot Me: the training side. The feed, logging a workout, spots and comments, progress charts,
   leaderboards, challenges, messages between connections, and the moderator queue.

   board.js owns the shared pieces (sheets, sign-in, profile, member sheet) and hands them in as `ctx`.
   Everything members typed reaches the page as text (esc), never as markup. */

import { levelById, whenLabel } from "./levels.js";
import { fromKg, toKg, round1 } from "./standards.js";
import {
  LIFTS, CARDIO, VISIBILITY, FEELS, WLIMITS, BOARDS, exerciseById, summarize, prLabel, parseDuration, fmtDuration, fmtMinutes,
  fmtPace, KM_PER_MI, weeks, streak, days, liftSeries, bestLifts, challengeProgress, todayIn, addDays, weekStart, daysBetween,
  BOARD_KINDS, TEST_EVENTS, flagLabel, PAIR_CAP,
} from "./workouts.js";
import { parseMile, fmtMile } from "./standards.js";
import { api, LIVE, signedIn, viewerTz } from "./api.js";
import { mountHelix } from "./helix.js";

export function initTrain(ctx) {
  const { $, esc, initials, toast, openSheet, closeSheet, confirmBox, openSignin, openProfile, openMember, openReportFor } = ctx;
  const me = () => ctx.getMe();
  const unit = () => (me() && me().stats && me().stats.unit) || "kg";
  const dist = () => (unit() === "lb" ? "mi" : "km");
  const mass = (kg, u = unit()) => `${fmtNum(round1(fromKg(kg, u)))} ${u}`;
  const km2 = (km) => (dist() === "mi" ? `${fmtNum(round1(km / KM_PER_MI))} mi` : `${fmtNum(round1(km))} km`);
  const fmtNum = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });
  const today = () => todayIn(viewerTz);
  const dayLabel = (ymd) => {
    const d = daysBetween(ymd, today());
    if (d === 0) return "Today"; if (d === 1) return "Yesterday";
    const dt = new Date(ymd + "T12:00:00Z");
    if (d < 7) return dt.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC", ...(d > 300 ? { year: "numeric" } : {}) });
  };
  const ago = (iso) => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return "just now"; if (m < 60) return `${m}m ago`; if (m < 1440) return `${Math.round(m / 60)}h ago`;
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const lvDot = (lv) => (lv ? `<span class="dot ${esc(lv)}" aria-hidden="true"></span>` : "");
  const avatar = (p, size = "") => `<button type="button" class="avatar ${size}" data-member="${esc(p.id)}" aria-label="${esc(p.name)}: see profile">${esc(initials(p.name))}${lvDot(p.level)}</button>`;
  const ICON = {
    spot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3.5v3M12 17.5v3"/></svg>`,
    comment: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>`,
    lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
    people: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
    flag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>`,
    trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 20h8"/></svg>`,
  };

  /* ════════════ a workout as a card ════════════ */
  function setSummary(l) {
    const ex = exerciseById(l.ex), u = unit();
    const same = l.sets.every((s) => s.reps === l.sets[0].reps && s.kg === l.sets[0].kg);
    const w = (kg) => (kg ? mass(kg, u) : "bodyweight");
    if (same) return `${l.sets.length} × ${l.sets[0].reps} @ ${w(l.sets[0].kg)}`;
    const top = l.sets.reduce((a, b) => (b.kg > a.kg ? b : a));
    return `${l.sets.length} sets · top ${w(top.kg)} × ${top.reps}`;
  }
  function statRow(w) {
    const s = summarize(w), out = [];
    if (s.volume) out.push(["Lifted", mass(s.volume)]);
    if (s.sets) out.push(["Sets", String(s.sets)]);
    if (s.km) out.push(["Distance", km2(s.km)]);
    if (s.runPace) out.push(["Pace", `${fmtPace(s.runPace, dist())} /${dist()}`]);
    if (s.minutes) out.push(["Time", fmtMinutes(s.minutes)]);
    return `<dl class="w-stats">${out.slice(0, 4).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  }
  function exList(w, max = 3) {
    const rows = [
      ...w.lifts.map((l) => [exerciseById(l.ex)?.name || l.ex, setSummary(l)]),
      ...w.cardio.map((c) => { const ex = exerciseById(c.ex); return [ex?.name || c.ex, [c.km ? km2(c.km) : "", fmtDuration(c.sec)].filter(Boolean).join(" · ")]; }),
    ];
    const shown = max ? rows.slice(0, max) : rows;
    return `<ul class="w-ex">${shown.map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join("")}${max && rows.length > max ? `<li class="more"><span>+${rows.length - max} more</span></li>` : ""}</ul>`;
  }
  function card(w, { full = false } = {}) {
    const vis = w.visibility === "only_me" ? `<span class="pill" title="Only you can see this">${ICON.lock}Only me</span>` : w.visibility === "connections" ? `<span class="pill" title="Your connections can see this">${ICON.people}Connections</span>` : "";
    const where = [dayLabel(w.done_on), w.gym].filter(Boolean).map(esc).join(" · ");
    return `<li class="card w-card${w.prs.length ? " has-pr" : ""}" data-wid="${esc(w.id)}">
      <div class="w-head">
        ${avatar(w.author)}
        <div class="w-who"><p><button type="button" class="who" data-member="${esc(w.author.id)}">${w.mine ? "You" : esc(w.author.name)}</button>${w.author.level ? ` <span class="lv-tag">${lvDot(w.author.level)}${esc(levelById(w.author.level).name)}</span>` : ""}</p><p class="small muted">${where}${w.feel ? ` · felt ${esc(FEELS[w.feel - 1].toLowerCase())}` : ""}</p></div>
        <div class="w-tags">${vis}${w.sample ? `<span class="pill">Sample</span>` : ""}</div>
      </div>
      <h3 class="w-title">${full ? esc(w.title) : `<button type="button" class="w-open" data-wact="open">${esc(w.title)}</button>`}</h3>
      ${w.notes ? `<p class="w-notes${full ? "" : " clamp"}">${esc(w.notes)}</p>` : ""}
      ${statRow(w)}
      ${w.prs.length ? `<div class="w-prs">${w.prs.map((p) => `<span class="pr-pill">${ICON.trophy}<b>PR</b> ${esc(prLabel(p, unit()))}</span>`).join("")}</div>` : ""}
      ${exList(w, full ? 0 : 3)}
      ${w.verified ? `<p class="w-verified small">${ICON.check}<span>Verified · confirmed by ${w.confirmed_by.map((p) => esc(p.name)).join(", ")}</span></p>` : ""}
      ${w.flags && w.flags.length && !w.verified && !w.cleared ? `<p class="w-flag small">${ICON.flag}<span><b>Off the leaderboards for now.</b> ${w.flags.map((f) => esc(flagLabel(f, unit()))).join("; ")}. A tagged partner's confirmation or a moderator clears it.</span></p>` : ""}
      ${w.can_confirm ? `<div class="w-confirm"><span class="small">You were tagged. Were you there?</span><button type="button" class="btn btn-primary btn-sm" data-wact="confirm">Confirm I was there</button></div>` : ""}
      ${w.with.length ? `<p class="w-with small">${ICON.people}<span>With ${w.with.map((p) => `<button type="button" class="who" data-member="${esc(p.id)}">${esc(p.name)}</button>`).join(", ")}</span></p>` : ""}
      <div class="w-actions">
        <button type="button" class="act-btn${w.spotted ? " is-on" : ""}" data-wact="spot" aria-pressed="${w.spotted}" ${w.mine ? "disabled title=\"Your own workout\"" : ""}>${ICON.spot}<span>${w.spotted ? "Spotted" : "Spot"}</span><span class="n">${w.spots || ""}</span></button>
        <button type="button" class="act-btn" data-wact="${full ? "focus" : "open"}">${ICON.comment}<span>Comment</span><span class="n">${w.comments || ""}</span></button>
        <span class="grow"></span>
        ${w.mine ? `<button type="button" class="icon-btn" data-wact="delete">Delete</button>` : `<button type="button" class="icon-btn" data-wact="report">Report</button>`}
      </div>
    </li>`;
  }
  /* the Feed's slim card: who, what, one line of numbers. The full workout opens on tap. */
  function miniCard(w) {
    const sm = summarize(w);
    const nums = [sm.volume ? mass(sm.volume) : "", sm.km ? km2(sm.km) : "", sm.sets ? `${sm.sets} sets` : "", sm.minutes ? fmtMinutes(sm.minutes) : ""].filter(Boolean).slice(0, 3);
    const pr = w.prs[0];
    return `<li class="card w-card w-mini${w.prs.length ? " has-pr" : ""}" data-wid="${esc(w.id)}">
      <div class="wm-top">
        ${avatar(w.author)}
        <div class="wm-main">
          <p class="wm-who"><button type="button" class="who" data-member="${esc(w.author.id)}">${w.mine ? "You" : esc(w.author.name)}</button><span class="muted"> · ${esc(dayLabel(w.done_on))}</span>${w.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}</p>
          <h3 class="wm-title"><button type="button" class="w-open" data-wact="open">${esc(w.title)}</button></h3>
          <p class="wm-nums">${nums.map(esc).join(" · ")}${w.verified ? ` <span class="wm-ok" title="Confirmed by a partner">${ICON.check}Verified</span>` : ""}</p>
          ${pr ? `<p class="wm-pr">${ICON.trophy}<b>PR</b> ${esc(prLabel(pr, unit()))}${w.prs.length > 1 ? ` <span class="muted">+${w.prs.length - 1}</span>` : ""}</p>` : ""}
        </div>
      </div>
      ${w.can_confirm ? `<div class="w-confirm"><span class="small">You were tagged. Were you there?</span><button type="button" class="btn btn-primary btn-sm" data-wact="confirm">Confirm</button></div>` : ""}
      <div class="w-actions wm-actions">
        <button type="button" class="act-btn${w.spotted ? " is-on" : ""}" data-wact="spot" aria-pressed="${w.spotted}" ${w.mine ? "disabled title=\"Your own workout\"" : ""}>${ICON.spot}<span>${w.spotted ? "Spotted" : "Spot"}</span><span class="n">${w.spots || ""}</span></button>
        <button type="button" class="act-btn" data-wact="open">${ICON.comment}<span class="n">${w.comments || ""}</span><span class="sr-only">Comments</span></button>
        <span class="grow"></span>
        ${w.mine ? `<button type="button" class="icon-btn" data-wact="delete">Delete</button>` : `<button type="button" class="icon-btn" data-wact="report">Report</button>`}
      </div>
    </li>`;
  }
  const FEED_PAGE = 5;
  const emptyBox = (h, p, btn = "") => `<li class="empty"><h3>${h}</h3><p class="muted small">${p}</p>${btn}</li>`;

  /* ════════════ feed + leaderboards + challenges ════════════ */
  const feed = { tab: "feed", scope: "all", metric: "volume_bw", sex: "", lbScope: "all", items: [], shown: FEED_PAGE };
  const segPaint = (el, v, attr) => el.querySelectorAll(`[${attr}]`).forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute(attr) === v)));
  function chipRow(el, items, val, attr) {
    el.innerHTML = items.map(([v, l]) => `<button type="button" class="chip" ${attr}="${esc(v)}" aria-pressed="${v === val}">${esc(l)}</button>`).join("");
  }
  $("#feedTabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    feed.tab = b.dataset.tab; segPaint($("#feedTabs"), feed.tab, "data-tab");
    $("#feedPane").hidden = feed.tab !== "feed"; $("#boardsPane").hidden = feed.tab !== "boards"; $("#challengesPane").hidden = feed.tab !== "challenges";
    if (feed.tab === "boards") drawBoards(); if (feed.tab === "challenges") drawChallenges(); if (feed.tab === "feed") drawFeed();
  });
  async function drawConfirmBox() {
    const box = $("#confirmBox");
    if (!signedIn()) { box.hidden = true; return; }
    let r; try { r = await api.toConfirm(); } catch (_e) { box.hidden = true; return; }
    r.workouts.forEach((w) => extraItems.set(w.id, w));
    const n = r.workouts.length + r.results;
    box.hidden = !n;
    if (!n) return;
    box.innerHTML = `<div class="confirm-head">${ICON.check}<div><h2 class="h3">${n} thing${n === 1 ? "" : "s"} to confirm</h2><p class="small muted">Confirming tells the leaderboards you saw it. Only confirm what you were there for.</p></div></div>
      <ul class="confirm-list">${r.workouts.map((w) => `<li data-wid="${esc(w.id)}"><span><b>${esc(w.author.name)}</b> tagged you on <button type="button" class="link-btn" data-wact="open">${esc(w.title)}</button> <span class="muted">· ${esc(dayLabel(w.done_on))}</span></span><button type="button" class="btn btn-primary btn-sm" data-wact="confirm">Confirm</button></li>`).join("")}
      ${r.results ? `<li><span><b>${r.results}</b> Test Day result${r.results === 1 ? "" : "s"} waiting for a witness</span><a class="btn btn-secondary btn-sm" href="#sessions">Review</a></li>` : ""}</ul>`;
  }
  $("#confirmBox").addEventListener("click", onWorkoutClick);
  $("#feedList").addEventListener("click", (e) => { if (!e.target.closest("[data-feed-more]")) return; feed.shown += FEED_PAGE; drawFeed(); });
  /* the PR helix: this week's new bests from the feed (js/helix.js). Three or more, or it stays hidden. */
  let helix = null, helixKey = "";
  function drawHelix() {
    const box = $("#prHelix");
    const weekAgo = addDays(today(), -7);
    const items = feed.items.filter((w) => w.prs.length && w.done_on >= weekAgo).slice(0, 8)
      .map((w) => ({ wid: w.id, who: w.mine ? "You" : w.author.name, title: w.title, pr: prLabel(w.prs[0], unit()), when: dayLabel(w.done_on) }));
    const key = items.map((x) => x.wid + x.pr).join("|");
    if (key === helixKey) return;
    helixKey = key; helix?.destroy(); helix = null;
    box.hidden = items.length < 3;
    if (!box.hidden) helix = mountHelix(box, items, { esc });
  }
  $("#prHelix").addEventListener("click", onWorkoutClick);
  async function drawFeed() {
    drawConfirmBox();
    const el = $("#feedList");
    if (!feed.items.length) el.innerHTML = `<li class="empty"><p class="muted">Loading the feed…</p></li>`;
    try { feed.items = (await api.feed(feed.scope)).workouts; } catch (err) { el.innerHTML = emptyBox("Couldn't load the feed", esc(err.reason || err.message)); return; }
    drawHelix();
    el.innerHTML = feed.items.length ? feed.items.slice(0, feed.shown).map(miniCard).join("")
        + (feed.items.length > feed.shown ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-feed-more>Show ${Math.min(FEED_PAGE, feed.items.length - feed.shown)} more</button></li>` : "")
      : feed.scope === "mine" ? emptyBox("Nothing logged yet", "Log your first workout. New bests update your stats and level.", `<button type="button" class="btn btn-brand" data-log>+ Log a workout</button>`)
      : feed.scope === "connections" ? emptyBox("Quiet in here", "Connect with people you lift with and their workouts show up here.", `<a class="btn btn-secondary" href="#partners">Find people on the board</a>`)
      : emptyBox("No workouts yet", "Be the first to log one.", `<button type="button" class="btn btn-brand" data-log>+ Log a workout</button>`);
  }

  function drawWeek() {
    const box = $("#weekCard");
    box.parentElement.hidden = !signedIn();
    if (!signedIn()) { box.innerHTML = ""; return; }
    const mine = prog.items || [];
    const wk = weeks(mine, today(), 1)[0], st = streak(mine, today());
    const start = weekStart(today());
    const trained = new Set(mine.map((w) => w.done_on));
    const dots = Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i); return `<span class="wd${trained.has(d) ? " on" : ""}${d === today() ? " today" : ""}${d > today() ? " future" : ""}" title="${esc(new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }))}${trained.has(d) ? ": trained" : ""}"><b>${"MTWTFSS"[i]}</b></span>`; }).join("");
    box.innerHTML = `<div class="week-head"><p class="eyebrow">This week</p>${st ? `<span class="streak">${st}-week streak</span>` : ""}</div>
      <div class="week-dots" aria-label="Days trained this week">${dots}</div>
      <dl class="w-stats week-stats"><div><dt>Workouts</dt><dd>${wk.count}</dd></div><div><dt>Time</dt><dd>${fmtMinutes(wk.minutes)}</dd></div><div><dt>Lifted</dt><dd>${mass(wk.volume)}</dd></div><div><dt>Distance</dt><dd>${km2(wk.km)}</dd></div></dl>
      <a class="btn btn-secondary btn-sm" href="#you">See my progress</a>`;
  }

  const lb = { kind: "maxes", event: "total", metric: "volume_bw", sex: "", gym: "" };
  async function drawBoards() {
    chipRow($("#lbKind"), BOARD_KINDS.map((k) => [k.id, k.name]), lb.kind, "data-kind");
    const kind = BOARD_KINDS.find((k) => k.id === lb.kind);
    $("#lbBlurb").textContent = kind.blurb;
    const metrics = lb.kind === "maxes" ? [["total", "Total"], ...TEST_EVENTS.map((e) => [e.id, e.name])]
      : lb.kind === "week" ? [["volume_bw", "Lifted"], ["km", "Distance"], ["count", "Workouts"]]
      : lb.kind === "consistency" ? [] : BOARDS.map((b) => [b.id, b.name]);
    chipRow($("#lbMetric"), metrics, lb.kind === "maxes" ? lb.event : lb.metric, "data-metric");
    $("#lbMetric").hidden = !metrics.length;
    chipRow($("#lbFilter"), [["", "Everyone"], ["female", "Women"], ["male", "Men"]], lb.sex, "data-sex");
    const el = $("#lbList");
    if (lb.kind === "connections" && !signedIn()) { el.innerHTML = `<li class="empty"><h3>Sign in to compare with your connections</h3><button type="button" class="btn btn-primary" data-open-signin>Sign in</button></li>`; $("#lbGym").hidden = true; return; }
    el.innerHTML = `<li class="muted small">Loading…</li>`;
    let r;
    try { r = await api.leaderboard(lb.kind, { event: lb.event, metric: lb.metric, sex: lb.sex, gym: lb.gym }); } catch (err) { el.innerHTML = `<li class="form-error">${esc(err.reason || err.message)}</li>`; return; }
    const gymSel = $("#lbGym");
    gymSel.hidden = lb.kind !== "maxes" || !(r.gyms || []).length;
    if (!gymSel.hidden) gymSel.innerHTML = `<option value="">All gyms</option>` + r.gyms.map((g) => `<option ${g === lb.gym ? "selected" : ""}>${esc(g)}</option>`).join("");
    const m = lb.kind === "maxes" ? lb.event : lb.metric;
    const fmt = (x) => {
      if (lb.kind === "maxes") return m === "mile" ? fmtMile(x.sec) : `${fmtNum(x.ratio)}× bw · ${mass(x.kg)}`;
      if (lb.kind === "consistency") return `${x.value} day${x.value === 1 ? "" : "s"}`;
      return m === "volume_bw" ? `${fmtNum(x.value)}× bw` : m === "km" ? km2(x.value) : m === "minutes" ? fmtMinutes(x.value) : String(x.value);
    };
    const verifiedBoard = lb.kind === "maxes" || lb.kind === "week";
    el.innerHTML = r.rows.length ? r.rows.slice(0, 50).map((x, i) => `<li class="lb-row${x.me ? " is-me" : ""}">
        <span class="rank">${x.value > 0 || lb.kind === "maxes" ? i + 1 : "–"}</span>${avatar(x.member, "sm")}
        <span class="lb-name"><button type="button" class="who" data-member="${esc(x.member.id)}">${x.me ? "You" : esc(x.member.name)}</button>${x.member.level ? ` ${lvDot(x.member.level)}` : ""}${verifiedBoard ? `<span class="v-tick" title="Verified">${ICON.check}</span>` : ""}${x.sample ? ` <span class="pill pill-xs">Sample</span>` : ""}${lb.kind === "maxes" && x.gym && !lb.gym ? `<span class="lb-gym small muted">${esc(x.gym)}</span>` : ""}</span>
        <span class="lb-val">${x.noWeight && x.me ? `<button type="button" class="link-btn" data-open-profile>Add bodyweight</button>` : esc(fmt(x))}</span></li>`).join("")
      : `<li class="empty"><h3>No one here yet</h3><p class="muted small">${lb.kind === "maxes" ? "Results show up after a Test Day. Post one from the board: pick Test day as the focus." : lb.kind === "week" ? "Train with someone, tag them, and ask them to confirm." : "Log a workout to get on the board."}</p>${lb.kind === "maxes" ? `<button type="button" class="btn btn-secondary btn-sm" data-post-testday>Post a Test Day</button>` : ""}</li>`;
    const mine = r.rows.find((x) => x.me);
    if (signedIn() && !mine && r.rows.length) el.insertAdjacentHTML("beforeend", `<li class="lb-row lb-note small muted">${lb.kind === "maxes" ? "You're not on this board yet. Go to a Test Day to get a verified result." : lb.kind === "week" ? "None of your workouts this week are confirmed yet." : "You're not on this board yet."}</li>`);
  }
  $("#lbKind").addEventListener("click", (e) => { const b = e.target.closest("[data-kind]"); if (b) { lb.kind = b.dataset.kind; drawBoards(); } });
  $("#lbMetric").addEventListener("click", (e) => { const b = e.target.closest("[data-metric]"); if (!b) return; if (lb.kind === "maxes") lb.event = b.dataset.metric; else lb.metric = b.dataset.metric; drawBoards(); });
  $("#lbFilter").addEventListener("click", (e) => { const b = e.target.closest("[data-sex]"); if (b) { lb.sex = b.dataset.sex; drawBoards(); } });
  $("#lbGym").addEventListener("change", (e) => { lb.gym = e.target.value; drawBoards(); });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-post-testday]")) ctx.openPost(null, { testDay: true }); });

  function drawChallenges() {
    const el = $("#chList");
    const list = challengeProgress(prog.items || [], today());
    const month = new Date(today() + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
    $("#chHead").textContent = `${month} challenges`;
    const fmt = (c, v) => c.metric === "volume" ? mass(v) : c.metric === "km" ? km2(v) : c.metric === "minutes" ? fmtMinutes(v) : `${v}`;
    el.innerHTML = list.map((c) => `<li class="card ch-card${c.done ? " is-done" : ""}">
      <div class="ch-top"><div><h3 class="h3">${esc(c.name)}</h3><p class="small muted">${esc(c.blurb)}</p></div>${c.done ? `<span class="pill pill-ok">✓ Done</span>` : `<span class="small muted">${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"} left</span>`}</div>
      <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.pct}" aria-label="${esc(c.name)}: ${c.pct}%"><span style="width:${c.pct}%"></span></div>
      <p class="small"><b>${esc(fmt(c, c.value))}</b> <span class="muted">of ${esc(fmt(c, c.goal))} · ${c.pct}%</span></p></li>`).join("");
    $("#chSignedOut").hidden = signedIn();
  }

  /* ════════════ card actions (feed, progress, member sheet, workout sheet) ════════════ */
  const findW = (id) => feed.items.find((w) => w.id === id) || (prog.items || []).find((w) => w.id === id) || (open.w && open.w.id === id ? open.w : null) || extraItems.get(id);
  const extraItems = new Map();
  async function onWorkoutClick(e) {
    const who = e.target.closest("[data-member]"); if (who) { closeSheet("workoutSheet"); return openMember(who.dataset.member); }
    if (e.target.closest("[data-open-profile]")) return openProfile();
    const b = e.target.closest("[data-wact]"); if (!b) return;
    const id = b.closest("[data-wid]")?.dataset.wid, w = findW(id); if (!w) return;
    const act = b.dataset.wact;
    if (act === "open") return openWorkout(w);
    if (act === "focus") return $("#wcText").focus();
    if (!signedIn()) return openSignin(act === "spot" ? "Sign in to spot this workout." : "");
    if (act === "confirm") {
      b.disabled = true;
      try { await api.confirmWorkout(w.id); toast(`Confirmed. ${w.author.name}'s workout now counts as verified.`); await refreshAll(); if ($("#workoutSheet").open) openWorkout(findW(w.id) || w); }
      catch (err) { toast(err.reason || err.message); b.disabled = false; }
      return;
    }
    if (act === "report") return openReportFor([["workout", w.id, "This workout"], ["user", w.author.id, `The member, ${w.author.name}`]]);
    if (act === "delete") {
      if (!(await confirmBox("Delete this workout?", "It comes off your log, your charts and the feed. Stats it raised stay as they are.", "Delete"))) return;
      try { await api.deleteWorkout(w.id); toast("Workout deleted."); closeSheet("workoutSheet"); await refreshAll(); } catch (err) { toast(err.reason || err.message); }
      return;
    }
    if (act === "spot") {
      const on = !w.spotted;
      b.disabled = true;
      try {
        const r = await api.spot(w.id, on);
        for (const x of [feed.items, prog.items || [], [open.w], [...extraItems.values()]].flat()) if (x && x.id === w.id) { x.spotted = r.spotted; x.spots = r.spots; }
        document.querySelectorAll(`[data-wid="${CSS.escape(w.id)}"] [data-wact="spot"]`).forEach((btn) => {
          btn.classList.toggle("is-on", r.spotted); btn.setAttribute("aria-pressed", String(r.spotted));
          btn.querySelector("span").textContent = r.spotted ? "Spotted" : "Spot"; btn.querySelector(".n").textContent = r.spots || "";
        });
      } catch (err) { toast(err.reason || err.message); }
      finally { b.disabled = false; }
    }
  }
  ["#feedList", "#youList", "#workoutBody", "#memberTrain", "#lbList"].forEach((s) => $(s).addEventListener("click", onWorkoutClick));

  /* ── one workout + comments ── */
  const open = { w: null };
  async function openWorkout(w) {
    open.w = w;
    $("#workoutBody").innerHTML = `<ul class="cards">${card(w, { full: true })}</ul><div class="comments"><h3 class="h3">Comments</h3><ul class="c-list" id="wcList"><li class="muted small">Loading…</li></ul></div>`;
    $("#wcForm").hidden = !signedIn(); $("#wcSignedOut").hidden = signedIn();
    $("#wcText").value = ""; $("#wcError").textContent = "";
    openSheet("workoutSheet");
    await drawComments();
  }
  async function drawComments() {
    const w = open.w; if (!w) return;
    try {
      const { comments } = await api.comments(w.id);
      $("#wcList").innerHTML = comments.length ? comments.map((c) => `<li class="c-item" data-cid="${esc(c.id)}">${avatar(c.author, "sm")}
        <div><p class="c-meta"><button type="button" class="who" data-member="${esc(c.author.id)}">${c.mine ? "You" : esc(c.author.name)}</button> <span class="muted small">${esc(ago(c.created_at))}</span></p><p class="c-body">${esc(c.body)}</p></div>
        <div class="c-acts">${c.can_delete ? `<button type="button" class="link-btn" data-cact="delete">Delete</button>` : ""}${!c.mine && signedIn() ? `<button type="button" class="link-btn" data-cact="report">Report</button>` : ""}</div></li>`).join("")
        : `<li class="muted small">No comments yet.${signedIn() && !w.mine ? " Say something nice." : ""}</li>`;
      const n = comments.length;
      for (const x of [feed.items, prog.items || [], [...extraItems.values()]].flat()) if (x && x.id === w.id) x.comments = n;
      document.querySelectorAll(`[data-wid="${CSS.escape(w.id)}"] [data-wact="open"] .n, [data-wid="${CSS.escape(w.id)}"] [data-wact="focus"] .n`).forEach((el) => { el.textContent = n || ""; });
    } catch (err) { $("#wcList").innerHTML = `<li class="form-error">${esc(err.reason || err.message)}</li>`; }
  }
  $("#workoutBody").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cact]"); if (!b) return;
    const cid = b.closest("[data-cid]").dataset.cid;
    if (b.dataset.cact === "report") return openReportFor([["comment", cid, "This comment"]]);
    if (!(await confirmBox("Delete this comment?", "It comes off the workout for everyone.", "Delete"))) return;
    try { await api.deleteComment(cid); await drawComments(); } catch (err) { toast(err.reason || err.message); }
  });
  $("#wcForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#wcSend"); btn.disabled = true; $("#wcError").textContent = "";
    try { await api.comment(open.w.id, $("#wcText").value); $("#wcText").value = ""; await drawComments(); }
    catch (err) { $("#wcError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ log a workout ════════════ */
  const log = { lifts: [], cardio: [], day: "", feel: null, vis: "connections", with: [] };
  $("#lgAddLift").innerHTML = `<option value="">+ Add an exercise</option>` + LIFTS.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
  $("#lgAddCardio").innerHTML = `<option value="">+ Add cardio</option>` + CARDIO.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
  function drawLogBlocks() {
    const u = unit();
    $("#lgLifts").innerHTML = log.lifts.map((l, i) => {
      const ex = exerciseById(l.ex);
      return `<div class="ex-block" data-li="${i}">
        <div class="ex-head"><b>${esc(ex.name)}</b><button type="button" class="icon-btn" data-lact="rm" aria-label="Remove ${esc(ex.name)}">✕</button></div>
        <div class="set-grid" role="group" aria-label="${esc(ex.name)} sets">
          <span class="sg-h">Set</span><span class="sg-h">Reps</span><span class="sg-h">${ex.bodyweight ? `Added ${u}` : u}</span><span></span>
          ${l.sets.map((s, j) => `<span class="sg-n">${j + 1}</span>
            <input class="field" data-si="${j}" data-k="reps" type="number" inputmode="numeric" min="1" max="100" value="${esc(s.reps)}" aria-label="Set ${j + 1} reps">
            <input class="field" data-si="${j}" data-k="w" type="number" inputmode="decimal" min="0" step="any" value="${esc(s.w)}" placeholder="${ex.bodyweight ? "0" : ""}" aria-label="Set ${j + 1} weight in ${u}">
            <button type="button" class="icon-btn" data-lact="rmset" data-si="${j}" aria-label="Remove set ${j + 1}" ${l.sets.length < 2 ? "disabled" : ""}>−</button>`).join("")}
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-lact="addset">+ Add set</button>
      </div>`;
    }).join("");
    $("#lgCardio").innerHTML = log.cardio.map((c, i) => {
      const ex = exerciseById(c.ex);
      return `<div class="ex-block" data-ci="${i}">
        <div class="ex-head"><b>${esc(ex.name)}</b><button type="button" class="icon-btn" data-cact2="rm" aria-label="Remove ${esc(ex.name)}">✕</button></div>
        <div class="two-col">
          ${ex.distance ? `<div class="field-group"><label class="label small-label" for="cd-${i}">Distance (${dist()})</label><input class="field" id="cd-${i}" data-k="d" type="number" inputmode="decimal" min="0" step="any" value="${esc(c.d)}"></div>` : ""}
          <div class="field-group"><label class="label small-label" for="ct-${i}">Time (mm:ss or h:mm:ss)</label><input class="field" id="ct-${i}" data-k="t" inputmode="numeric" placeholder="25:30" value="${esc(c.t)}"></div>
        </div>
      </div>`;
    }).join("");
    $("#lgLiftsEmpty").hidden = log.lifts.length > 0; $("#lgCardioEmpty").hidden = log.cardio.length > 0;
  }
  // a new exercise starts from your last numbers for it, so logging is a few taps
  function lastSetsFor(ex) {
    for (const w of prog.items || []) { const l = w.lifts.find((x) => x.ex === ex); if (l) return l.sets.map((s) => ({ reps: s.reps, w: s.kg ? round1(fromKg(s.kg, unit())) : "" })); }
    return [{ reps: 5, w: "" }, { reps: 5, w: "" }, { reps: 5, w: "" }];
  }
  $("#lgAddLift").addEventListener("change", (e) => { if (!e.target.value) return; log.lifts.push({ ex: e.target.value, sets: lastSetsFor(e.target.value) }); e.target.value = ""; drawLogBlocks(); });
  $("#lgAddCardio").addEventListener("change", (e) => { if (!e.target.value) return; log.cardio.push({ ex: e.target.value, d: "", t: "" }); e.target.value = ""; drawLogBlocks(); });
  $("#lgLifts").addEventListener("input", (e) => {
    const i = e.target.closest("[data-li]")?.dataset.li, j = e.target.dataset.si; if (i == null || j == null) return;
    log.lifts[i].sets[j][e.target.dataset.k] = e.target.value;
  });
  $("#lgLifts").addEventListener("click", (e) => {
    const b = e.target.closest("[data-lact]"); if (!b) return;
    const i = +b.closest("[data-li]").dataset.li, l = log.lifts[i];
    if (b.dataset.lact === "rm") log.lifts.splice(i, 1);
    if (b.dataset.lact === "addset") { if (l.sets.length >= WLIMITS.sets) return; l.sets.push({ ...l.sets[l.sets.length - 1] }); }
    if (b.dataset.lact === "rmset") l.sets.splice(+b.dataset.si, 1);
    drawLogBlocks();
  });
  $("#lgCardio").addEventListener("input", (e) => { const i = e.target.closest("[data-ci]")?.dataset.ci; if (i != null) log.cardio[i][e.target.dataset.k] = e.target.value; });
  $("#lgCardio").addEventListener("click", (e) => { const b = e.target.closest("[data-cact2]"); if (b) { log.cardio.splice(+b.closest("[data-ci]").dataset.ci, 1); drawLogBlocks(); } });

  function drawLogDays() {
    const t = today();
    $("#lgDays").innerHTML = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(t, -i), dt = new Date(d + "T12:00:00Z");
      const top = i === 0 ? "Today" : i === 1 ? "Yday" : dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      return `<button type="button" class="chip" role="radio" data-day="${d}" aria-checked="${d === log.day}" aria-pressed="${d === log.day}"><small>${top}</small>${dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</button>`;
    }).join("");
  }
  $("#lgDays").addEventListener("click", (e) => { const c = e.target.closest("[data-day]"); if (c) { log.day = c.dataset.day; drawLogDays(); } });
  $("#lgFeel").innerHTML = FEELS.map((f, i) => `<button type="button" class="chip" role="radio" data-feel="${i + 1}" aria-pressed="false" aria-checked="false">${f}</button>`).join("");
  $("#lgFeel").addEventListener("click", (e) => { const c = e.target.closest("[data-feel]"); if (!c) return; log.feel = log.feel === +c.dataset.feel ? null : +c.dataset.feel; paintFeel(); });
  const paintFeel = () => $("#lgFeel").querySelectorAll("[data-feel]").forEach((c) => { const on = +c.dataset.feel === log.feel; c.setAttribute("aria-pressed", on); c.setAttribute("aria-checked", on); });
  $("#lgVis").innerHTML = VISIBILITY.map((v) => `<button type="button" class="chip" role="radio" data-vis="${v.id}" aria-pressed="false" aria-checked="false">${v.name}</button>`).join("");
  const paintVis = () => {
    $("#lgVis").querySelectorAll("[data-vis]").forEach((c) => { const on = c.dataset.vis === log.vis; c.setAttribute("aria-pressed", on); c.setAttribute("aria-checked", on); });
    $("#lgVisHint").textContent = VISIBILITY.find((v) => v.id === log.vis).blurb + ".";
  };
  $("#lgVis").addEventListener("click", (e) => { const c = e.target.closest("[data-vis]"); if (c) { log.vis = c.dataset.vis; paintVis(); } });
  $("#lgWith").addEventListener("click", (e) => {
    const c = e.target.closest("[data-with]"); if (!c) return;
    const id = c.dataset.with;
    log.with = log.with.includes(id) ? log.with.filter((x) => x !== id) : [...log.with, id].slice(0, WLIMITS.with);
    $("#lgWith").querySelectorAll("[data-with]").forEach((x) => x.setAttribute("aria-pressed", String(log.with.includes(x.dataset.with))));
  });

  async function openLog() {
    if (!signedIn()) return openSignin("Sign in to log a workout.");
    closeSheet("createSheet");
    Object.assign(log, { lifts: [], cardio: [], day: today(), feel: null, with: [], vis: log.vis || "connections" });
    $("#lgTitle").value = ""; $("#lgMinutes").value = ""; $("#lgNotes").value = ""; $("#lgError").textContent = "";
    $("#lgGym").value = (prog.items || []).find((w) => w.gym)?.gym || "";
    drawLogBlocks(); drawLogDays(); paintFeel(); paintVis();
    $("#lgWith").innerHTML = `<span class="small muted">Loading…</span>`;
    openSheet("logSheet");
    try {
      const c = await api.connections();
      $("#lgWith").innerHTML = c.connected.length ? c.connected.map((m) => `<button type="button" class="chip" data-with="${esc(m.id)}" aria-pressed="false">${esc(m.name)}</button>`).join("")
        : `<span class="small muted">Connect with people you train with to tag them. It shows on both your profiles.</span>`;
    } catch (_e) { $("#lgWith").innerHTML = ""; }
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-log]")) openLog(); });
  $("#logForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = unit(), err = $("#lgError"); err.textContent = "";
    const cardio = [];
    for (const c of log.cardio) {
      const sec = parseDuration(c.t); const ex = exerciseById(c.ex);
      if (!sec) { err.textContent = `${ex.name}: add the time like 25:30.`; return; }
      const d = c.d === "" ? 0 : Number(c.d);
      cardio.push({ ex: c.ex, sec, km: dist() === "mi" ? d * KM_PER_MI : d });
    }
    const body = {
      title: $("#lgTitle").value, done_on: log.day, duration_min: $("#lgMinutes").value === "" ? null : Number($("#lgMinutes").value),
      gym: $("#lgGym").value, notes: $("#lgNotes").value, feel: log.feel, visibility: log.vis, with: log.with,
      lifts: log.lifts.map((l) => ({ ex: l.ex, sets: l.sets.filter((s) => s.reps !== "" || s.w !== "").map((s) => ({ reps: Number(s.reps), kg: s.w === "" ? 0 : round1(toKg(s.w, u)) })) })),
      cardio,
    };
    const btn = $("#lgSubmit"); btn.disabled = true;
    try {
      const r = await api.logWorkout(body);
      closeSheet("logSheet");
      const raised = Object.keys(r.stats || {});
      if (r.me) ctx.setMe(r.me);
      toast(r.prs.length ? `New PR: ${prLabel(r.prs[0], u)}${r.prs.length > 1 ? ` (+${r.prs.length - 1} more)` : ""}.` : raised.length ? `Saved. Your ${raised.join(", ")} stat${raised.length > 1 ? "s were" : " was"} updated.` : "Workout saved.");
      feed.scope = feed.scope === "connections" ? "connections" : feed.scope;
      await refreshAll();
      if (location.hash !== "#you" && location.hash !== "#feed" && location.hash !== "") location.hash = "#feed";
    } catch (e2) { err.textContent = e2.reason || e2.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ progress ════════════ */
  const prog = { items: null, metric: "volume", lift: "" };
  async function loadProgress() {
    if (!signedIn()) { prog.items = []; return; }
    try { prog.items = (await api.progress()).workouts; } catch (_e) { prog.items = prog.items || []; }
  }
  function tiles() {
    const all = prog.items, wk = weeks(all, today(), 1)[0], st = streak(all, today());
    const month = today().slice(0, 7), m = all.filter((w) => w.done_on.slice(0, 7) === month);
    const prsMonth = m.reduce((n, w) => n + w.prs.length, 0);
    const t = [["This week", `${wk.count} workout${wk.count === 1 ? "" : "s"}`, fmtMinutes(wk.minutes)], ["Streak", `${st} week${st === 1 ? "" : "s"}`, st ? "Keep it going" : "Log one this week"],
      ["This month", `${m.length} workout${m.length === 1 ? "" : "s"}`, mass(m.reduce((n, w) => n + summarize(w).volume, 0)) + " lifted"], ["PRs this month", String(prsMonth), prsMonth ? "New bests" : "Beat a best to set one"]];
    $("#youTiles").innerHTML = t.map(([k, v, s]) => `<div class="tile"><p class="tile-k">${k}</p><p class="tile-v">${esc(v)}</p><p class="tile-s">${esc(s)}</p></div>`).join("");
  }

  /* charts: one series each, the accent colour, a hover/focus readout, and a table of the same numbers */
  const tip = (wrap) => {
    let t = wrap.querySelector(".chart-tip");
    if (!t) { t = document.createElement("div"); t.className = "chart-tip"; t.setAttribute("role", "status"); wrap.append(t); }
    return t;
  };
  function wireTips(wrap) {
    const show = (el) => {
      const t = tip(wrap); t.innerHTML = el.dataset.tip; t.classList.add("is-on");
      const r = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
      const x = Math.min(Math.max(r.left + r.width / 2 - w.left, 70), w.width - 70);
      t.style.left = x + "px"; t.style.top = Math.max(0, r.top - w.top - 8) + "px";
      wrap.querySelectorAll(".is-hot").forEach((h) => h.classList.remove("is-hot"));
      wrap.querySelectorAll(`[data-k="${el.dataset.k}"]`).forEach((h) => h.classList.add("is-hot"));
    };
    const hide = () => { tip(wrap).classList.remove("is-on"); wrap.querySelectorAll(".is-hot").forEach((h) => h.classList.remove("is-hot")); };
    wrap.onpointerover = (e) => { const el = e.target.closest("[data-tip]"); if (el) show(el); };
    wrap.onpointerleave = hide;
    wrap.onfocusin = (e) => { const el = e.target.closest("[data-tip]"); if (el) show(el); };
    wrap.onfocusout = hide;
  }
  const nice = (max) => { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
  const short = (ymd) => new Date(ymd + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const METRICS = { volume: ["Lifted", (v) => mass(v), (v) => round1(fromKg(v, unit()))], minutes: ["Time", (v) => fmtMinutes(v), (v) => v], km: ["Distance", (v) => km2(v), (v) => (dist() === "mi" ? v / KM_PER_MI : v)], count: ["Workouts", (v) => String(v), (v) => v] };

  function weekChart() {
    const data = weeks(prog.items, today(), 12), [label, fmt, conv] = METRICS[prog.metric];
    const vals = data.map((d) => conv(d[prog.metric]));
    const W = Math.max(300, $("#wkChart").clientWidth || 640), H = 220, L = 44, R = 8, T = 14, B = 26, top = nice(Math.max(...vals)), bw = (W - L - R) / data.length;
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const grid = [0, 0.5, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(top * f)}" y2="${y(top * f)}"/><text class="axis" x="${L - 6}" y="${y(top * f) + 4}" text-anchor="end">${fmtNum(round1(top * f))}</text>`).join("");
    const bars = data.map((d, i) => {
      const v = vals[i], x = L + i * bw + 1, w = bw - 2, h = Math.max(0, (H - T - B) - (y(v) - T)), yy = y(v), r = Math.min(4, w / 2, h);
      const path = h > 0 ? `M${x},${H - B} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + w - r} Q${x + w},${yy} ${x + w},${yy + r} V${H - B} Z` : "";
      const tipText = `<b>Week of ${short(d.start)}</b>${esc(fmt(d[prog.metric]))}`;
      return `${path ? `<path class="bar${i === data.length - 1 ? " now" : ""}" data-k="w${i}" d="${path}"/>` : ""}
        <rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" data-k="w${i}" data-tip="${esc(tipText)}" tabindex="0" aria-label="Week of ${short(d.start)}: ${esc(fmt(d[prog.metric]))}"/>
        ${(W < 520 ? (data.length - 1 - i) % 3 === 0 : i % 2 === (data.length - 1) % 2) ? `<text class="axis" x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${i === data.length - 1 ? "This wk" : short(d.start)}</text>` : ""}`;
    }).join("");
    $("#wkChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} per week, last 12 weeks">${grid}<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${bars}</svg>`;
    wireTips($("#wkChart"));
    $("#wkTable").innerHTML = `<thead><tr><th>Week of</th><th>${label}</th></tr></thead><tbody>${data.map((d) => `<tr><td>${short(d.start)}</td><td>${esc(fmt(d[prog.metric]))}</td></tr>`).join("")}</tbody>`;
    chipRow($("#wkMetric"), Object.entries(METRICS).map(([k, v]) => [k, v[0]]), prog.metric, "data-m");
  }
  $("#wkMetric").addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) { prog.metric = b.dataset.m; weekChart(); } });

  function liftChart() {
    const have = bestLifts(prog.items).map((b) => b.ex);
    const sel = $("#liftPick");
    if (!have.length) { $("#liftCard").hidden = true; return; }
    $("#liftCard").hidden = false;
    if (!have.includes(prog.lift)) prog.lift = have.includes("squat") ? "squat" : have.includes("bench") ? "bench" : have[0];
    sel.innerHTML = have.map((ex) => `<option value="${ex}" ${ex === prog.lift ? "selected" : ""}>${esc(exerciseById(ex).name)}</option>`).join("");
    const pts = liftSeries(prog.items, prog.lift).map((p) => ({ ...p, v: round1(fromKg(p.value, unit())) }));
    const W = Math.max(300, $("#liftChart").clientWidth || 640), H = 220, L = 44, R = 14, T = 22, B = 26;
    const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
    const pad = Math.max(2.5, (hi - lo) * 0.15), y0 = Math.max(0, Math.floor((lo - pad) / 5) * 5), y1 = Math.ceil((hi + pad) / 5) * 5;
    const d0 = pts[0].done_on, span = Math.max(1, daysBetween(d0, pts[pts.length - 1].done_on));
    const x = (p) => pts.length === 1 ? (L + W - R) / 2 : L + (W - L - R) * (daysBetween(d0, p.done_on) / span);
    const y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
    const grid = [y0, (y0 + y1) / 2, y1].map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtNum(round1(v))}</text>`).join("");
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
    const best = pts.reduce((a, b) => (b.v >= a.v ? b : a));
    const dots = pts.map((p, i) => `<circle class="pt${p === best ? " best" : ""}" data-k="p${i}" cx="${x(p)}" cy="${y(p.v)}" r="4.5"/>
      <circle class="hit" cx="${x(p)}" cy="${y(p.v)}" r="13" data-k="p${i}" data-tip="${esc(`<b>${short(p.done_on)}</b>${fmtNum(p.v)} ${unit()} est. max`)}" tabindex="0" aria-label="${short(p.done_on)}: ${fmtNum(p.v)} ${unit()}"/>`).join("");
    const xl = [pts[0], pts[pts.length - 1]].filter((p, i, a) => i === 0 || p !== a[0]).map((p, i) => `<text class="axis" x="${x(p)}" y="${H - 8}" text-anchor="${pts.length === 1 ? "middle" : i ? "end" : "start"}">${short(p.done_on)}</text>`).join("");
    const label = `<text class="direct" x="${Math.min(x(best), W - R - 4)}" y="${y(best.v) - 12}" text-anchor="${x(best) > W - 90 ? "end" : "middle"}">Best ${fmtNum(best.v)}</text>`;
    $("#liftChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(exerciseById(prog.lift).name)} estimated max over time">${grid}<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>${pts.length > 1 ? `<path class="line" d="${line}"/>` : ""}${dots}${label}${xl}</svg>`;
    wireTips($("#liftChart"));
    $("#liftTable").innerHTML = `<thead><tr><th>Day</th><th>Est. max (${unit()})</th></tr></thead><tbody>${pts.slice().reverse().map((p) => `<tr><td>${short(p.done_on)}</td><td>${fmtNum(p.v)}</td></tr>`).join("")}</tbody>`;
    $("#liftNote").textContent = `Estimated one-rep max from your best set each workout (sets of 12 reps or fewer).`;
  }
  $("#liftPick").addEventListener("change", (e) => { prog.lift = e.target.value; liftChart(); });

  function calendar() {
    const ds = days(prog.items, today(), 12);
    const step = (m) => (m <= 0 ? 0 : m < 30 ? 1 : m < 60 ? 2 : m < 90 ? 3 : 4);
    $("#calGrid").innerHTML = ds.map((d) => `<span class="cal-cell s${d.future ? "x" : step(d.minutes)}" data-k="${d.ymd}" ${d.future ? "" : `data-tip="${esc(`<b>${short(d.ymd)}</b>${d.count ? `${d.count} workout${d.count > 1 ? "s" : ""} · ${fmtMinutes(d.minutes)}` : "Rest day"}`)}" tabindex="0" aria-label="${short(d.ymd)}: ${d.count ? fmtMinutes(d.minutes) : "rest"}"`}></span>`).join("");
    wireTips($("#calWrap"));
    const trained = ds.filter((d) => d.count).length;
    $("#calNote").textContent = `${trained} training day${trained === 1 ? "" : "s"} in the last 12 weeks.`;
  }

  function bests() {
    const b = bestLifts(prog.items);
    $("#bestList").innerHTML = b.length ? b.slice(0, 8).map((x) => `<div><span class="k">${esc(exerciseById(x.ex).name)}</span><span class="v">${esc(mass(x.value))} <span class="muted small">${short(x.done_on)}</span></span></div>`).join("")
      : `<p class="muted small">Log a lift to see your bests here.</p>`;
    const recent = prog.items.flatMap((w) => w.prs.map((p) => ({ p, d: w.done_on }))).slice(0, 6);
    $("#prList").innerHTML = recent.length ? recent.map(({ p, d }) => `<li><span class="pr-pill">${ICON.trophy}<b>PR</b> ${esc(prLabel(p, unit()))}</span><span class="muted small">${esc(dayLabel(d))}</span></li>`).join("")
      : `<li class="muted small">Beat a previous best and it shows up here.</li>`;
  }

  function drawYou() {
    const ins = signedIn();
    $("#youSignedOut").hidden = ins; $("#youIn").hidden = !ins;
    const m = me();
    $("#youName").textContent = ins && m ? m.name : "Your progress";
    const l = m && m.level && levelById(m.level);
    $("#youBadges").innerHTML = ins ? `${l ? `<span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>` : `<span class="pill">Level not set</span>`}${m && m.role === "moderator" ? `<span class="pill pill-brand">Moderator</span>` : ""}` : "";
    if (!ins || !prog.items) return;
    $("#demoFill").hidden = LIVE || prog.items.filter((w) => !w.sample).length >= 6 || prog.items.some((w) => w.sample);
    tiles(); weekChart(); liftChart(); calendar(); bests();
    $("#youList").innerHTML = prog.items.length ? prog.items.slice(0, 20).map((w) => card(w)).join("")
      : emptyBox("No workouts yet", "Log your first one. Your charts fill in as you go.", `<button type="button" class="btn btn-brand" data-log>+ Log a workout</button>`);
  }

  $("#demoFillBtn").addEventListener("click", async () => { await api.demoHistory(); toast("Sample history added. It's marked Sample."); await refreshAll(); });

  // charts are drawn at their real width (so text stays readable); redraw when that changes
  let rsz = 0, lastW = 0;
  window.addEventListener("resize", () => { clearTimeout(rsz); rsz = setTimeout(() => { const w = $("#wkChart").clientWidth; if (w && w !== lastW && !$("#youIn").hidden && prog.items) { lastW = w; weekChart(); liftChart(); } }, 150); });

  /* ════════════ member sheet: their recent workouts ════════════ */
  async function memberExtra(id, m) {
    const box = $("#memberTrain"); if (!box) return;
    box.innerHTML = "";
    let r; try { r = await api.memberWorkouts(id); } catch (_e) { return; }
    r.workouts.forEach((w) => extraItems.set(w.id, w));
    const b = bestLifts(r.workouts).slice(0, 4);
    const wk = weeks(r.workouts, today(), 4).reduce((n, w) => n + w.count, 0);
    box.innerHTML = r.workouts.length ? `
      <div class="field-group"><span class="label small-label">Training</span><p class="small">${wk} workout${wk === 1 ? "" : "s"} in the last 4 weeks${m.connection === "connected" || m.connection === "self" ? "" : " (shared with everyone)"}.</p></div>
      ${b.length ? `<div class="stat-list">${b.map((x) => `<div><span class="k">${esc(exerciseById(x.ex).name)} <span class="muted">est. max</span></span><span class="v">${esc(mass(x.value))}</span></div>`).join("")}</div>` : ""}
      <ul class="cards">${r.workouts.slice(0, 3).map((w) => card(w)).join("")}</ul>`
      : `<p class="small muted">No workouts you can see yet.</p>`;
  }

  /* ════════════ messages ════════════ */
  const msg = { with: null, timer: 0, last: "" };
  async function drawInbox() {
    const wrap = $("#inboxWrap");
    if (!signedIn()) { wrap.hidden = true; return 0; }
    let r; try { r = await api.inbox(); } catch (_e) { return 0; }
    wrap.hidden = false;
    $("#inboxList").innerHTML = r.threads.length ? r.threads.map((t) => `<li class="card inbox-row${t.unread ? " is-unread" : ""}"><button type="button" class="inbox-btn" data-msg="${esc(t.member.id)}">
        <span class="avatar">${esc(initials(t.member.name))}${lvDot(t.member.level)}</span>
        <span class="inbox-mid"><b>${esc(t.member.name)}</b><span class="small muted clamp1">${t.last.mine ? "You: " : ""}${esc(t.last.body)}</span></span>
        <span class="inbox-end"><span class="small muted">${esc(ago(t.last.at))}</span>${t.unread ? `<span class="tab-count">${t.unread}</span>` : ""}</span></button></li>`).join("")
      : `<li class="empty"><p class="muted small">No messages yet. Open a connection and tap Message.</p></li>`;
    return r.unread;
  }
  async function openThread(id) {
    if (!signedIn()) return openSignin();
    msg.with = id; msg.last = "";
    $("#msgName").textContent = "…"; $("#msgList").innerHTML = `<li class="muted small">Loading…</li>`; $("#msgError").textContent = ""; $("#msgText").value = "";
    closeSheet("memberSheet");
    openSheet("msgSheet");
    await drawThread();
    clearInterval(msg.timer);
    if (LIVE) msg.timer = setInterval(() => { if ($("#msgSheet").open) drawThread(); else clearInterval(msg.timer); }, 5000);
    $("#msgText").focus();
  }
  async function drawThread() {
    let r; try { r = await api.thread(msg.with); } catch (err) { $("#msgList").innerHTML = `<li class="form-error">${esc(err.reason || err.message)}</li>`; return; }
    $("#msgName").textContent = r.member ? r.member.name : "Message";
    const key = r.messages.map((m) => m.id).join(",");
    if (key !== msg.last) {
      msg.last = key;
      const list = $("#msgList");
      list.innerHTML = r.messages.length ? r.messages.map((m) => `<li class="bubble${m.mine ? " mine" : ""}" data-mid="${esc(m.id)}"><p>${esc(m.body)}</p><span class="small muted">${esc(ago(m.at))}${m.mine ? "" : ` · <button type="button" class="link-btn" data-report-msg>Report</button>`}</span></li>`).join("")
        : `<li class="muted small">Say hi. Keep plans inside the gym until you've met.</li>`;
      list.scrollTop = list.scrollHeight;
    }
    $("#msgForm").hidden = !r.connected; $("#msgClosed").hidden = r.connected;
    ctx.refreshCounts();
  }
  $("#msgList").addEventListener("click", (e) => { const b = e.target.closest("[data-report-msg]"); if (b) openReportFor([["message", b.closest("[data-mid]").dataset.mid, "This message"], ["user", msg.with, "The sender"]]); });
  $("#msgForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#msgSend"); btn.disabled = true; $("#msgError").textContent = "";
    try { await api.send(msg.with, $("#msgText").value); $("#msgText").value = ""; await drawThread(); }
    catch (err) { $("#msgError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; $("#msgText").focus(); }
  });
  $("#msgText").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#msgForm").requestSubmit(); } });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-msg]"); if (b) openThread(b.dataset.msg); });
  document.addEventListener("spotme:messages", () => { if ($("#msgSheet").open) drawThread(); else ctx.refreshCounts(); if (location.hash === "#partners") drawInbox(); });

  /* ════════════ moderator queue ════════════ */
  async function drawModFlags() {
    let r; try { r = await api.modFlags(); } catch (_e) { $("#modFlagsWrap").hidden = true; return; }
    r.workouts.forEach((w) => extraItems.set(w.id, w));
    const EV = Object.fromEntries(TEST_EVENTS.map((e) => [e.id, e.name]));
    $("#modFlagsWrap").hidden = !(r.workouts.length + r.results.length);
    $("#modFlags").innerHTML = [
      ...r.workouts.map((w) => `<li class="card mod-card" data-flag="workout" data-fid="${esc(w.id)}"><div class="s-top"><span class="pill pill-brand">Workout</span><span class="grow"></span><span class="small muted">${esc(dayLabel(w.done_on))}</span></div>
        <p class="s-focus">${esc(w.title)} · <button type="button" class="who" data-member="${esc(w.author.id)}">${esc(w.author.name)}</button></p>
        <p class="small">${(w.flags || []).map((f) => esc(flagLabel(f, unit()))).join("; ")}.</p>${exList(w, 4)}
        <div class="row"><button type="button" class="btn btn-primary btn-sm" data-clear="1">Looks real: count it</button><button type="button" class="btn btn-secondary btn-sm" data-clear="0">Keep it off the boards</button></div></li>`),
      ...r.results.map((x) => `<li class="card mod-card" data-flag="result" data-fid="${esc(x.id)}"><div class="s-top"><span class="pill pill-brand">Test Day result</span><span class="grow"></span><span class="small muted">${esc(x.gym)}</span></div>
        <p class="s-focus"><button type="button" class="who" data-member="${esc(x.member.id)}">${esc(x.member.name)}</button>: ${esc(EV[x.event])} ${esc(x.event === "mile" ? fmtMile(x.value) : mass(x.value))} at ${esc(mass(x.bodyweight_kg))} bodyweight</p>
        <p class="small muted">Witnessed by ${esc(x.confirmed_by.name)}. Far past elite for that bodyweight: a typo, or something to double-check.</p>
        <div class="row"><button type="button" class="btn btn-primary btn-sm" data-clear="1">Looks real: count it</button><button type="button" class="btn btn-secondary btn-sm" data-clear="0">Don't count it</button></div></li>`),
    ].join("");
  }
  $("#modFlags").addEventListener("click", async (e) => {
    const who = e.target.closest("[data-member]"); if (who) return openMember(who.dataset.member);
    const b = e.target.closest("[data-clear]"); if (!b) return;
    const li = b.closest("[data-fid]"); b.disabled = true;
    try { await api.modClear(li.dataset.flag, li.dataset.fid, b.dataset.clear === "1"); toast(b.dataset.clear === "1" ? "Cleared: it counts." : "Kept off the boards."); await drawModFlags(); }
    catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });
  async function drawMod() {
    const el = $("#modList");
    const isMod = me() && me().role === "moderator";
    $("#modNo").hidden = isMod; el.hidden = !isMod; $("#modReportsHead").hidden = !isMod;
    if (!isMod) { $("#modFlagsWrap").hidden = true; return; }
    drawModFlags();
    el.innerHTML = `<li class="muted small">Loading…</li>`;
    let r; try { r = await api.modReports(); } catch (err) { el.innerHTML = `<li class="form-error">${esc(err.reason || err.message)}</li>`; return; }
    const KIND = { session: "Session", user: "Member", lifter: "Member", workout: "Workout", comment: "Comment", message: "Message" };
    el.innerHTML = r.reports.length ? r.reports.map((x) => {
      const s = x.subject;
      const canHide = ["session", "workout", "comment"].includes(x.kind) && s && !s.hidden;
      return `<li class="card mod-card" data-rid="${esc(x.id)}">
        <div class="s-top"><span class="pill pill-brand">${esc(KIND[x.kind] || x.kind)}</span><span class="pill">${esc(x.reason)}</span>${x.count > 1 ? `<span class="pill">${x.count} reports</span>` : ""}${s && s.hidden ? `<span class="pill">Hidden</span>` : ""}<span class="grow"></span><span class="small muted">${esc(ago(x.at))}</span></div>
        ${s ? `<p class="s-focus">${esc(s.label)}</p>${s.body ? `<p class="quote">“${esc(s.body)}”</p>` : ""}<p class="small muted">By <button type="button" class="who" data-member="${esc(s.member.id)}">${esc(s.member.name)}</button> · reported by ${esc(x.reporter.name)}</p>` : `<p class="muted">The reported item has been deleted.</p>`}
        ${x.text ? `<p class="small">Reporter said: ${esc(x.text)}</p>` : ""}
        <div class="field-group"><label class="label small-label" for="note-${esc(x.id)}">Outcome note <span class="muted">(kept with the report)</span></label><input class="field" id="note-${esc(x.id)}" maxlength="200" data-note></div>
        <div class="row">
          <button type="button" class="btn btn-secondary btn-sm" data-mod="dismiss">Dismiss</button>
          ${canHide ? `<button type="button" class="btn btn-primary btn-sm" data-mod="hide">Hide it</button>` : ""}
          ${s ? `<button type="button" class="btn btn-ghost btn-sm" data-mod="ban">Ban ${esc(s.member.name)}</button>` : ""}
        </div></li>`;
    }).join("") : `<li class="empty"><h3>All clear</h3><p class="muted small">No open reports.</p></li>`;
  }
  $("#modList").addEventListener("click", async (e) => {
    const who = e.target.closest("[data-member]"); if (who) return openMember(who.dataset.member);
    const b = e.target.closest("[data-mod]"); if (!b) return;
    const li = b.closest("[data-rid]"), act = b.dataset.mod, note = li.querySelector("[data-note]").value;
    if (act === "ban" && !(await confirmBox("Ban this member?", "They can still read, but can't post sessions, join, log public workouts, comment or message. You can undo it in the database (lifters.banned_at).", "Ban"))) return;
    b.disabled = true;
    try {
      await api.modResolve(li.dataset.rid, { outcome: act === "dismiss" ? "dismissed" : "actioned", hide: act === "hide", ban: act === "ban", note });
      toast(act === "dismiss" ? "Dismissed." : act === "hide" ? "Hidden from everyone." : "Member banned."); await drawMod();
    } catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });

  /* ════════════ Test Day results (in My sessions) ════════════ */
  async function drawTestDays() {
    const wrap = $("#testDaysWrap");
    if (!signedIn()) { wrap.hidden = true; return; }
    let r; try { r = await api.testDays(); } catch (_e) { wrap.hidden = true; return; }
    wrap.hidden = !r.testDays.length;
    const u = unit(), EV = Object.fromEntries(TEST_EVENTS.map((e) => [e.id, e.name]));
    const val = (x) => (x.event === "mile" ? fmtMile(x.value) : mass(x.value, u));
    const STATUS = { pending: ["Waiting for a witness", ""], confirmed: ["Confirmed", "pill-ok"], flagged: ["With a moderator", ""], rejected: ["Not counted", ""] };
    $("#testDays").innerHTML = r.testDays.map((t) => `<li class="card td-card" data-td="${esc(t.id)}">
      <div class="s-top"><span class="pill pill-brand">Test Day</span>${t.sample ? `<span class="pill">Sample</span>` : ""}<span class="grow"></span><span class="small muted">${esc(whenLabel(t.date, t.start_min))}</span></div>
      <p class="s-focus">${esc(t.gym)} · hosted by ${t.mine ? "you" : esc(t.host.name)}</p>
      ${t.attendees.map((a) => {
        const rs = t.results.filter((x) => x.lifter_id === a.id);
        return `<div class="td-person"><p class="td-name">${lvDot(a.level)}<b>${a.me ? "You" : esc(a.name)}</b></p>
          ${rs.length ? `<ul class="td-results">${rs.map((x) => `<li data-rid="${esc(x.id)}"><span>${esc(EV[x.event])} <b>${esc(val(x))}</b> <span class="muted small">@ ${esc(mass(x.bodyweight_kg, u))} bw</span></span>
            <span class="td-st"><span class="pill ${STATUS[x.status][1]}">${STATUS[x.status][0]}${x.confirmed_by && x.status === "confirmed" ? ` · ${esc(x.confirmed_by.name)}` : ""}</span>
            ${x.can_confirm ? `<button type="button" class="btn btn-primary btn-sm" data-tdact="confirm">I saw it</button>` : ""}${x.can_remove ? `<button type="button" class="icon-btn" data-tdact="remove" aria-label="Remove">✕</button>` : ""}</span></li>`).join("")}</ul>`
            : `<p class="small muted">No results yet.</p>`}</div>`;
      }).join("")}
      ${t.mine ? `<form class="td-form" data-tdform novalidate>
        <p class="label">Add a result</p>
        <div class="td-grid">
          <label><span class="small-label">Who</span><select class="field" name="lifter">${t.attendees.map((a) => `<option value="${esc(a.id)}">${a.me ? "You" : esc(a.name)}</option>`).join("")}</select></label>
          <label><span class="small-label">Event</span><select class="field" name="event">${TEST_EVENTS.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join("")}</select></label>
          <label><span class="small-label" data-vlabel>Best single (${u})</span><input class="field" name="value" inputmode="decimal" autocomplete="off"></label>
          <label><span class="small-label">Weigh-in (${u})</span><input class="field" name="bw" type="number" inputmode="decimal" step="any"></label>
        </div>
        <p class="form-error" data-tderr role="alert"></p>
        <button type="submit" class="btn btn-brand btn-sm">Add result</button>
        <p class="small muted">You can't confirm results you enter: another attendee does. Your own results need someone else too.</p>
      </form>` : ""}
    </li>`).join("");
  }
  $("#testDays").addEventListener("change", (e) => {
    if (e.target.name !== "event") return;
    const f = e.target.closest("form"); f.querySelector("[data-vlabel]").textContent = e.target.value === "mile" ? "Time (m:ss)" : `Best single (${unit()})`;
    f.querySelector("[name=value]").placeholder = e.target.value === "mile" ? "6:45" : "";
  });
  $("#testDays").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, err = f.querySelector("[data-tderr]"), u = unit(); err.textContent = "";
    const event = f.event.value, raw = f.value.value.trim();
    const value = event === "mile" ? parseMile(raw) : raw === "" ? NaN : round1(toKg(raw, u));
    if (event === "mile" && !value) { err.textContent = "Write the mile like 6:45."; return; }
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      await api.recordResult(f.closest("[data-td]").dataset.td, { lifter_id: f.lifter.value, event, value, bodyweight_kg: f.bw.value === "" ? NaN : round1(toKg(f.bw.value, u)) });
      toast(LIVE ? "Result added. Another attendee needs to confirm it." : "Result added. A sample attendee will confirm it in a moment.");
      await drawTestDays();
    } catch (e2) { err.textContent = e2.reason || e2.message; btn.disabled = false; }
  });
  $("#testDays").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-tdact]"); if (!b) return;
    const id = b.closest("[data-rid]").dataset.rid;
    b.disabled = true;
    try {
      if (b.dataset.tdact === "confirm") { const r = await api.confirmResult(id); toast(r.status === "flagged" ? "Confirmed. It's far past elite, so a moderator takes a look before it counts." : "Confirmed. It counts on Verified maxes."); }
      else { await api.removeResult(id); toast("Removed."); }
      await drawTestDays(); ctx.refreshCounts();
    } catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });
  document.addEventListener("spotme:results", () => { if (location.hash === "#sessions") drawTestDays(); });

  /* ════════════ the + button: log or post ════════════ */
  function openCreate() { if (!signedIn()) return openSignin(); openSheet("createSheet"); }
  $("#createSheet").addEventListener("click", (e) => {
    if (e.target.closest("[data-create-log]")) { closeSheet("createSheet"); openLog(); }
    if (e.target.closest("[data-create-post]")) { closeSheet("createSheet"); ctx.openPost(); }
  });

  async function refreshAll() {
    await loadProgress();
    if (location.hash === "#you") drawYou();
    if (feedVisible()) { drawWeek(); if (feed.tab === "feed") await drawFeed(); else if (feed.tab === "boards") drawBoards(); else drawChallenges(); }
  }
  const feedVisible = () => !$("#view-feed").hidden;

  async function show(view) {
    if (view === "feed") {
      drawWeek();
      if (feed.tab === "feed") drawFeed(); else if (feed.tab === "boards") drawBoards(); else drawChallenges();
      if (signedIn() && !prog.items) { await loadProgress(); drawWeek(); if (feed.tab === "challenges") drawChallenges(); }
    }
    if (view === "you") { drawYou(); if (signedIn()) { await loadProgress(); drawYou(); } }
    if (view === "mod") drawMod();
  }
  async function onSignChange() { prog.items = null; feed.items = []; if (!signedIn() && feed.scope !== "all") feed.scope = "all"; await loadProgress(); }

  return { show, openLog, openCreate, memberExtra, drawInbox, onSignChange, refreshAll, drawTestDays };
}
