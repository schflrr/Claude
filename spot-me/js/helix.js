/* Spot Me: the "This week's PRs" helix at the top of the Feed.
   A vanilla port of the liquid-glass helix carousel's CSS path: glass-rimmed sheets lift off a pile, open into a
   spiral, then turn one by one. Drag or swipe to turn it; arrows and keys step; tapping the front sheet opens the
   workout. The sheets are real new bests from the feed (no stock photos). With reduced motion it stays still. */

const wrap = (n, m) => ((n % m) + m) % m;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ICON = {
  prev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/></svg>`,
};

/** box: an empty element. items: [{ wid, who, title, pr, when }]. Returns { destroy }. */
export function mountHelix(box, items, { esc, label = "This week's PRs" } = {}) {
  const n = items.length;
  box.innerHTML = `<div class="hx-head"><h2 class="hx-label">${esc(label)}</h2><span class="small muted">Drag to turn · tap to open</span></div>
    <div class="hx-scene" tabindex="0" role="group" aria-roledescription="carousel" aria-label="${esc(label)}">
      <div class="hx-floor" aria-hidden="true"></div>
      ${items.map((it, i) => `<figure class="hx-sheet" data-i="${i}" data-wid="${esc(it.wid)}">
        <p class="hx-pr">${ICON.trophy}<b>PR</b></p>
        <p class="hx-big">${esc(it.pr)}</p>
        <p class="hx-who"><b>${esc(it.who)}</b> · ${esc(it.when)}</p>
        <p class="hx-title">${esc(it.title)}</p>
        <button type="button" class="hx-open" data-wact="open" tabindex="-1"><span class="sr-only">Open ${esc(it.who)}'s ${esc(it.title)}</span></button>
      </figure>`).join("")}
    </div>
    <div class="hx-controls" role="group" aria-label="PR controls">
      <button type="button" data-hx="-1" aria-label="Previous PR">${ICON.prev}</button>
      <span class="hx-count" aria-live="polite"></span>
      <button type="button" data-hx="1" aria-label="Next PR">${ICON.next}</button>
    </div>`;
  const scene = box.querySelector(".hx-scene"), sheets = [...box.querySelectorAll(".hx-sheet")], count = box.querySelector(".hx-count");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // pose: position (which sheet is in front, fractional while turning), lift (off the pile), open (spiral spread)
  const pose = { position: 0, lift: reduce ? 1 : 0, open: reduce ? 1 : 0 };
  let target = 0, intro = reduce ? 1 : 0, introT = 0, frame = 0, last = 0, visible = false, touched = false, tourAt = 0, active = -1;
  let drag = null;

  function render() {
    const w = scene.clientWidth, h = scene.clientHeight;
    const card = Math.min(w * 0.62, 280), turn = 0.9;
    const front = wrap(Math.round(pose.position), n);
    if (front !== active) { active = front; count.textContent = `${String(front + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`; }
    sheets.forEach((el, i) => {
      const slot = wrap(i - pose.position + n / 2, n) - n / 2;
      const angle = slot * turn, depth = Math.cos(angle);
      const rank = wrap(i - front, n);
      const { lift, open } = pose;
      // the resting pile → lifted sheaf → a spiral turning around a drum
      const x = (1 - open) * (1 - lift) * w * 0.08 + open * Math.sin(angle) * card * 0.72;
      const y = (1 - open) * ((1 - lift) * h * 0.16 + rank * 1.4) - open * slot * 16;
      el.style.width = card + "px";
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotateX(${(1 - lift) * 62}deg) rotateY(${Math.sin(angle) * open * 58}deg) scale(${0.84 + open * depth * 0.14})`;
      el.style.zIndex = String(1000 + Math.round(depth * 800 * open) - rank);
      const outside = Math.min(2.4, n / 2);
      el.style.opacity = String(1 - open * smooth(Math.max(0.55, outside - 0.9), outside, Math.abs(slot)));
      el.classList.toggle("is-front", i === front && open > 0.9);
      el.style.setProperty("--hx-far", String(open * smooth(0.4, 2, Math.abs(slot))));
    });
    box.style.setProperty("--hx-lift", String(pose.lift));
  }
  function tick(now) {
    frame = 0;
    const dt = last ? Math.min(0.09, (now - last) / 1000) : 0; last = now;
    if (intro < 1) {                                    // lift off the pile, then open into the spiral
      introT += dt;
      pose.lift = smooth(0, 0.35, introT); pose.open = smooth(0.12, 0.7, introT);
      if (introT >= 0.7) { intro = 1; tourAt = now + 2200; }
    } else if (!drag) {
      if (!touched && !reduce && now >= tourAt && n > 1) { target = Math.round(target) + 1; tourAt = now + 2600; }   // a slow tour until touched
      const k = 1 - Math.exp(-dt * 9);
      pose.position += (target - pose.position) * k;
    }
    render();
    if (visible) frame = requestAnimationFrame(tick); else last = 0;
  }
  const wake = () => { if (!frame && visible) frame = requestAnimationFrame(tick); };
  const step = (d) => { touched = true; target = Math.round(target) + d; if (reduce) { pose.position = target; render(); } else wake(); };

  box.querySelector(".hx-controls").addEventListener("click", (e) => { const b = e.target.closest("[data-hx]"); if (b) step(Number(b.dataset.hx)); });
  scene.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Enter") sheets[active]?.querySelector(".hx-open").click();
  });
  scene.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pose.position, moved: false };
  });
  scene.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) { if (Math.abs(dy) > 10) drag = null; return; }   // vertical: let the page scroll
      drag.moved = true; touched = true; scene.setPointerCapture(e.pointerId);
    }
    pose.position = drag.from + dx / Math.max(90, scene.clientWidth * 0.32);
    target = pose.position; render();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved; drag = null;
    if (moved) { target = Math.round(pose.position); wake(); return; }
    const hit = e.target.closest(".hx-sheet");                                  // a tap
    if (!hit) return;
    const i = Number(hit.dataset.i);
    if (i === active) hit.querySelector(".hx-open").click();                    // front sheet: open the workout
    else { touched = true; target = Math.round(target) + (wrap(i - active + n / 2, n) - n / 2); wake(); }
  };
  scene.addEventListener("pointerup", end);
  scene.addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) { drag = null; target = Math.round(pose.position); wake(); } });
  scene.addEventListener("click", (e) => { if (!e.target.closest(".hx-open")) e.stopPropagation(); }, true);  // only real opens reach the feed

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }, { rootMargin: "-5% 0px" });
  io.observe(scene);
  const ro = new ResizeObserver(render); ro.observe(scene);
  const vis = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; } else wake(); };
  document.addEventListener("visibilitychange", vis);
  render();
  return { destroy() { cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", vis); box.innerHTML = ""; } };
}
