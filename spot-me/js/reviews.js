/* Spot Me: partner reviews.
   - "Review your partners" on Sessions: people you trained with in the last 14 days.
   - A four-step sheet: How'd it go → Shout-outs → Note → Done.
   - Review summaries on profiles (the reviewed member can hide any review of themselves).
   - The 3D wall of recent reviews on the signed-out Feed.
   The server enforces every rule (only people who shared a started session, once each); the page just mirrors them. */
import { api, LIVE, signedIn } from "./api.js";
import { REVIEW_OUTCOMES, REVIEW_TAGS, REVIEW_LIMITS, whenLabel, levelById } from "./levels.js";

const STEPS = ["How'd it go", "Shout-outs", "Note", "Done"];
const tagName = (id) => (REVIEW_TAGS.find((t) => t.id === id) || { name: id }).name;

export function initReviews(ctx) {
  const { $, esc, initials, toast, openSheet, closeSheet, openMember } = ctx;
  let items = [];                          // [{ session, people }]
  const r = { step: 0, session: null, person: null, outcome: "", tags: [], note: "" };

  /* ── Sessions tab: who you can review ── */
  async function drawToReview() {
    const wrap = $("#reviewWrap"); if (!wrap) return;
    if (!signedIn()) { wrap.hidden = true; return; }
    try { items = (await api.toReview()).items; } catch (_e) { items = []; }
    wrap.hidden = !items.length;
    $("#reviewList").innerHTML = items.map((it) => `<li class="card rv-item" data-sid="${esc(it.session.id)}">
        <div class="rv-sess"><b>${esc(it.session.focus)}</b><span class="small muted">${esc(whenLabel(it.session.date, it.session.start_min, new Date(), it.session.tz))} · ${esc(it.session.gym)}</span></div>
        <div class="rv-people">${it.people.map((p) => `<button type="button" class="rv-person" data-review="${esc(p.id)}" aria-label="Review ${esc(p.name)}">
          <span class="avatar">${esc(initials(p.name))}${p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : ""}</span><span class="rv-pname">${esc(p.name)}</span><span class="rv-cta">Review</span></button>`).join("")}</div>
      </li>`).join("");
  }
  $("#reviewList")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-review]"); if (!b) return;
    const it = items.find((x) => x.session.id === b.closest("[data-sid]").dataset.sid);
    const p = it && it.people.find((x) => x.id === b.dataset.review);
    if (p) start(it.session, p);
  });

  /* ── the four-step sheet ── */
  function start(session, person) {
    Object.assign(r, { step: 0, session, person, outcome: "", tags: [], note: "" });
    $("#rvNote").value = ""; $("#rvError").textContent = "";
    paint(1); openSheet("reviewSheet");
  }
  function paint(dir = 1) {
    const last = STEPS.length - 1;
    $("#rvSteps").innerHTML = STEPS.map((label, i) => {
      const done = i < r.step || r.step === last, cur = i === r.step && r.step !== last;
      return `<li class="st${done ? " is-done" : ""}${cur ? " is-cur" : ""}"><span class="st-dot">${done ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` : i + 1}</span><span class="st-label">${label}</span>${i < last ? `<span class="st-line"><i style="width:${i < r.step ? 100 : 0}%"></i></span>` : ""}</li>`;
    }).join("");
    $("#rvSteps").setAttribute("aria-label", `Step ${Math.min(r.step + 1, last)} of ${last}`);
    const who = r.person ? r.person.name : "";
    $("#rvWho").innerHTML = r.person ? `<span class="avatar">${esc(initials(who))}</span><span><b>${esc(who)}</b><span class="small muted">${esc(r.session.focus)} · ${esc(whenLabel(r.session.date, r.session.start_min, new Date(), r.session.tz))}</span></span>` : "";
    $("#rvOutcome").innerHTML = REVIEW_OUTCOMES.map((o) => `<button type="button" class="rv-out out-${o.id}" data-out="${o.id}" aria-pressed="${r.outcome === o.id}"><b>${esc(o.name)}</b><span class="small">${esc(o.line)}</span></button>`).join("");
    $("#rvTags").innerHTML = REVIEW_TAGS.map((t) => `<button type="button" class="chip" data-tag="${t.id}" aria-pressed="${r.tags.includes(t.id)}">${esc(t.name)}</button>`).join("");
    $("#rvCount").textContent = `${$("#rvNote").value.length}/${REVIEW_LIMITS.note}`;
    document.querySelectorAll("#reviewSheet [data-step]").forEach((p) => {
      const on = +p.dataset.step === r.step;
      p.hidden = !on;
      if (on) { p.classList.remove("in-l", "in-r"); void p.offsetWidth; p.classList.add(dir > 0 ? "in-r" : "in-l"); }
    });
    $("#rvDoneText").textContent = r.outcome === "no_show"
      ? "Thanks for telling us. Only the moderators see no-shows, and it helps keep the board reliable."
      : `${who} will see it on their profile. Good reviews help people at your level find each other.`;
    $("#rvFoot").hidden = r.step === last;
    $("#rvBack").style.visibility = r.step === 0 ? "hidden" : "visible";
    const noShow = r.outcome === "no_show";
    $("#rvNext").textContent = r.step === 2 || (r.step === 0 && noShow) ? "Send review" : "Continue";
    $("#rvSkip").hidden = !(r.step === 1 || r.step === 2);
  }
  const shake = () => { const p = $(`#reviewSheet [data-step="${r.step}"]`); p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); };
  async function send() {
    $("#rvError").textContent = "";
    const btn = $("#rvNext"); btn.disabled = true;
    try {
      await api.review(r.session.id, r.person.id, { outcome: r.outcome, tags: r.tags, note: $("#rvNote").value });
      r.step = STEPS.length - 1; paint(1); drawToReview();
    } catch (err) { $("#rvError").textContent = err.reason || err.message; shake(); }
    btn.disabled = false;
  }
  function next() {
    if (r.step === 0) {
      if (!r.outcome) { $("#rvError").textContent = "Pick how it went."; return shake(); }
      if (r.outcome === "no_show") return send();       // nothing to shout out; skip straight to sending
    }
    if (r.step === 2) return send();
    $("#rvError").textContent = ""; r.step++; paint(1);
  }
  $("#rvOutcome")?.addEventListener("click", (e) => { const b = e.target.closest("[data-out]"); if (!b) return; r.outcome = b.dataset.out; $("#rvError").textContent = ""; paint(0); });
  $("#rvTags")?.addEventListener("click", (e) => { const b = e.target.closest("[data-tag]"); if (!b) return; const t = b.dataset.tag; r.tags = r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t]; b.setAttribute("aria-pressed", String(r.tags.includes(t))); });
  $("#rvNote")?.addEventListener("input", () => { $("#rvCount").textContent = `${$("#rvNote").value.length}/${REVIEW_LIMITS.note}`; });
  $("#rvForm")?.addEventListener("submit", (e) => { e.preventDefault(); next(); });
  $("#rvBack")?.addEventListener("click", () => { if (r.step > 0) { r.step--; $("#rvError").textContent = ""; paint(-1); } });
  $("#rvSkip")?.addEventListener("click", () => { if (r.step === 1) { r.tags = []; r.step = 2; paint(1); } else if (r.step === 2) { $("#rvNote").value = ""; send(); } });
  $("#rvClose")?.addEventListener("click", () => closeSheet("reviewSheet"));
  $("#rvProfile")?.addEventListener("click", () => { closeSheet("reviewSheet"); openMember(r.person.id); });

  /* ── a profile's reviews ── */
  function memberReviews(m) {
    const v = m.reviews;
    if (!v || !v.count) return `<div class="rv-summary"><h3 class="label">Partner reviews</h3><p class="small muted">${m.connection === "self" ? "Partners can review you after a session together." : "No reviews yet."}</p></div>`;
    const top = Object.entries(v.tags).sort((a, b) => b[1] - a[1]);
    return `<div class="rv-summary">
      <h3 class="label">Partner reviews <span class="muted" style="font-weight:400">· ${v.count} · ${v.great} great</span></h3>
      ${top.length ? `<div class="chip-row rv-tagcount">${top.map(([t, n]) => `<span class="chip is-static">${esc(tagName(t))} <span class="count">${n}</span></span>`).join("")}</div>` : ""}
      <ul class="rv-notes">${v.recent.map((x) => `<li><p>“${esc(x.note)}”</p><span class="small muted">${esc(x.from)} · ${x.outcome === "great" ? "Great" : "Good"}${x.sample ? " · Sample" : ""}</span>${x.id ? `<button type="button" class="link-btn small" data-rv-hide="${esc(x.id)}">Hide</button>` : ""}</li>`).join("")}</ul>
    </div>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rv-hide]"); if (!b) return;
    b.disabled = true;
    try { await api.reviewHide(b.dataset.rvHide); b.closest("li").remove(); toast("Hidden. It no longer shows on your profile."); } catch (err) { toast(err.reason || err.message); b.disabled = false; }
  });

  /* ── the signed-out Feed: a slow 3D wall of real reviews ── */
  async function drawWall() {
    const box = $("#reviewWall"); if (!box) return;
    if (signedIn()) { box.hidden = true; return; }
    let list = [];
    try { list = (await api.reviewsWall()).reviews; } catch (_e) { /* the welcome still works without it */ }
    box.hidden = false;
    const cols = $("#wallCols");
    if (list.length < 3) { cols.hidden = true; return; }
    cols.hidden = false;
    const card = (x) => {
      const l = x.about.level && levelById(x.about.level);
      return `<figure class="wall-card"><blockquote>“${esc(x.note)}”</blockquote>
        <figcaption><span class="avatar">${esc(initials(x.from.name))}</span><span><b>${esc(x.from.name)}</b><span class="small muted">about ${esc(x.about.name)}${l ? ` · ${esc(l.name)}` : ""}</span></span></figcaption>
        <div class="wall-tags">${x.tags.slice(0, 2).map((t) => `<span>${esc(tagName(t))}</span>`).join("")}${x.sample ? `<span class="is-sample">Sample</span>` : ""}</div></figure>`;
    };
    const n = 4, split = Array.from({ length: n }, (_, i) => list.filter((_x, j) => j % n === i));
    split.forEach((c, i) => { if (!c.length) split[i] = list.slice(i, i + 3); });
    cols.innerHTML = `<div class="wall-tilt">${split.map((c, i) => `<div class="wall-col${i % 2 ? " is-rev" : ""}" style="--dur:${34 + i * 5}s"><div class="wall-track">${c.map(card).join("")}</div><div class="wall-track" aria-hidden="true">${c.map(card).join("")}</div></div>`).join("")}</div>`;
    $("#wallNote").hidden = LIVE;
  }

  return { drawToReview, memberReviews, drawWall, start };
}
