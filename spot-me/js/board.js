/* Spot Me: the board, My sessions, and every sheet (post/edit, sign in, level, report, calendar).
   Data comes from js/api.js (live or demo); the rules from js/levels.js. Everything typed by members
   reaches the page as text (esc / textContent), never as markup. */

import { LEVELS, FOCUS, LIMITS, OPEN_TO, TEST_DAY, levelById, isNear, fmtTime, whenLabel, upcoming, matches, nearLevels, openCounts, ymdIn, canJoinOpenTo } from "./levels.js";
import { SEXES, STANDARDS, assess, parseMile, fmtMile, toKg, fromKg, round1, bodyFatLabel } from "./standards.js";
import { api, LIVE, arrive, signIn, signOut, signedIn, viewerTz } from "./api.js";
import { initTrain } from "./train.js";
import { initOnline } from "./online.js";
import { initReviews } from "./reviews.js";

{
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();

  const state = { sessions: [], me: null, filter: { levels: [], sex: "" }, query: "", loading: true, editing: null };

  /* ── toast ── */
  let toastTimer = 0;
  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("is-on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("is-on"), 3200); };

  /* ── dialogs ── */
  const openSheet = (id) => { const d = document.getElementById(id); if (!d.open) d.showModal(); return d; };
  const closeSheet = (id) => { const d = document.getElementById(id); if (d.open) d.close(); };
  document.querySelectorAll("dialog.sheet").forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
  });
  const confirmBox = (title, body, yes) => new Promise((res) => {
    const d = $("#confirmSheet");
    $("#confirmTitle").textContent = title; $("#confirmBody").textContent = body; $("#confirmYes").textContent = yes;
    d.returnValue = ""; d.showModal();
    d.addEventListener("close", () => res(d.returnValue === "yes"), { once: true });
  });

  /* ════════════ shared pieces: level picker + estimator ════════════ */
  function levelPicker(el, name) {
    el.innerHTML = LEVELS.map((l) => `
      <label class="level-opt"><input type="radio" name="${name}" value="${l.id}">
        <span class="name"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        <span class="blurb">${esc(l.blurb)}</span></label>`).join("");
    return {
      get: () => (el.querySelector("input:checked") || {}).value || "",
      set: (v) => el.querySelectorAll("input").forEach((i) => { i.checked = i.value === v; }),
    };
  }
  /* ════════════ barbell header ════════════ */
  function drawBarbell() {
    const svg = $("#barbell");
    if (!svg) return;
    const counts = openCounts(state.sessions);
    // heaviest plate sits closest to the collar, like a real loaded bar: red, blue, yellow, green
    const order = ["elite", "advanced", "intermediate", "beginner"];
    const H = { elite: 130, advanced: 118, intermediate: 104, beginner: 90 };
    const W = 30, gap = 3, cy = 75;
    const plate = (id, x) => {
      const h = H[id], l = levelById(id), on = state.filter.levels.includes(id);
      return `<g class="plate${on ? " is-on" : ""}" data-level="${id}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${l.name}: ${counts[id]} open">
        <rect x="${x}" y="${cy - h / 2}" width="${W}" height="${h}" rx="5" class="lv-fill-${id}"/>
        <text x="${x + W / 2}" y="${cy}" class="lv-ink-${id}">${counts[id]}</text></g>`;
    };
    let left = "", right = "";
    order.forEach((id, i) => {
      left += plate(id, 222 - (i + 1) * (W + gap));
      right += plate(id, 538 + i * (W + gap) + gap);
    });
    svg.innerHTML = `
      <rect class="bar" x="230" y="${cy - 5}" width="300" height="10" rx="3"/>
      <rect class="sleeve" x="20" y="${cy - 9}" width="210" height="18" rx="4"/>
      <rect class="sleeve" x="530" y="${cy - 9}" width="210" height="18" rx="4"/>
      <rect class="collar" x="222" y="${cy - 16}" width="10" height="32" rx="2"/>
      <rect class="collar" x="528" y="${cy - 16}" width="10" height="32" rx="2"/>
      ${left}${right}`;
    svg.classList.toggle("has-pick", state.filter.levels.length > 0);
    const total = state.sessions.length;
    $("#barbellCaption").textContent = total ? "Open sessions by level · tap a plate" : "No open sessions yet · post the first one";
  }
  $("#barbell")?.addEventListener("click", (e) => { const g = e.target.closest(".plate"); if (g) setFilter(g.dataset.level); });
  $("#barbell")?.addEventListener("keydown", (e) => { const g = e.target.closest(".plate"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });

  /* ════════════ filter chips + search ════════════ */
  // Levels combine (Intermediate + Advanced); Women only / Men only is one choice, on top of any levels.
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function drawChips() {
    const counts = Object.fromEntries(LEVELS.map((l) => [l.id, state.sessions.filter((s) => s.level === l.id).length]));
    const myLevel = state.me && state.me.level;
    const f = state.filter, near = myLevel && sameSet(f.levels, nearLevels(myLevel));
    const chips = [
      `<button type="button" class="chip" data-f="all" aria-pressed="${!f.levels.length}">All levels <span class="count">${state.sessions.length}</span></button>`,
      `<button type="button" class="chip" data-f="near" aria-pressed="${!!near}" title="${myLevel ? "Your level and one either side" : "Set your level first"}">Near my level${myLevel ? ` <span class="dot ${myLevel}" aria-hidden="true"></span>` : ""}</button>`,
      ...LEVELS.map((l) => `<button type="button" class="chip" data-f="${l.id}" aria-pressed="${f.levels.includes(l.id)}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name} <span class="count">${counts[l.id]}</span></button>`),
      `<span class="chip-sep" aria-hidden="true"></span>`,
      ...OPEN_TO.filter((o) => o.sex).map((o) => `<button type="button" class="chip" data-f="${o.id}" aria-pressed="${f.sex === o.id}">${o.name}</button>`),
      ...(f.levels.length || f.sex ? [`<button type="button" class="link-btn small chip-clear" data-f="clear">Clear</button>`] : []),
    ];
    $("#chips").innerHTML = chips.join("");
  }
  function setFilter(id) {
    const f = state.filter, myLevel = state.me && state.me.level;
    if (id === "near") {
      if (!myLevel) {
        toast(state.me ? "Set your level first, then Near my level shows sessions one step either side." : "Sign in and set your level to use Near my level.");
        if (state.me) openProfile(); else openSignin();
        return;
      }
      const n = nearLevels(myLevel);
      f.levels = sameSet(f.levels, n) ? [] : n;
    } else if (id === "all") f.levels = [];
    else if (id === "clear") { f.levels = []; f.sex = ""; }
    else if (id === "women" || id === "men") f.sex = f.sex === id ? "" : id;
    else if (levelById(id)) f.levels = f.levels.includes(id) ? f.levels.filter((x) => x !== id) : [...f.levels, id];
    state.showN = PAGE; drawChips(); drawBarbell(); drawCards();
  }
  $("#chips").addEventListener("click", (e) => { const c = e.target.closest("[data-f]"); if (c) setFilter(c.dataset.f); });
  $("#search").addEventListener("input", (e) => { state.query = e.target.value; drawCards(); });
  state.gym = ""; state.when = "any";
  const PAGE = 6; state.showN = PAGE;
  $("#cards").addEventListener("click", (e) => { if (e.target.closest("[data-more-cards]")) { state.showN += PAGE; drawCards(); } });
  $("#gymPick").addEventListener("change", (e) => { state.gym = e.target.value; drawCards(); });
  $("#whenPick").addEventListener("change", (e) => { state.when = e.target.value; drawCards(); });
  function drawGyms() {
    const gyms = [...new Set(upcoming(state.sessions).map((s) => s.gym))].sort((a, b) => a.localeCompare(b));
    if (state.gym && !gyms.includes(state.gym)) gyms.unshift(state.gym);
    $("#gymPick").innerHTML = `<option value="">Any gym</option>` + gyms.map((g) => `<option${g === state.gym ? " selected" : ""}>${esc(g)}</option>`).join("");
  }
  function whenOk(s) {
    if (state.when === "any") return true;
    const now = new Date(), today = ymdIn(now, s.tz), tomorrow = ymdIn(new Date(now.getTime() + 864e5), s.tz);
    if (state.when === "today") return s.date === today;
    if (state.when === "tonight") return s.date === today && s.start_min >= 17 * 60;
    if (state.when === "tomorrow") return s.date === tomorrow;
    return s.date <= ymdIn(new Date(now.getTime() + 7 * 864e5), s.tz);
  }
  function filterSummary() {
    const f = state.filter, myLevel = state.me && state.me.level;
    const names = LEVELS.filter((l) => f.levels.includes(l.id)).map((l) => l.name);
    const lv = !names.length ? "All levels" : myLevel && sameSet(f.levels, nearLevels(myLevel)) ? "Near my level" : names.length > 2 ? `${names.length} levels` : names.join(", ");
    const who = (OPEN_TO.find((o) => o.id === f.sex && o.sex) || {}).name;
    const q = state.query.trim();
    $("#filterSummary").textContent = [lv, who || "Anyone", q ? `“${q.slice(0, 18)}”` : ""].filter(Boolean).join(" · ");
  }
  /* the feed's one-line summary: who's open tonight (or soonest), and where */
  function drawTonight() {
    const el = $("#tonightHead"); if (!el) return;
    const meId = state.me && state.me.id;
    const open = upcoming(state.sessions).filter((s) => !s.mine && s.partners.length < s.partners_wanted && (!meId || s.host.id !== meId));
    const now = new Date();
    const today = open.filter((s) => s.date === ymdIn(now, s.tz));
    const pool = today.length ? today : open;
    const hosts = new Set(pool.map((s) => s.host.id)).size;
    if (!pool.length) { el.textContent = "No one's posted yet"; $("#tonightSub").textContent = "Post when you're lifting and people at your level can join."; return; }
    const byGym = {}; pool.forEach((s) => { byGym[s.gym] = (byGym[s.gym] || 0) + 1; });
    const gym = Object.entries(byGym).sort((a, b) => b[1] - a[1])[0][0];
    const mins = pool.map((s) => s.start_min), lo = Math.min(...mins), hi = Math.max(...mins);
    const short = (m) => `${(Math.floor(m / 60) % 12) || 12}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""}`, half = (m) => (m >= 720 ? "PM" : "AM");
    const span = lo === hi ? `${short(lo)} ${half(lo)}` : half(lo) === half(hi) ? `${short(lo)}–${short(hi)} ${half(hi)}` : `${short(lo)} ${half(lo)}–${short(hi)} ${half(hi)}`;
    el.textContent = `${hosts} lifter${hosts === 1 ? "" : "s"} open ${today.length ? "today" : "this week"}`;
    const more = Object.keys(byGym).length - 1;
    $("#tonightSub").textContent = [gym + (more > 0 ? ` +${more} more` : ""), today.length ? span : ""].filter(Boolean).join(" · ");
  }

  /* ════════════ cards ════════════ */
  const pin = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  /* the Partners list: one compact row per open session, led by the host */
  function personCard(s) {
    if (s.mine || s.joined) return card(s);
    const l = levelById(s.level);
    const n = s.partners.length, full = n >= s.partners_wanted;
    const group = OPEN_TO.find((o) => o.id === s.open_to);
    const shut = !full && state.me && !canJoinOpenTo(s.open_to, state.me.sex);
    const left = s.partners_wanted - n;
    const tags = `${s.focus === TEST_DAY ? `<span class="pill pill-xs pill-brand">Test Day</span>` : ""}${s.open_to && s.open_to !== "everyone" ? `<span class="pill pill-xs pill-brand">${esc(group.name)}</span>` : ""}${s.sample ? `<span class="pill pill-xs">Sample</span>` : ""}`;
    return `<li class="card p-card" data-id="${esc(s.id)}">
      <button type="button" class="avatar p-av" data-member="${esc(s.host.id)}" aria-label="${esc(s.host.name)}: see profile">${esc(initials(s.host.name))}<span class="dot ${l.id}" aria-hidden="true"></span></button>
      <div class="p-body">
        <p class="p-name"><button type="button" class="who" data-member="${esc(s.host.id)}">${esc(s.host.name)}</button><span class="p-lv lv-${l.id}"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${l.name}</span></p>
        <p class="p-what">${esc(s.focus)} · ${esc(s.gym)}</p>
        <p class="p-when"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg><time datetime="${esc(s.starts_at)}">${esc(whenLabel(s.date, s.start_min))}</time> · ${full ? "full" : `${left} left`}${tags}</p>
        ${s.note ? `<p class="p-note clamp1">${esc(s.note)}</p>` : ""}
      </div>
      <div class="p-side">
        <button type="button" class="btn btn-sm p-join" data-act="join" ${full || shut ? "disabled aria-disabled=\"true\"" : ""}>${full ? "Full" : shut ? esc(group.name) : "Spot me"}</button>
        <button type="button" class="icon-btn p-report" data-act="report" aria-label="Report this session or host">Report</button>
      </div>
    </li>`;
  }
  function card(s) {
    const l = levelById(s.level);
    const n = s.partners.length, full = n >= s.partners_wanted;
    const slots = s.partners.map((p) => `<button type="button" class="avatar" data-member="${esc(p.id)}" title="${esc(p.name)}" aria-label="${esc(p.name)}: see profile">${esc(initials(p.name))}${p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : ""}</button>`).join("") +
      Array.from({ length: Math.max(0, s.partners_wanted - n) }, () => `<span class="avatar open-slot" aria-hidden="true">+</span>`).join("");
    const names = n ? s.partners.map((p) => esc(p.name)).join(", ") : "No one yet";
    let actions;
    if (s.mine) {
      actions = `<button type="button" class="btn btn-primary" data-act="edit">Edit</button>
        <button type="button" class="btn btn-secondary" data-act="delete">Delete</button>
        <button type="button" class="btn btn-ghost" data-act="cal">Add to calendar</button>`;
    } else if (s.joined) {
      actions = `<button type="button" class="btn btn-secondary" data-act="leave">Leave session</button>
        <button type="button" class="btn btn-ghost" data-act="cal">Add to calendar</button>`;
    } else {
      const group = OPEN_TO.find((o) => o.id === s.open_to);
      const shut = !full && state.me && !canJoinOpenTo(s.open_to, state.me.sex);
      actions = `<button type="button" class="btn btn-primary" data-act="join" ${full || shut ? "disabled aria-disabled=\"true\"" : ""}>${full ? "Full" : shut ? group.name : "Spot me"}</button>`;
    }
    return `<li class="card s-card${s.mine ? " is-mine" : ""}" data-id="${esc(s.id)}">
      <div class="s-top">
        <span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        ${s.mine ? `<span class="pill">Your session</span>` : s.joined ? `<span class="pill pill-ok">Joined</span>` : ""}
        ${s.focus === TEST_DAY ? `<span class="pill pill-brand">Test Day · verified results</span>` : ""}
        ${s.open_to && s.open_to !== "everyone" ? `<span class="pill pill-brand">${esc((OPEN_TO.find((o) => o.id === s.open_to) || {}).name)}</span>` : ""}
        ${s.sample ? `<span class="pill">Sample</span>` : ""}
        ${s.mine ? "" : `<button type="button" class="icon-btn" data-act="report" aria-label="Report this session or host">Report</button>`}
      </div>
      <p class="s-when"><time datetime="${esc(s.starts_at)}">${esc(whenLabel(s.date, s.start_min))}</time></p>
      <div class="s-what">
        <p class="s-focus">${esc(s.focus)}</p>
        <p class="s-gym">${pin}<span>${esc(s.gym)}</span></p>
      </div>
      <p class="s-host">Hosted by <b>${s.mine ? "you" : `<button type="button" class="who" data-member="${esc(s.host.id)}">${esc(s.host.name)}</button>`}</b></p>
      ${s.note ? `<p class="s-note">${esc(s.note)}</p>` : ""}
      <div class="s-partners">
        <div class="avatars"><span class="sr-only">Partners: ${names}.</span>${slots}</div>
        <span class="fill${full ? " is-full" : ""}" aria-label="${n} of ${s.partners_wanted} partners">${n}/${s.partners_wanted}</span>
      </div>
      <div class="s-actions">${actions}</div>
    </li>`;
  }
  function drawCards() {
    const list = upcoming(state.sessions);
    drawGyms(); filterSummary(); drawTonight();
    const shown = list.filter((s) => matches(s, state.filter, state.query, state.me && state.me.level) && (!state.gym || s.gym === state.gym) && whenOk(s));
    const el = $("#cards");
    if (state.loading) { el.innerHTML = `<li class="empty"><p class="muted">Loading sessions…</p></li>`; return; }
    const hosts = new Set(shown.map((s) => s.host.id)).size;
    $("#boardCount").textContent = `${hosts} lifter${hosts === 1 ? "" : "s"}`;
    if (!shown.length) {
      const filtered = state.filter.levels.length || state.filter.sex || state.query.trim() || state.gym || state.when !== "any";
      el.innerHTML = `<li class="empty"><h3>${filtered ? "Nothing matches yet" : "No sessions posted yet"}</h3>
        <p class="muted small">${filtered ? "Try another gym, time or level. Or post the session you're looking for and people will find you." : "Post when and where you're lifting and people at your level can join."}</p>
        <button type="button" class="btn btn-brand" data-act="post">+ Post a session</button></li>`;
      return;
    }
    // a short list: the first few, then "Show more" (the filters narrow it further)
    el.innerHTML = shown.slice(0, state.showN).map(personCard).join("")
      + (shown.length > state.showN ? `<li class="feed-more"><button type="button" class="btn btn-secondary btn-sm" data-more-cards>Show ${Math.min(PAGE, shown.length - state.showN)} more</button></li>` : "");
  }
  function drawMine() {
    const ins = signedIn();
    $("#mineSignedOut").hidden = ins; $("#mineSignedIn").hidden = !ins;
    if (!ins) return;
    const mine = upcoming(state.sessions).filter((s) => s.mine || s.joined);
    $("#mineCards").innerHTML = mine.length ? mine.map(card).join("") :
      `<li class="empty"><h3>Nothing booked yet</h3><p class="muted small">Join a session from the board, or post your own.</p><a class="btn btn-primary" href="#partners">Find a partner</a></li>`;
    $("#feedBox").hidden = !LIVE;
    train.drawTestDays();
  }

  /* ════════════ actions on cards ════════════ */
  const byId = (id) => state.sessions.find((s) => s.id === id);
  async function onCardClick(e) {
    const who = e.target.closest("[data-member]"); if (who) return openMember(who.dataset.member);
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act;
    if (act === "post") return openPost();
    const s = byId(b.closest("[data-id]")?.dataset.id); if (!s) return;
    if (act === "cal") return openCal(s);
    if (!signedIn()) return openSignin(act === "join" ? "Sign in to join this session." : "");
    if (act === "edit") return openPost(s);
    if (act === "report") return openReport(s);
    b.disabled = true;
    try {
      if (act === "join") {
        if (state.me && state.me.level && !isNear(state.me.level, s.level) &&
          !(await confirmBox("Different level", `This session is tagged ${levelById(s.level).name}, more than one step from your level. Join anyway?`, "Join anyway"))) return;
        await api.join(s.id); toast(`You're in. ${s.host.name} has been told.`);
      } else if (act === "leave") {
        if (!(await confirmBox("Leave this session?", `${s.host.name} will be told you can't make it.`, "Leave"))) return;
        await api.leave(s.id); toast("You've left the session.");
      } else if (act === "delete") {
        if (!(await confirmBox("Delete your session?", s.partners.length ? "Everyone who joined will be told it's off." : "It comes off the board straight away.", "Delete"))) return;
        await api.remove(s.id); toast("Session deleted.");
      }
      await load();
    } catch (err) { toast(err.reason || err.message); }
    finally { b.disabled = false; }
  }
  $("#cards").addEventListener("click", onCardClick);
  $("#mineCards").addEventListener("click", onCardClick);

  /* ════════════ post / edit sheet ════════════ */
  const postLevel = levelPicker($("#postLevels"), "plevel");
  const post = { day: "", partners: 1, focus: "", openTo: "everyone" };
  function drawStatsHint() {
    const a = assess({ ...(state.me && state.me.stats), sex: state.me && state.me.sex });
    $("#postStatsHint").innerHTML = a.overall
      ? `<span>From your stats: <b>${levelById(a.overall).name}</b></span><button type="button" class="btn btn-secondary btn-sm" data-use-stats>Use it</button>`
      : `<span class="muted">Not sure of your level? Add your stats and we'll work it out from real-world standards.</span><button type="button" class="btn btn-secondary btn-sm" data-add-stats>Add stats</button>`;
  }
  $("#postStatsHint").addEventListener("click", (e) => {
    if (e.target.closest("[data-use-stats]")) postLevel.set(assess({ ...state.me.stats, sex: state.me.sex }).overall);
    if (e.target.closest("[data-add-stats]")) { closeSheet("postSheet"); openProfile(); }
  });
  $("#pOpenTo").innerHTML = OPEN_TO.map((o) => `<button type="button" class="chip" role="radio" data-open="${o.id}" aria-pressed="false" aria-checked="false">${o.name}</button>`).join("");
  const setOpenTo = (v) => {
    post.openTo = v;
    $("#pOpenTo").querySelectorAll(".chip").forEach((c) => { const on = c.dataset.open === v; c.setAttribute("aria-pressed", on); c.setAttribute("aria-checked", on); });
    const o = OPEN_TO.find((x) => x.id === v);
    $("#pOpenToHint").textContent = o.sex ? `Only members whose profile says ${o.sex === "female" ? "Women" : "Men"} can join.` : "";
  };
  $("#pOpenTo").addEventListener("click", (e) => { const c = e.target.closest("[data-open]"); if (c) setOpenTo(c.dataset.open); });
  function drawDays(selected) {
    const now = new Date();
    const days = Array.from({ length: 14 }, (_, i) => new Date(now.getTime() + i * 864e5));
    $("#pDays").innerHTML = days.map((d, i) => {
      const ymd = ymdIn(d, viewerTz);
      const top = i === 0 ? "Today" : i === 1 ? "Tmrw" : d.toLocaleDateString("en-US", { weekday: "short" });
      return `<button type="button" class="chip" role="radio" data-day="${ymd}" aria-checked="${ymd === selected}" aria-pressed="${ymd === selected}"><small>${top}</small>${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</button>`;
    }).join("");
    // a date outside the strip (editing a session far ahead) still shows as picked
    if (selected && !days.some((d) => ymdIn(d, viewerTz) === selected)) {
      $("#pDays").insertAdjacentHTML("afterbegin", `<button type="button" class="chip" role="radio" data-day="${selected}" aria-checked="true" aria-pressed="true"><small>Set</small>${esc(selected.slice(5))}</button>`);
    }
    post.day = selected;
    drawTimes();
  }
  function drawTimes(keep) {
    const sel = $("#pTime"), prev = keep ?? Number(sel.value);
    const nowMin = post.day === ymdIn(new Date(), viewerTz) ? (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })() : -1;
    const opts = [];
    for (let m = 4 * 60; m <= 23 * 60 + 45; m += 15) if (m > nowMin + 10) opts.push(m);
    sel.innerHTML = opts.length ? opts.map((m) => `<option value="${m}">${fmtTime(m)}</option>`).join("") : `<option value="">No times left today</option>`;
    if (opts.includes(prev)) sel.value = String(prev);
    else if (opts.includes(18 * 60)) sel.value = String(18 * 60);
  }
  $("#pDays").addEventListener("click", (e) => {
    const c = e.target.closest("[data-day]"); if (!c) return;
    $("#pDays").querySelectorAll("[data-day]").forEach((x) => { const on = x === c; x.setAttribute("aria-checked", on); x.setAttribute("aria-pressed", on); });
    post.day = c.dataset.day; drawTimes();
  });
  const drawPartnerStepper = () => {
    const opts = post.focus === TEST_DAY ? [2, 4, 8, 12] : [1, 2, 3, 4];
    $("#pPartners").innerHTML = opts.map((n) => `<button type="button" role="radio" data-n="${n}" aria-pressed="false" aria-checked="false" aria-label="${n} partner${n > 1 ? "s" : ""}">${n}</button>`).join("");
    if (!opts.includes(post.partners)) post.partners = opts.reduce((a, b) => (Math.abs(b - post.partners) < Math.abs(a - post.partners) ? b : a));
  };
  drawPartnerStepper();
  const setPartners = (n) => { post.partners = n; $("#pPartners").querySelectorAll("button").forEach((b) => { const on = +b.dataset.n === n; b.setAttribute("aria-pressed", on); b.setAttribute("aria-checked", on); }); };
  $("#pPartners").addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) setPartners(+b.dataset.n); });
  $("#pFocus").innerHTML = FOCUS.map((f) => `<button type="button" class="chip" role="radio" data-focus="${esc(f)}" aria-pressed="false" aria-checked="false">${esc(f)}</button>`).join("");
  const setFocus = (f) => {
    post.focus = f; $("#pFocus").querySelectorAll(".chip").forEach((c) => { const on = c.dataset.focus === f; c.setAttribute("aria-pressed", on); c.setAttribute("aria-checked", on); });
    drawPartnerStepper(); setPartners(post.partners);
    $("#pFocusHint").textContent = f === TEST_DAY ? "A Test Day: weigh everyone in, then record each best single (and the mile) from My sessions once it starts. Another attendee confirms each result, and confirmed results go on the Verified maxes board." : "";
  };
  $("#pFocus").addEventListener("click", (e) => { const c = e.target.closest("[data-focus]"); if (c) setFocus(c.dataset.focus); });
  const noteCount = () => { const n = $("#pNote").value.length; const c = $("#pNoteCount"); c.textContent = `${n}/${LIMITS.note}`; c.classList.toggle("is-over", n > LIMITS.note); };
  $("#pNote").addEventListener("input", noteCount);

  function openPost(s, opts = {}) {
    if (!signedIn()) return openSignin("Sign in to post a session.");
    if (!s) {
      const open = upcoming(state.sessions).find((x) => x.mine);
      if (open) { toast("You have one open session. Edit it, or delete it to post a new one."); s = open; }
    }
    state.editing = s ? s.id : null;
    $("#postTitle").textContent = s ? "Edit your session" : "Post a session";
    $("#postSubmit").textContent = s ? "Save changes" : "Post session";
    $("#postIntro").textContent = s
      ? (s.partners.length ? `${s.partners.length} joined. They'll be told if the time or place changes.` : "Change anything until it starts.")
      : "One open session at a time. You can edit or delete it until it starts.";
    postLevel.set(s ? s.level : (state.me && state.me.level) || "");
    $("#pGym").value = s ? s.gym : "";
    drawDays(s ? s.date : ymdIn(new Date(), viewerTz));
    drawTimes(s ? s.start_min : undefined);
    post.partners = s ? s.partners_wanted : 1;
    setFocus(s ? s.focus : "");
    setPartners(s ? s.partners_wanted : post.partners);
    if (!s && opts.testDay) { setFocus(TEST_DAY); setPartners(8); }
    if (!s && opts.spotNow) {                // "Need a spotter" → a session starting as soon as the board allows
      $("#pGym").value = opts.spotNow.gym || "";
      drawDays(ymdIn(new Date(), viewerTz)); drawTimes(-1); $("#pTime").selectedIndex = 0;
      setPartners(1);
    }
    $("#pNote").value = s ? s.note : !s && opts.spotNow ? "Need a spotter now." : ""; noteCount();
    setOpenTo(s ? s.open_to || "everyone" : "everyone");
    drawStatsHint();
    $("#postError").textContent = "";
    openSheet("postSheet");
  }
  $("#postBtn").addEventListener("click", () => openPost());
  $("#postForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { level: postLevel.get(), gym: $("#pGym").value, date: post.day, start_min: Number($("#pTime").value), focus: post.focus, partners_wanted: post.partners, note: $("#pNote").value, open_to: post.openTo };
    const btn = $("#postSubmit"); btn.disabled = true; $("#postError").textContent = "";
    try {
      if (state.editing) await api.edit(state.editing, body); else await api.post(body);
      closeSheet("postSheet");
      toast(state.editing ? "Session updated." : "Posted. You'll get an email when someone joins.");
      await load();
    } catch (err) { $("#postError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ sign in ════════════ */
  function openSignin(why) {
    $("#signinIntro").textContent = (why ? why + " " : "") + (LIVE ? "We'll email you a one-tap sign-in link. No password." : "Demo: this signs you in straight away, and nothing is emailed.");
    $("#signinSubmit").textContent = LIVE ? "Email me a sign-in link" : "Sign in";
    $("#signinError").textContent = ""; $("#signinError").className = "form-error";
    openSheet("signinSheet");
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-signin]")) openSignin(); });
  $("#signinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#signinSubmit"); btn.disabled = true;
    try {
      const r = await signIn($("#sEmail").value, $("#sName").value);
      if (r.sent) { const m = $("#signinError"); m.className = "form-ok"; m.textContent = `Check your email: we sent a sign-in link to ${$("#sEmail").value.trim()}. Open it on this device.`; }
      else { closeSheet("signinSheet"); toast("Signed in. Add your stats to get your level."); await train.onSignChange(); await load(); route(); if (!state.me.level) openProfile(); }
    } catch (err) { $("#signinError").className = "form-error"; $("#signinError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ profile + stats ════════════ */
  const profLevel = levelPicker($("#profileLevels"), "prlevel");
  const prof = { sex: "", unit: "kg", touchedLevel: false };
  const sheet = $("#profileSheet");
  const seg = (el, items, get, set) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" role="radio" data-v="${v}" aria-pressed="false" aria-checked="false">${l}</button>`).join("");
    const paint = () => el.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === get(); b.setAttribute("aria-pressed", on); b.setAttribute("aria-checked", on); });
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { set(b.dataset.v === get() && el.id === "prSex" ? "" : b.dataset.v); paint(); readout(); } });
    return paint;
  };
  const paintSex = seg($("#prSex"), SEXES.map((x) => [x.id, x.name]), () => prof.sex, (v) => { prof.sex = v; });
  const paintUnit = seg($("#prUnit"), [["kg", "kg / cm"], ["lb", "lb / ft"]], () => prof.unit, (v) => { const st = readStats(); prof.unit = v; fillStats(st); });

  /** The form → metric stats (blank fields left out). */
  function readStats() {
    const out = { unit: prof.unit };
    sheet.querySelectorAll("[data-stat]").forEach((i) => {
      if (i.value === "") return;
      out[i.dataset.stat] = i.hasAttribute("data-mass") ? round1(toKg(i.value, prof.unit)) : Number(i.value);
    });
    if (prof.unit === "lb") {
      delete out.height_cm;
      const ft = Number($("#st-ft").value || 0), inch = Number($("#st-in").value || 0);
      if (ft || inch) out.height_cm = round1((ft * 12 + inch) * 2.54);
    }
    const mile = parseMile($("#st-mile").value);
    if (mile) out.mile = mile;
    return out;
  }
  /** Metric stats → the form, in the chosen unit. */
  function fillStats(st) {
    sheet.dataset.unit = prof.unit;
    sheet.querySelectorAll("[data-u]").forEach((e) => { e.textContent = prof.unit; });
    sheet.querySelectorAll("[data-stat]").forEach((i) => {
      const v = st[i.dataset.stat];
      i.value = v == null ? "" : i.hasAttribute("data-mass") ? round1(fromKg(v, prof.unit)) : v;
    });
    const totalIn = st.height_cm ? st.height_cm / 2.54 : 0;
    $("#st-ft").value = totalIn ? Math.floor(totalIn / 12) : ""; $("#st-in").value = totalIn ? round1(totalIn % 12) : "";
    $("#st-mile").value = st.mile ? fmtMile(st.mile) : "";
    paintUnit(); readout();
  }
  function readout() {
    const st = { ...readStats(), sex: prof.sex || undefined };
    const a = assess(st);
    const box = $("#prAssess");
    if (!prof.sex) { box.innerHTML = `<p class="assess-empty">Pick Men or Women above: the standards are different for each.</p>`; return; }
    if (!a.rows.length) { box.innerHTML = `<p class="assess-empty">Add your bodyweight and at least one lift, your mile time or your cardio to see where you stand.</p>`; return; }
    const ov = levelById(a.overall);
    box.innerHTML = `<div class="assess-head"><span class="h3">Your level from your stats</span><span class="badge ${ov.id}"><span class="dot ${ov.id}" aria-hidden="true"></span>${ov.name}</span></div>` +
      a.rows.map((r) => { const l = levelById(r.level); return `<div class="assess-row"><span>${esc(r.label)}${r.ratio != null ? ` <span class="muted">· ${r.ratio}× bodyweight</span>` : ""}</span><span class="lv"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>${r.next ? `<span class="sub">Next: ${esc(r.next)}</span>` : `<span class="sub">Top of the scale</span>`}</div>`; }).join("") +
      `<p class="assess-foot">Approximate standards for ${prof.sex === "female" ? "women" : "men"}, scaled to bodyweight. A starting point, not a ranking.${st.body_fat ? ` Body fat ${st.body_fat}%: ${esc(bodyFatLabel(st.body_fat, prof.sex))} on a general fitness chart (not scored).` : ""}</p>`;
    if (!prof.touchedLevel) profLevel.set(a.overall);
  }
  sheet.addEventListener("input", (e) => { if (e.target.closest(".stat-block")) readout(); });
  $("#profileLevels").addEventListener("change", () => { prof.touchedLevel = true; });

  function openProfile() {
    if (!signedIn()) return openSignin("Sign in to add your stats.");
    const me = state.me || {};
    $("#prName").value = me.name || "";
    prof.sex = me.sex || ""; prof.unit = (me.stats && me.stats.unit) || "kg"; prof.touchedLevel = !!me.level;
    paintSex(); fillStats(me.stats || {});
    profLevel.set(me.level || assess({ ...(me.stats || {}), sex: me.sex }).overall || "");
    $("#prContact").value = me.contact || "";
    $("#setEmail").checked = me.email_ok !== false;
    $("#setModRow").hidden = LIVE; $("#setMod").checked = me.role === "moderator";
    $("#profileError").textContent = "";
    openSheet("profileSheet");
  }
  $("#levelBtn").addEventListener("click", openProfile);
  $("#acctBtn").addEventListener("click", () => (signedIn() ? openProfile() : openSignin()));
  document.querySelectorAll("[data-post-new]").forEach((b) => b.addEventListener("click", () => openPost()));
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-profile-btn]")) openProfile(); });
  $("#profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("#st-mile").value.trim() && !parseMile($("#st-mile").value)) { $("#profileError").textContent = "Write your mile time like 8:30."; return; }
    try {
      const r = await api.saveProfile({ name: $("#prName").value, level: profLevel.get() || null, stats: { ...readStats(), sex: prof.sex || null }, contact: $("#prContact").value });
      state.me = r.me; closeSheet("profileSheet"); toast("Saved."); await load();
    } catch (err) { $("#profileError").textContent = err.reason || err.message; }
  });
  $("#signoutBtn").addEventListener("click", async () => { await signOut(); closeSheet("profileSheet"); state.filter = { levels: [], sex: "" }; toast("Signed out."); await train.onSignChange(); await load(); });
  $("#setEmail").addEventListener("change", async (e) => {
    try { const r = await api.saveSettings({ email_ok: e.target.checked }); state.me = { ...state.me, ...r.me }; toast(e.target.checked ? "Emails on." : "Emails off. Sign-in links still arrive."); }
    catch (err) { e.target.checked = !e.target.checked; toast(err.reason || err.message); }
  });
  $("#setMod").addEventListener("change", async (e) => {
    try { const r = await api.demoModerator(e.target.checked); state.me = r.me; drawAll(); toast(e.target.checked ? "Moderator view on. See the Moderate tab." : "Moderator view off."); if (e.target.checked) { closeSheet("profileSheet"); location.hash = "#mod"; } }
    catch (err) { toast(err.reason || err.message); }
  });
  $("#deleteAcct").addEventListener("click", async () => {
    if (!(await confirmBox("Delete your account?", "This removes your profile, stats, workouts, comments, messages and connections for good. Sessions you're hosting are called off and partners are told. This can't be undone.", "Delete my account"))) return;
    try { await api.deleteAccount(); if (LIVE) await signOut(); closeSheet("profileSheet"); toast("Your account has been deleted."); await train.onSignChange(); location.hash = "#feed"; await load(); }
    catch (err) { toast(err.reason || err.message); }
  });

  /* ════════════ members + connections ════════════ */
  const unitOf = () => (state.me && state.me.stats && state.me.stats.unit) || "kg";
  function statList(m) {
    const st = m.stats || {}, u = unitOf(), out = [];
    const a = assess({ ...st, sex: m.sex });
    const tier = Object.fromEntries(a.rows.map((r) => [r.key, r.level]));
    const mass = (kg) => `${round1(fromKg(kg, u))} ${u}`;
    if (st.height_cm) out.push(["Height", u === "lb" ? `${Math.floor(st.height_cm / 2.54 / 12)}′ ${Math.round((st.height_cm / 2.54) % 12)}″` : `${st.height_cm} cm`]);
    if (st.weight_kg) out.push(["Bodyweight", mass(st.weight_kg)]);
    if (st.body_fat) out.push(["Body fat", `${st.body_fat}%`]);
    for (const k of ["bench", "squat", "deadlift", "curl"]) if (st[k]) out.push([STANDARDS[k].label, mass(st[k]), tier[k]]);
    if (st.mile) out.push(["Mile", fmtMile(st.mile), tier.mile]);
    if (st.cardio) out.push(["Steady cardio", `${st.cardio} min`, tier.cardio]);
    if (!out.length) return `<p class="muted small">No stats added yet.</p>`;
    return `<div class="stat-list">${out.map(([k, v, t]) => `<div><span class="k">${esc(k)}</span><span class="v">${t ? `<span class="dot ${t}" aria-hidden="true"></span>` : ""}${esc(v)}</span></div>`).join("")}</div>`;
  }
  const connectButtons = (m) => ({
    none: `<div class="field-group"><label class="label small-label" for="cNote">Add a note <span class="muted">(optional)</span></label><input class="field" id="cNote" maxlength="80" placeholder="e.g. Good session today, train again?"></div><button type="button" class="btn btn-primary" data-conn="connect">Connect</button>`,
    outgoing: `<p class="small muted">Request sent. You'll see their stats once they say yes.</p><button type="button" class="btn btn-secondary" data-conn="cancel">Cancel request</button>`,
    incoming: `${m.note ? `<p class="quote">“${esc(m.note)}”</p>` : ""}<div class="row"><button type="button" class="btn btn-primary" data-conn="accept">Accept</button><button type="button" class="btn btn-secondary" data-conn="decline">Decline</button></div>`,
    connected: `<div class="row"><button type="button" class="btn btn-primary" data-msg="${esc(m.id)}">Message</button><button type="button" class="btn btn-ghost" data-conn="remove">Remove connection</button></div>`,
    self: `<button type="button" class="btn btn-secondary" data-conn="edit">Edit my stats</button>`,
  }[m.connection] || "");
  let memberId = null;
  async function openMember(id) {
    memberId = id;
    $("#memberName").textContent = "…"; $("#memberBody").innerHTML = `<p class="muted">Loading…</p>`; $("#memberTrain").innerHTML = "";
    openSheet("memberSheet");
    try {
      const { member: m } = await api.member(id);
      const l = m.level && levelById(m.level);
      $("#memberName").textContent = m.connection === "self" ? "You" : m.name;
      const open = m.connection === "connected" || m.connection === "self";
      $("#memberBody").innerHTML = `
        <div class="row">${l ? `<span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>` : `<span class="pill">Level not set</span>`}
          ${m.connection === "connected" ? `<span class="pill pill-ok">Connected</span>` : ""}${m.sample ? `<span class="pill">Sample</span>` : ""}</div>
        ${open ? statList(m) + (m.contact ? `<div class="field-group"><span class="label small-label">Contact</span><p>${esc(m.contact)}</p></div>` : (m.connection === "connected" ? `<p class="small muted">They haven't shared a contact line.</p>` : ""))
          : `<p class="small muted">Stats and contact details are shared only between connections.</p>`}
        ${signedIn() ? connectButtons(m) : `<button type="button" class="btn btn-primary" data-open-signin>Sign in to connect</button>`}
        ${reviews.memberReviews(m)}`;
      train.memberExtra(id, m);
    } catch (err) { $("#memberBody").innerHTML = `<p class="form-error">${esc(err.reason || err.message)}</p>`; }
  }
  $("#memberBody").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-conn]"); if (!b) return;
    const act = b.dataset.conn;
    if (act === "edit") { closeSheet("memberSheet"); return openProfile(); }
    b.disabled = true;
    try {
      if (act === "connect") { await api.connect(memberId, ($("#cNote") || {}).value || ""); toast(LIVE ? "Request sent." : "Request sent. Sample members say yes after a moment."); }
      if (act === "accept") { await api.respond(memberId, true); toast("Connected."); }
      if (act === "decline") { await api.respond(memberId, false); toast("Declined. They won't be told."); }
      if (act === "cancel" || act === "remove") { await api.disconnect(memberId); toast(act === "cancel" ? "Request cancelled." : "Connection removed."); }
      await openMember(memberId); drawPeople();
    } catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });

  async function drawPeople() {
    const ins = signedIn();
    $("#peopleSignedOut").hidden = ins; $("#peopleSignedIn").hidden = !ins;
    if (!ins) { document.querySelectorAll("#reqCount, [data-req-count]").forEach((el) => { el.hidden = true; }); return; }
    let c;
    try { c = await api.connections(); } catch (_e) { return; }
    const unread = await train.drawInbox();
    const n = c.incoming.length + (unread || 0);
    document.querySelectorAll("#reqCount, [data-req-count]").forEach((el) => { el.textContent = n; el.hidden = !n; });
    const person = (m, extra = "") => {
      const l = m.level && levelById(m.level);
      return `<li class="card person" data-member-card="${esc(m.id)}"><div class="person-top"><span class="avatar">${esc(initials(m.name))}</span><div><p class="s-focus">${esc(m.name)}</p>${l ? `<span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>` : ""}</div></div>${extra}<div class="row">${m.connection === "connected" ? `<button type="button" class="btn btn-primary btn-sm" data-msg="${esc(m.id)}">Message</button>` : ""}<button type="button" class="btn btn-secondary btn-sm" data-member="${esc(m.id)}">${m.connection === "incoming" ? "Answer" : "View"}</button></div></li>`;
    };
    $("#peopleIncomingWrap").hidden = !c.incoming.length;
    $("#peopleIncoming").innerHTML = c.incoming.map((m) => person(m, m.note ? `<p class="quote">“${esc(m.note)}”</p>` : "")).join("");
    $("#peopleConnected").innerHTML = c.connected.length ? c.connected.map((m) => person(m, statList(m))).join("")
      : `<li class="empty"><h3>No connections yet</h3><p class="muted small">Tap a host's name or a partner on any card to see their profile and connect.</p></li>`;
    $("#peopleOutgoingWrap").hidden = !c.outgoing.length;
    $("#peopleOutgoing").innerHTML = c.outgoing.map((m) => person(m, `<p class="small muted">Waiting for a yes.</p>`)).join("");
  }
  $("#yourPeople").addEventListener("click", (e) => { const w = e.target.closest("[data-member]"); if (w) openMember(w.dataset.member); });
  document.addEventListener("spotme:connections", () => { drawPeople(); if ($("#memberSheet").open && memberId) openMember(memberId); });

  /* ════════════ report ════════════ */
  const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
  let reportTargets = [];
  const radio = (el, items, pick) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" class="chip" role="radio" data-v="${esc(v)}" aria-pressed="${v === pick}" aria-checked="${v === pick}">${esc(l)}</button>`).join("");
    el.onclick = (e) => { const c = e.target.closest("[data-v]"); if (!c) return; el.querySelectorAll(".chip").forEach((x) => { const on = x === c; x.setAttribute("aria-pressed", on); x.setAttribute("aria-checked", on); }); };
  };
  const radioValue = (el) => (el.querySelector('[aria-pressed="true"]') || {}).dataset?.v || "";
  const openReport = (s) => openReportFor([["session", s.id, "This session"], ["user", s.host.id, `The host, ${s.host.name}`]]);
  function openReportFor(targets) {
    reportTargets = targets;
    radio($("#rTarget"), targets.map(([kind, , label], i) => [String(i), label]), "0");
    radio($("#rReason"), REASONS.map((r) => [r, r]), "");
    $("#rText").value = ""; $("#reportError").textContent = "";
    openSheet("reportSheet");
  }
  $("#reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = reportTargets[Number(radioValue($("#rTarget")) || 0)], reason = radioValue($("#rReason"));
    if (!reason) { $("#reportError").textContent = "Pick a reason."; return; }
    try {
      await api.report(t[0], t[1], reason, $("#rText").value);
      closeSheet("reportSheet"); toast("Thanks. A moderator will look at it.");
    } catch (err) { $("#reportError").textContent = err.reason || err.message; }
  });

  /* ════════════ add to calendar ════════════ */
  let calFor = null;
  const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const icsText = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  function openCal(s) {
    calFor = s;
    const start = new Date(s.starts_at), end = new Date(start.getTime() + 90 * 60000);
    const title = `Spot Me: ${s.focus} (${levelById(s.level).name})`;
    const details = `Hosted by ${s.host.name}. ${s.note || ""}`.trim();
    $("#calWhat").textContent = `${title} · ${whenLabel(s.date, s.start_min)} · ${s.gym}`;
    $("#calGoogle").href = "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      `&text=${encodeURIComponent(title)}&dates=${utc(start)}/${utc(end)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(s.gym)}`;
    openSheet("calSheet");
  }
  $("#calIcs").addEventListener("click", () => {
    const s = calFor; if (!s) return;
    const start = new Date(s.starts_at), end = new Date(start.getTime() + 90 * 60000);
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spot Me//EN", "BEGIN:VEVENT", `UID:${s.id}@spotme`, `DTSTAMP:${utc(new Date())}`,
      `DTSTART:${utc(start)}`, `DTEND:${utc(end)}`, `SUMMARY:${icsText(`Spot Me: ${s.focus}`)}`, `LOCATION:${icsText(s.gym)}`,
      `DESCRIPTION:${icsText(`Hosted by ${s.host.name}. ${s.note || ""}`)}`, "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Lifting session", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "spot-me-session.ics"; document.body.append(a); a.click(); a.remove();
    toast("Calendar file downloaded. Open it to add the session.");
  });
  $("#feedBtn").addEventListener("click", async () => {
    try {
      const r = await api.calendarLink();
      $("#feedUrl").textContent = r.url; $("#feedUrl").hidden = !r.url;
      $("#feedNote").textContent = "Keep this link private: anyone with it can see your sessions. In Google Calendar: Other calendars → From URL.";
      $("#feedNote").hidden = false;
      try { await navigator.clipboard.writeText(r.url); toast("Feed link copied."); } catch (_e) { /* shown on the page */ }
    } catch (err) { toast(err.reason || err.message); }
  });

  /* ════════════ views (#board / #mine) ════════════ */
  const VIEWS = ["feed", "partners", "sessions", "you", "mod"];
  const ALIAS = { board: "partners", people: "partners", mine: "sessions", progress: "you", home: "feed" };   // older links keep working
  function route() {
    let h = location.hash.slice(1);
    if (ALIAS[h]) { const to = ALIAS[h]; history.replaceState(null, "", "#" + to); if (h === "people") setTimeout(() => $("#yourPeople")?.scrollIntoView({ block: "start" }), 60); h = to; }
    const v = VIEWS.includes(h) ? h : "feed";
    document.querySelectorAll("[data-view-panel]").forEach((p) => { p.hidden = p.dataset.viewPanel !== v; });
    document.querySelectorAll(".tabs [data-view], .bottom-nav [data-view]").forEach((a) => { if (a.dataset.view === v || a.dataset.also === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (v === "sessions") { drawMine(); reviews.drawToReview(); }
    if (v === "feed") reviews.drawWall();
    if (v === "partners") { drawPeople(); train.drawInbox(); }
    train.show(v);
    if (prevView && prevView !== v) window.scrollTo(0, 0);
    prevView = v;
  }
  let prevView = "";
  window.addEventListener("hashchange", route);

  /* ════════════ the training side (js/train.js) ════════════ */
  const train = initTrain({
    $, esc, initials, toast, openSheet, closeSheet, confirmBox, openSignin, openProfile, openMember, openReportFor, openPost: (s, o) => openPost(s || undefined, o),
    getMe: () => state.me, setMe: (m) => { state.me = m; }, refreshCounts: () => drawPeople(),
  });
  /* ════════════ partner reviews (js/reviews.js) ════════════ */
  const reviews = initReviews({ $, esc, initials, toast, openSheet, closeSheet, openMember: (id) => openMember(id) });
  /* ════════════ who's online (js/online.js) ════════════ */
  const online = initOnline({
    $, esc, initials, toast, openMember, getMe: () => state.me,
    getGyms: () => [...new Set(upcoming(state.sessions).map((s) => s.gym))].sort((a, b) => a.localeCompare(b)),
    openAt: (g) => upcoming(state.sessions).filter((s) => s.gym.toLowerCase() === g.toLowerCase() && s.date === ymdIn(new Date(), s.tz)).length,
    showGym: (g) => { state.gym = upcoming(state.sessions).find((s) => s.gym.toLowerCase() === g.toLowerCase())?.gym || g; state.when = "today"; $("#whenPick").value = "today"; location.hash = "#partners"; drawCards(); },
    spotPost: (g) => openPost(undefined, { spotNow: { gym: g } }),
  });

  /* ════════════ load + boot ════════════ */
  function drawAll() {
    const name = state.me && state.me.name;
    $("#acctBtn").textContent = signedIn() ? (name || "My profile") : "Sign in";
    $("[data-me-label]").textContent = "You";
    document.querySelectorAll("[data-mod-tab]").forEach((t) => { t.hidden = !(state.me && state.me.role === "moderator"); });
    $("#levelBtn").textContent = state.me && state.me.level ? `My stats · ${levelById(state.me.level).name}` : "Add my stats";
    drawBarbell(); drawChips(); drawCards(); drawMine(); drawPeople(); online.refresh(); reviews.drawWall(); if (location.hash === "#sessions") reviews.drawToReview();
  }
  async function load() {
    try {
      const r = await api.board();
      state.sessions = r.sessions || []; state.me = r.me || null;
    } catch (err) { toast(err.reason || err.message); }
    state.loading = false;
    drawAll();
  }

  $("#demoBar").hidden = LIVE;
  try { window.halftoneField && window.halftoneField($("#field")); } catch (_e) { /* decoration only */ }
  route(); drawAll();
  const linkError = await arrive();
  if (linkError) { openSignin(); $("#signinError").textContent = linkError; }
  await load();
  route();
  setInterval(() => { drawCards(); }, 60000); // "Today" labels and past sessions roll over without a reload
}
