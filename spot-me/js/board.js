/* Spot Me: the board, My sessions, and every sheet (post/edit, sign in, level, report, calendar).
   Data comes from js/api.js (live or demo); the rules from js/levels.js. Everything typed by members
   reaches the page as text (esc / textContent), never as markup. */

import { LEVELS, FOCUS, LIMITS, levelById, isNear, estimateLevel, fmtTime, whenLabel, upcoming, matches, openCounts, ymdIn } from "./levels.js";
import { api, LIVE, arrive, signIn, signOut, signedIn, viewerTz } from "./api.js";

{
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase();

  const state = { sessions: [], me: null, filter: "all", query: "", loading: true, editing: null };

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
  function estimator(box, onUse) {
    box.innerHTML = `
      <p class="small muted">Use one unit for everything (kg or lb). Ratio = squat + bench + deadlift ÷ bodyweight.</p>
      <div class="est-grid">
        ${[["bw", "Bodyweight"], ["sq", "Best squat"], ["bp", "Best bench"], ["dl", "Best deadlift"]].map(([k, l]) =>
          `<div class="field-group"><label class="label" for="${box.closest("dialog").id}-${k}">${l}</label><input class="field" id="${box.closest("dialog").id}-${k}" data-k="${k}" type="number" inputmode="decimal" min="1" max="2000" step="any"></div>`).join("")}
      </div>
      <div class="est-out" aria-live="polite"><span class="muted">Fill in all four to see your level.</span></div>`;
    const out = box.querySelector(".est-out");
    let result = null;
    const run = () => {
      const v = Object.fromEntries([...box.querySelectorAll("input")].map((i) => [i.dataset.k, i.value]));
      result = estimateLevel(v.bw, v.sq, v.bp, v.dl);
      if (!result) { out.innerHTML = `<span class="muted">Fill in all four to see your level.</span>`; return; }
      const l = levelById(result.level);
      out.innerHTML = `<span><span class="ratio">${result.ratio.toFixed(2)}×</span> <span class="muted">bodyweight</span></span>
        <span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        <button type="button" class="btn btn-secondary btn-sm" data-use>Use ${l.name}</button>`;
    };
    box.addEventListener("input", run);
    box.addEventListener("click", (e) => { if (e.target.closest("[data-use]") && result) onUse(result.level); });
  }

  /* ════════════ barbell header ════════════ */
  function drawBarbell() {
    const svg = $("#barbell");
    const counts = openCounts(state.sessions);
    // heaviest plate sits closest to the collar, like a real loaded bar: red, blue, yellow, green
    const order = ["elite", "advanced", "intermediate", "beginner"];
    const H = { elite: 130, advanced: 118, intermediate: 104, beginner: 90 };
    const W = 30, gap = 3, cy = 75;
    const plate = (id, x) => {
      const h = H[id], l = levelById(id), on = state.filter === id;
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
    svg.classList.toggle("has-pick", LEVELS.some((l) => l.id === state.filter));
    const total = state.sessions.length;
    $("#barbellCaption").textContent = total
      ? "Each plate shows how many sessions at that level still have room. Tap a plate to filter."
      : "No open sessions yet. Post the first one.";
  }
  $("#barbell").addEventListener("click", (e) => { const g = e.target.closest(".plate"); if (g) setFilter(state.filter === g.dataset.level ? "all" : g.dataset.level); });
  $("#barbell").addEventListener("keydown", (e) => { const g = e.target.closest(".plate"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); g.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });

  /* ════════════ filter chips + search ════════════ */
  function drawChips() {
    const counts = Object.fromEntries(LEVELS.map((l) => [l.id, state.sessions.filter((s) => s.level === l.id).length]));
    const myLevel = state.me && state.me.level;
    const chips = [
      `<button type="button" class="chip" data-f="all" aria-pressed="${state.filter === "all"}">All levels <span class="count">${state.sessions.length}</span></button>`,
      `<button type="button" class="chip" data-f="near" aria-pressed="${state.filter === "near"}" title="${myLevel ? "Your level and one either side" : "Set your level first"}">Near my level${myLevel ? ` <span class="dot ${myLevel}" aria-hidden="true"></span>` : ""}</button>`,
      ...LEVELS.map((l) => `<button type="button" class="chip" data-f="${l.id}" aria-pressed="${state.filter === l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name} <span class="count">${counts[l.id]}</span></button>`),
    ];
    $("#chips").innerHTML = chips.join("");
  }
  function setFilter(f) {
    if (f === "near" && !(state.me && state.me.level)) {
      toast(state.me ? "Set your level first, then Near my level shows sessions one step either side." : "Sign in and set your level to use Near my level.");
      if (state.me) openProfile(); else openSignin();
      return;
    }
    state.filter = f; drawChips(); drawBarbell(); drawCards();
  }
  $("#chips").addEventListener("click", (e) => { const c = e.target.closest(".chip"); if (c) setFilter(c.dataset.f); });
  $("#search").addEventListener("input", (e) => { state.query = e.target.value; drawCards(); });

  /* ════════════ cards ════════════ */
  const pin = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  function card(s) {
    const l = levelById(s.level);
    const n = s.partners.length, full = n >= s.partners_wanted;
    const slots = s.partners.map((p) => `<span class="avatar" title="${esc(p.name)}">${esc(initials(p.name))}<span class="dot ${esc(p.level)}" aria-hidden="true"></span></span>`).join("") +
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
      actions = `<button type="button" class="btn btn-primary" data-act="join" ${full ? "disabled aria-disabled=\"true\"" : ""}>${full ? "Full" : "Spot me"}</button>`;
    }
    return `<li class="card s-card${s.mine ? " is-mine" : ""}" data-id="${esc(s.id)}">
      <div class="s-top">
        <span class="badge ${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</span>
        ${s.mine ? `<span class="pill">Your session</span>` : s.joined ? `<span class="pill pill-ok">Joined</span>` : ""}
        ${s.sample ? `<span class="pill">Sample</span>` : ""}
        ${s.mine ? "" : `<button type="button" class="icon-btn" data-act="report" aria-label="Report this session or host">Report</button>`}
      </div>
      <p class="s-when"><time datetime="${esc(s.starts_at)}">${esc(whenLabel(s.date, s.start_min))}</time></p>
      <div class="s-what">
        <p class="s-focus">${esc(s.focus)}</p>
        <p class="s-gym">${pin}<span>${esc(s.gym)}</span></p>
      </div>
      <p class="s-host">Hosted by <b>${esc(s.host.name)}</b></p>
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
    const shown = list.filter((s) => matches(s, state.filter, state.query, state.me && state.me.level));
    const el = $("#cards");
    if (state.loading) { el.innerHTML = `<li class="empty"><p class="muted">Loading sessions…</p></li>`; return; }
    $("#boardCount").textContent = `${shown.length} session${shown.length === 1 ? "" : "s"}`;
    if (!shown.length) {
      const filtered = state.filter !== "all" || state.query.trim();
      el.innerHTML = `<li class="empty"><h3>${filtered ? "Nothing matches yet" : "No sessions posted yet"}</h3>
        <p class="muted small">${filtered ? "Try another level or clear the search. Or post the session you're looking for." : "Post when and where you're lifting and people at your level can join."}</p>
        <button type="button" class="btn btn-brand" data-act="post">+ Post a session</button></li>`;
      return;
    }
    el.innerHTML = shown.map(card).join("");
  }
  function drawMine() {
    const ins = signedIn();
    $("#mineSignedOut").hidden = ins; $("#mineSignedIn").hidden = !ins;
    if (!ins) return;
    const mine = upcoming(state.sessions).filter((s) => s.mine || s.joined);
    $("#mineCards").innerHTML = mine.length ? mine.map(card).join("") :
      `<li class="empty"><h3>Nothing booked yet</h3><p class="muted small">Join a session from the board, or post your own.</p><a class="btn btn-primary" href="#board">Go to the board</a></li>`;
    $("#feedBox").hidden = !LIVE;
  }

  /* ════════════ actions on cards ════════════ */
  const byId = (id) => state.sessions.find((s) => s.id === id);
  async function onCardClick(e) {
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
  estimator($("#postEst [data-estimator]"), async (lv) => {
    postLevel.set(lv); $("#postEst").open = false;
    if (signedIn()) { try { const r = await api.saveProfile({ level: lv }); state.me = r.me; drawChips(); } catch (_e) { /* the post still carries it */ } }
    toast(`${levelById(lv).name} picked and saved to your profile.`);
  });
  const post = { day: "", partners: 1, focus: "" };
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
  $("#pPartners").innerHTML = [1, 2, 3, 4].map((n) => `<button type="button" role="radio" data-n="${n}" aria-pressed="false" aria-checked="false" aria-label="${n} partner${n > 1 ? "s" : ""}">${n}</button>`).join("");
  const setPartners = (n) => { post.partners = n; $("#pPartners").querySelectorAll("button").forEach((b) => { const on = +b.dataset.n === n; b.setAttribute("aria-pressed", on); b.setAttribute("aria-checked", on); }); };
  $("#pPartners").addEventListener("click", (e) => { const b = e.target.closest("[data-n]"); if (b) setPartners(+b.dataset.n); });
  $("#pFocus").innerHTML = FOCUS.map((f) => `<button type="button" class="chip" role="radio" data-focus="${esc(f)}" aria-pressed="false" aria-checked="false">${esc(f)}</button>`).join("");
  const setFocus = (f) => { post.focus = f; $("#pFocus").querySelectorAll(".chip").forEach((c) => { const on = c.dataset.focus === f; c.setAttribute("aria-pressed", on); c.setAttribute("aria-checked", on); }); };
  $("#pFocus").addEventListener("click", (e) => { const c = e.target.closest("[data-focus]"); if (c) setFocus(c.dataset.focus); });
  const noteCount = () => { const n = $("#pNote").value.length; const c = $("#pNoteCount"); c.textContent = `${n}/${LIMITS.note}`; c.classList.toggle("is-over", n > LIMITS.note); };
  $("#pNote").addEventListener("input", noteCount);

  function openPost(s) {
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
    setPartners(s ? s.partners_wanted : 1);
    setFocus(s ? s.focus : "");
    $("#pNote").value = s ? s.note : ""; noteCount();
    $("#postError").textContent = "";
    $("#postEst").open = false;
    openSheet("postSheet");
  }
  $("#postBtn").addEventListener("click", () => openPost());
  $("#postForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { level: postLevel.get(), gym: $("#pGym").value, date: post.day, start_min: Number($("#pTime").value), focus: post.focus, partners_wanted: post.partners, note: $("#pNote").value };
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
      else { closeSheet("signinSheet"); toast("Signed in. Set your level to see who's near it."); await load(); if (!state.me.level) openProfile(); }
    } catch (err) { $("#signinError").className = "form-error"; $("#signinError").textContent = err.reason || err.message; }
    finally { btn.disabled = false; }
  });

  /* ════════════ profile / level ════════════ */
  const profLevel = levelPicker($("#profileLevels"), "prlevel");
  estimator($("#profileEst [data-estimator]"), (lv) => { profLevel.set(lv); $("#profileEst").open = false; toast(`${levelById(lv).name} picked. Press Save to keep it.`); });
  function openProfile() {
    if (!signedIn()) return openSignin("Sign in to save your level.");
    $("#prName").value = state.me ? state.me.name : "";
    profLevel.set(state.me ? state.me.level : "");
    $("#profileError").textContent = "";
    openSheet("profileSheet");
  }
  $("#levelBtn").addEventListener("click", openProfile);
  $("#acctBtn").addEventListener("click", () => (signedIn() ? openProfile() : openSignin()));
  $("#profileForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const r = await api.saveProfile({ name: $("#prName").value, level: profLevel.get() || null });
      state.me = r.me; closeSheet("profileSheet"); toast("Saved."); await load();
    } catch (err) { $("#profileError").textContent = err.reason || err.message; }
  });
  $("#signoutBtn").addEventListener("click", async () => { await signOut(); closeSheet("profileSheet"); state.filter = "all"; toast("Signed out."); await load(); });

  /* ════════════ report ════════════ */
  const REASONS = ["Spam or fake", "Unsafe or harassing", "Wrong level or misleading", "No-show", "Something else"];
  let reporting = null;
  const radio = (el, items, pick) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" class="chip" role="radio" data-v="${esc(v)}" aria-pressed="${v === pick}" aria-checked="${v === pick}">${esc(l)}</button>`).join("");
    el.onclick = (e) => { const c = e.target.closest("[data-v]"); if (!c) return; el.querySelectorAll(".chip").forEach((x) => { const on = x === c; x.setAttribute("aria-pressed", on); x.setAttribute("aria-checked", on); }); };
  };
  const radioValue = (el) => (el.querySelector('[aria-pressed="true"]') || {}).dataset?.v || "";
  function openReport(s) {
    reporting = s;
    radio($("#rTarget"), [["session", "This session"], ["user", `The host, ${s.host.name}`]], "session");
    radio($("#rReason"), REASONS.map((r) => [r, r]), "");
    $("#rText").value = ""; $("#reportError").textContent = "";
    openSheet("reportSheet");
  }
  $("#reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const kind = radioValue($("#rTarget")), reason = radioValue($("#rReason"));
    if (!reason) { $("#reportError").textContent = "Pick a reason."; return; }
    try {
      await api.report(kind, kind === "user" ? reporting.host.id : reporting.id, reason, $("#rText").value);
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
  function route() {
    const v = location.hash === "#mine" ? "mine" : "board";
    document.querySelectorAll("[data-view-panel]").forEach((p) => { p.hidden = p.dataset.viewPanel !== v; });
    document.querySelectorAll(".tabs [data-view]").forEach((a) => { if (a.dataset.view === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (v === "mine") drawMine();
  }
  window.addEventListener("hashchange", route);

  /* ════════════ load + boot ════════════ */
  function drawAll() {
    const name = state.me && state.me.name;
    $("#acctBtn").textContent = signedIn() ? (name || "My profile") : "Sign in";
    $("#levelBtn").textContent = state.me && state.me.level ? `My level: ${levelById(state.me.level).name}` : "Set my level";
    drawBarbell(); drawChips(); drawCards(); drawMine();
  }
  async function load() {
    try {
      const r = await api.board();
      state.sessions = r.sessions || []; state.me = r.me || null;
    } catch (err) { toast(err.reason || err.message); }
    state.loading = false;
    if (state.filter === "near" && !(state.me && state.me.level)) state.filter = "all";
    drawAll();
  }

  $("#demoBar").hidden = LIVE;
  $("#footLevels").innerHTML = LEVELS.map((l) => `<li><a href="#board" data-f="${l.id}"><span class="dot ${l.id}" aria-hidden="true"></span>${l.name}</a></li>`).join("");
  $("#footLevels").addEventListener("click", (e) => { const a = e.target.closest("[data-f]"); if (a) setFilter(a.dataset.f); });
  try { window.halftoneField && window.halftoneField($("#field")); } catch (_e) { /* decoration only */ }
  try { window.halftoneWordmark && window.halftoneWordmark($("#wordmark"), { text: "spot me" }); } catch (_e) { /* decoration only */ }
  route(); drawAll();
  const linkError = await arrive();
  if (linkError) { openSignin(); $("#signinError").textContent = linkError; }
  await load();
  route();
  setInterval(() => { drawCards(); }, 60000); // "Today" labels and past sessions roll over without a reload
}
