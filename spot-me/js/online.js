/* Spot Me: who's online right now, at the top of Home.

   Live: everyone who has Spot Me open is a peer in the artifact room. Each page shares one small
   presence object, { n: name, lv: level, st: status, mid: member id }, and the strip shows them all.
   Names come from the viewer's Claude profile (user.profiles) unless the person set one in Spot Me.
   Demo: a few sample members are shown as online too, so the strip is never empty.
   Everything another page sends is display data: it is set as text (esc), never as markup, and
   a member id from presence only opens that member's public card. */

import { levelById, shortName } from "./levels.js";
import { LIVE } from "./api.js";

export const STATUSES = [
  { id: "online", name: "Online", line: "Online" },
  { id: "gym", name: "At the gym", line: "At the gym now" },
  { id: "spot", name: "Need a spotter", line: "Needs a spotter" },
];
const statusOf = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];
const KEY = "spotme.status";

const SAMPLE = [
  { key: "s-h1", mid: "h1", name: "Maya L.", level: "intermediate", st: "gym", where: "Iron Works, Main St" },
  { key: "s-h2", mid: "h2", name: "Dev P.", level: "advanced", st: "spot", where: "Forge Barbell Club" },
  { key: "s-h4", mid: "h4", name: "Rhea K.", level: "elite", st: "online", where: "" },
];

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, n);

export function initOnline(ctx) {
  const { $, esc, initials, openMember, toast, getMe } = ctx;
  const getGyms = ctx.getGyms || (() => []), openAt = ctx.openAt || (() => 0);
  const showGym = ctx.showGym || (() => {}), spotPost = ctx.spotPost || (() => {});
  const PIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;
  let room = null, user = null, peers = [];
  const names = new Map();      // user id → Claude profile name, resolved on this page
  let status = "online", gym = "", spotUntil = 0;
  try {
    status = statusOf(localStorage.getItem(KEY)).id;
    gym = clip(localStorage.getItem(KEY + ".gym"), 60);
    spotUntil = Number(localStorage.getItem(KEY + ".until")) || 0;
  } catch (_e) { /* private window: default */ }
  const SPOT_MIN = 45;                       // a spotter ask switches itself off after this long
  const save = () => { try { localStorage.setItem(KEY, status); localStorage.setItem(KEY + ".gym", gym); localStorage.setItem(KEY + ".until", String(spotUntil)); } catch (_e) { /* fine */ } };
  if (status === "spot" && spotUntil < Date.now()) status = gym ? "gym" : "online";

  /* ── what this page shares about its viewer ── */
  function myPresence() {
    const me = getMe();
    return { n: me && me.name ? clip(shortName(me.name), 40) : "", lv: (me && me.level) || "", st: status, w: status !== "online" ? gym : "", mid: LIVE && me ? clip(me.id, 64) : "" };
  }
  function share() { if (room) room.presence(myPresence()).catch(() => {}); }

  /* ── the strip ── */
  function people() {
    const me = getMe();
    const you = { key: "you", you: true, name: "You", level: (me && me.level) || "", st: status, where: status !== "online" ? gym : "", mid: me ? "me" : "" };
    const seen = new Set();
    const live = [];
    for (const p of peers) {
      if (p.kind !== "viewer" || p.isMe) continue;           // your other tabs are still you
      const id = p.by || p.peer;
      if (seen.has(id)) continue;                            // one person, several tabs: show once
      seen.add(id);
      const pr = p.presence || {};
      const lv = levelById(String(pr.lv || "")) ? String(pr.lv) : "";
      live.push({ key: "p-" + id, name: clip(pr.n, 40) || names.get(p.by) || "Someone", level: lv, st: statusOf(String(pr.st || "")).id, where: clip(pr.w, 60), mid: LIVE ? clip(pr.mid, 64) : "", guest: p.guest });
    }
    const order = { spot: 0, gym: 1, online: 2 };
    live.sort((a, b) => order[a.st] - order[b.st] || a.name.localeCompare(b.name));
    return [you, ...live, ...(LIVE ? [] : SAMPLE.map((s) => ({ ...s, sample: true })))];
  }

  function draw() {
    const list = people();
    const others = list.length - 1;
    $("#onlineCount").textContent = others ? `${others} other${others === 1 ? "" : "s"}` : "";
    $("#onlineList").innerHTML = list.map((p) => {
      const st = statusOf(p.st);
      const line = p.where && p.st === "gym" ? `At ${p.where}` : p.where && p.st === "spot" ? `Spotter at ${p.where}` : p.you ? st.name : st.line;
      const lv = p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : "";
      return `<li><button type="button" class="on-person st-${esc(p.st)}${p.you ? " is-you" : ""}" data-online="${esc(p.key)}" aria-label="${esc(p.name)}, ${esc(line)}">
        <span class="avatar on-av">${esc(initials(p.you ? (getMe() && getMe().name) || "You" : p.name))}${lv}<i class="on-dot" aria-hidden="true"></i></span>
        <span class="on-name">${esc(p.name)}</span>
        <span class="on-line">${esc(line)}</span></button></li>`;
    }).join("");
    $("#myStatus").querySelectorAll("[data-st]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.st === status)));
    drawPanel();
  }

  /* ── what each status does ──
     Online: just visible. At the gym: say which one; see who's open there today.
     Need a spotter: a real ask, shown to everyone online, with who's nearby, a one-tap post, and a 45-minute timer. */
  const sameGym = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();
  function drawPanel() {
    const box = $("#statusPanel"); if (!box) return;
    const gyms = getGyms();
    const pickGym = `<label class="picker st-gym-pick">${PIN}<span class="sr-only">Which gym</span>
      <input id="stGym" list="stGyms" placeholder="Which gym?" maxlength="60" value="${esc(gym)}" autocomplete="off"></label>
      <datalist id="stGyms">${gyms.map((g) => `<option value="${esc(g)}">`).join("")}</datalist>`;
    if (status === "online") {
      box.className = "st-panel";
      box.innerHTML = `<p class="small muted">People with Spot Me open can see you. Tap <b>At the gym</b> when you get there.</p>`;
      return;
    }
    const here = people().filter((p) => !p.you && p.st !== "online" && sameGym(p.where, gym));
    const open = gym ? openAt(gym) : 0;
    const herePeople = here.length ? `<ul class="st-here">${here.map((p) => `<li><button type="button" class="st-who" data-online="${esc(p.key)}"><span class="avatar">${esc(initials(p.name))}</span><span><b>${esc(p.name)}</b> <span class="muted">${p.st === "spot" ? "needs a spotter too" : "is here"}</span></span></button></li>`).join("")}</ul>` : "";
    if (status === "gym") {
      box.className = "st-panel is-gym";
      box.innerHTML = `${pickGym}
        ${gym ? `<div class="st-info"><span class="small">${here.length ? `${here.length} other${here.length === 1 ? "" : "s"} here now` : "Nobody else here on Spot Me yet"}${open ? ` · ${open} session${open === 1 ? "" : "s"} today` : ""}</span>${open ? `<button type="button" class="link-btn small" data-st-see>See them</button>` : ""}</div>${herePeople}` : `<p class="small muted">Say which gym so people there can find you.</p>`}`;
      return;
    }
    const mins = Math.max(1, Math.round((spotUntil - Date.now()) / 60000));
    const helpers = people().filter((p) => !p.you && (p.st === "gym" || p.st === "spot") && (!gym || sameGym(p.where, gym)));
    box.className = "st-panel is-spot";
    box.innerHTML = `<div class="st-ask"><span class="st-pulse" aria-hidden="true"></span><div><b>Asking for a spotter${gym ? ` at ${esc(gym)}` : ""}</b><span class="small muted">Everyone online sees it · ends in ${mins} min</span></div></div>
      ${gym ? "" : pickGym}
      ${helpers.length ? `<p class="small muted st-sub">At ${gym ? "your gym" : "the gym"} now</p><ul class="st-here">${helpers.map((p) => `<li><button type="button" class="st-who" data-online="${esc(p.key)}"><span class="avatar">${esc(initials(p.name))}</span><span><b>${esc(p.name)}</b> <span class="muted">${p.where ? `at ${esc(p.where)}` : "at the gym"}</span></span></button></li>`).join("")}</ul>` : `<p class="small muted st-sub">Nobody${gym ? " at this gym" : ""} is showing as at the gym yet. Posting it puts it on the board too.</p>`}
      <div class="st-acts"><button type="button" class="btn btn-brand btn-sm" data-st-post>Post it to the board</button><button type="button" class="btn btn-secondary btn-sm" data-st-done>Got my spot</button></div>`;
  }
  function setStatus(next) {
    status = statusOf(next).id;
    if (status === "spot") spotUntil = Date.now() + SPOT_MIN * 60000;
    save(); share(); draw();
  }
  $("#myStatus").innerHTML = STATUSES.map((s) => `<button type="button" data-st="${s.id}" aria-pressed="${s.id === status}">${esc(s.name)}</button>`).join("");
  $("#myStatus").addEventListener("click", (e) => { const b = e.target.closest("[data-st]"); if (b) setStatus(b.dataset.st); });
  $("#statusPanel")?.addEventListener("change", (e) => {
    if (e.target.id !== "stGym") return;
    gym = clip(e.target.value, 60); save(); share(); draw();
  });
  $("#statusPanel")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-st-see]")) return showGym(gym);
    if (e.target.closest("[data-st-post]")) return spotPost(gym);
    if (e.target.closest("[data-st-done]")) { setStatus(gym ? "gym" : "online"); return toast("Nice. Have a good session."); }
    const w = e.target.closest("[data-online]");
    if (w) { const p = people().find((x) => x.key === w.dataset.online); if (p && p.mid) openMember(p.mid); else if (p) toast(`${p.name} · ${statusOf(p.st).line}`); }
  });
  setInterval(() => {                        // the ask ends by itself; the countdown stays honest
    if (status !== "spot") return;
    if (spotUntil < Date.now()) { setStatus(gym ? "gym" : "online"); toast("Your spotter ask ended. Ask again any time."); }
    else drawPanel();
  }, 30000);
  $("#onlineList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-online]"); if (!b) return;
    const p = people().find((x) => x.key === b.dataset.online); if (!p) return;
    if (p.mid) return openMember(p.mid);
    toast(p.you ? "Pick a status so people know what you're up to." : `${p.name} · ${statusOf(p.st).line}`);
  });

  /* ── connect to the room (when this view can) ── */
  (async () => {
    const use = window.claude && window.claude.use;
    if (!use) return;
    try { [room, user] = await Promise.all([use("room"), use("user")]); } catch (_e) { room = null; }
    if (!room) { $("#onlineNote").hidden = false; return; }
    share();
    room.onPeers((ch) => {
      peers = ch.peers;
      const ids = [...new Set(peers.filter((p) => p.by && !p.isMe && !names.has(p.by)).map((p) => p.by))];
      if (user && ids.length) {
        ids.forEach((id) => names.set(id, ""));
        user.profiles(ids).then((r) => { ids.forEach((id) => names.set(id, (r[id] && r[id].name) || "")); draw(); }).catch(() => {});
      }
      draw();
    }, () => { room = null; peers = []; $("#onlineNote").hidden = false; draw(); });
  })();

  draw();
  return { refresh() { share(); draw(); } };
}
