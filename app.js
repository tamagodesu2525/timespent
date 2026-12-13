// Our Time — shows how long it has been since two dates.
// Elapsed time is recomputed as (now - date) on every render, so it is correct
// whenever the app is opened, even after the phone was off.

// Splash: shown when the app is opened fresh, not on reloads within the same session
(function splash() {
  const el = document.getElementById("splash");
  if (!el) return;
  if (sessionStorage.getItem("splashShown")) { el.remove(); return; }
  sessionStorage.setItem("splashShown", "1");
  let gone = false;
  const hide = () => {
    if (gone) return;
    gone = true;
    el.classList.add("hide");
    setTimeout(() => el.remove(), 700);
  };
  setTimeout(hide, 1800);
  el.addEventListener("click", hide);
})();

const STORAGE_KEY = "futari-no-hako:dates";
const DEFAULTS = { met: "", decided: "" };

function loadDates() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}
function saveDates(dates) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(dates));
}

// "YYYY-MM-DDTHH:MM:SS" in local time (same format as <input type="datetime-local">)
function localStamp(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function pad(n) { return String(n).padStart(2, "0"); }

function render() {
  const dates = loadDates();
  const now = new Date();
  document.querySelectorAll(".clock").forEach((el) => {
    const value = dates[el.dataset.key];
    el.querySelector(".running").hidden = !value;
    el.querySelector(".empty").hidden = !!value;
    if (!value) {
      el.querySelector(".label").textContent = el.dataset.past;
      return;
    }
    const e = TimeCalc.elapsed(new Date(value), now);
    el.querySelector(".label").textContent = e.future ? el.dataset.future : el.dataset.past;
    el.querySelector(".num").textContent = e.days.toLocaleString("en-US");
    el.querySelector(".unit").textContent = e.days === 1 ? "day" : "days";
    el.querySelector(".hms").textContent = `${pad(e.h)}:${pad(e.m)}:${pad(e.s)}`;
    el.querySelector(".ymd").textContent = TimeCalc.ymdText(e);
  });
}

// Redraw every second, aligned to the second boundary (no drift accumulates)
function tick() {
  render();
  setTimeout(tick, 1000 - (Date.now() % 1000));
}
tick();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { render(); keepAwake(); }
});

// Settings
const dialog = document.getElementById("settings");
const form = document.getElementById("settings-form");
function openSettings() {
  const dates = loadDates();
  form.met.value = dates.met;
  form.decided.value = dates.decided;
  dialog.showModal();
}
document.getElementById("open-settings").addEventListener("click", openSettings);
// Save on submit (synchronous), not on the dialog's later "close" event
form.addEventListener("submit", (e) => {
  if (e.submitter?.value === "save") {
    saveDates({ met: form.met.value, decided: form.decided.value });
    render();
  }
});
// Enter the day we met right on the clock screen (time is optional)
document.getElementById("met-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  if (!f.date.value) return;
  saveDates({ ...loadDates(), met: `${f.date.value}T${f.time.value || "00:00"}:00` });
  render();
  document.querySelector('.clock[data-key="met"]').classList.add("begin");
});

// The Together button and the vows live in ceremony.js

// Warn when opened outside the home-screen app (e.g. a Safari tab)
const standalone =
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (!standalone) {
  const n = document.getElementById("notice");
  n.textContent = "Tap Share → “Add to Home Screen”, then open it from the icon";
  n.hidden = false;
}

// Keep the screen on while used as a desk clock (where supported)
let wakeLock = null;
async function keepAwake() {
  try {
    if ("wakeLock" in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    }
  } catch { /* unsupported or denied: ignore */ }
}
keepAwake();

// Show which version is cached (the cache name set in sw.js)
caches?.keys?.().then((keys) => {
  document.getElementById("version").textContent = keys.length ? keys.sort().at(-1) : "online";
});

// Offline support. When a new version has been downloaded, reload once to show it
// (never in the middle of the ceremony).
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((reg) => reg.update())
    .catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    const inCeremony = !document.getElementById("ceremony")?.hidden;
    if (!hadController || reloaded || inCeremony) return;
    reloaded = true;
    location.reload();
  });
}
