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
  { key: "s-h1", mid: "h1", name: "Maya L.", level: "intermediate", st: "gym", where: "Iron Works" },
  { key: "s-h2", mid: "h2", name: "Dev P.", level: "advanced", st: "spot", where: "Forge Barbell Club" },
  { key: "s-h4", mid: "h4", name: "Rhea K.", level: "elite", st: "online", where: "" },
];

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, n);

export function initOnline(ctx) {
  const { $, esc, initials, openMember, toast, getMe } = ctx;
  let room = null, user = null, peers = [];
  const names = new Map();      // user id → Claude profile name, resolved on this page
  let status = "online";
  try { status = statusOf(localStorage.getItem(KEY)).id; } catch (_e) { /* private window: default */ }

  /* ── what this page shares about its viewer ── */
  function myPresence() {
    const me = getMe();
    return { n: me && me.name ? clip(shortName(me.name), 40) : "", lv: (me && me.level) || "", st: status, mid: LIVE && me ? clip(me.id, 64) : "" };
  }
  function share() { if (room) room.presence(myPresence()).catch(() => {}); }

  /* ── the strip ── */
  function people() {
    const me = getMe();
    const you = { key: "you", you: true, name: "You", level: (me && me.level) || "", st: status, mid: me ? "me" : "" };
    const seen = new Set();
    const live = [];
    for (const p of peers) {
      if (p.kind !== "viewer" || p.isMe) continue;           // your other tabs are still you
      const id = p.by || p.peer;
      if (seen.has(id)) continue;                            // one person, several tabs: show once
      seen.add(id);
      const pr = p.presence || {};
      const lv = levelById(String(pr.lv || "")) ? String(pr.lv) : "";
      live.push({ key: "p-" + id, name: clip(pr.n, 40) || names.get(p.by) || "Someone", level: lv, st: statusOf(String(pr.st || "")).id, mid: LIVE ? clip(pr.mid, 64) : "", guest: p.guest });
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
      const line = p.you ? st.name : p.sample && p.where && p.st === "gym" ? `At ${p.where}` : st.line;
      const lv = p.level ? `<span class="dot ${esc(p.level)}" aria-hidden="true"></span>` : "";
      return `<li><button type="button" class="on-person st-${esc(p.st)}${p.you ? " is-you" : ""}" data-online="${esc(p.key)}" aria-label="${esc(p.name)}, ${esc(line)}">
        <span class="avatar on-av">${esc(initials(p.you ? (getMe() && getMe().name) || "You" : p.name))}${lv}<i class="on-dot" aria-hidden="true"></i></span>
        <span class="on-name">${esc(p.name)}</span>
        <span class="on-line">${esc(line)}</span></button></li>`;
    }).join("");
    $("#myStatus").querySelectorAll("[data-st]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.st === status)));
  }

  $("#myStatus").innerHTML = STATUSES.map((s) => `<button type="button" data-st="${s.id}" aria-pressed="${s.id === status}">${esc(s.name)}</button>`).join("");
  $("#myStatus").addEventListener("click", (e) => {
    const b = e.target.closest("[data-st]"); if (!b) return;
    status = statusOf(b.dataset.st).id;
    try { localStorage.setItem(KEY, status); } catch (_e) { /* fine: it just won't be remembered */ }
    share(); draw();
    toast(status === "spot" ? "People online can see you need a spotter." : status === "gym" ? "You're showing as at the gym." : "You're showing as online.");
  });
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
