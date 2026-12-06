// Our Time — shows how long it has been since two dates.
// Elapsed time is recomputed as (now - date) on every render, so it is correct
// whenever the app is opened, even after the phone was off.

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

// Calendar difference in years / months / days
function calendarDiff(from, to) {
  let y = to.getFullYear() - from.getFullYear();
  let m = to.getMonth() - from.getMonth();
  let d = to.getDate() - from.getDate();
  const timeBefore =
    to.getHours() * 3600 + to.getMinutes() * 60 + to.getSeconds() <
    from.getHours() * 3600 + from.getMinutes() * 60 + from.getSeconds();
  if (timeBefore) d -= 1;
  if (d < 0) {
    m -= 1;
    d += new Date(to.getFullYear(), to.getMonth(), 0).getDate();
  }
  if (m < 0) { y -= 1; m += 12; }
  return { y, m, d };
}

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
    const start = new Date(value);
    const future = start > now;
    const [a, b] = future ? [now, start] : [start, now];
    const totalSec = Math.floor((b - a) / 1000);
    const days = Math.floor(totalSec / 86400);
    const rest = totalSec % 86400;
    el.querySelector(".label").textContent = future ? el.dataset.future : el.dataset.past;
    el.querySelector(".num").textContent = days.toLocaleString("en-US");
    el.querySelector(".unit").textContent = days === 1 ? "day" : "days";
    el.querySelector(".hms").textContent =
      `${pad(Math.floor(rest / 3600))}:${pad(Math.floor((rest % 3600) / 60))}:${pad(rest % 60)}`;
    const { y, m, d } = calendarDiff(a, b);
    const unit = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    el.querySelector(".ymd").textContent =
      [y && unit(y, "year"), (y || m) && unit(m, "month"), unit(d, "day")].filter(Boolean).join(" ");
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

// The Together button: the second clock starts from the moment it is pressed.
const confirmDialog = document.getElementById("confirm");
document.getElementById("together").addEventListener("click", () => confirmDialog.showModal());
confirmDialog.querySelector("form").addEventListener("submit", (e) => {
  if (e.submitter?.value === "start") {
    saveDates({ ...loadDates(), decided: localStamp(new Date()) });
    const clock = document.querySelector('.clock[data-key="decided"]');
    render();
    clock.classList.add("begin");
  }
});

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

// Offline support
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}
