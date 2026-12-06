/* Spot Me as an app: offline support, the "add to home screen" prompt, and app-only touches.
   Nothing here is needed for the site to work; every step quietly does nothing where it can't run. */
const $ = (s) => document.querySelector(s);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const framed = window.top !== window.self;          // inside a preview frame (e.g. the Claude artifact viewer)
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const DISMISS = "spotme.installDismissed";
if (standalone) document.documentElement.classList.add("is-app");

/* offline + instant start */
if ("serviceWorker" in navigator && !framed && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

/* home-screen shortcut "Log a workout" lands on #log */
if (location.hash === "#log") {
  history.replaceState(null, "", "#feed");
  addEventListener("load", () => setTimeout(() => document.querySelector("[data-log]")?.click(), 300));
}

/* install banner */
const banner = $("#installBanner");
let deferred = null;
const dismissed = () => { try { return localStorage.getItem(DISMISS) === "1"; } catch (_e) { return false; } };
function show(mode) {
  if (!banner || standalone || framed || dismissed()) return;
  banner.dataset.mode = mode;
  $("#installGo").textContent = mode === "ios" ? "How" : "Install";
  banner.hidden = false;
}
function hide(remember) {
  if (banner) banner.hidden = true;
  if (remember) try { localStorage.setItem(DISMISS, "1"); } catch (_e) { /* private mode */ }
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; show("prompt"); });
addEventListener("appinstalled", () => { hide(true); const t = $("#toast"); if (t) { t.textContent = "Spot Me is on your home screen."; t.classList.add("is-on"); setTimeout(() => t.classList.remove("is-on"), 3200); } });
if (ios && !standalone) show("ios");

$("#installGo")?.addEventListener("click", async () => {
  if (banner.dataset.mode === "ios") { $("#installSteps").hidden = !$("#installSteps").hidden; return; }
  if (!deferred) return;
  deferred.prompt();
  const { outcome } = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
  deferred = null;
  if (outcome === "accepted") hide(true);
});
$("#installX")?.addEventListener("click", () => hide(true));
