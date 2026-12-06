// ふたりの時間 — 記念日からの経過時間を表示するだけのアプリ。
// 時間は「いまの時刻 − 記念日」を毎回計算し直すので、電源が切れていても開けば正しい値になる。

const STORAGE_KEY = "futari-no-hako:dates";
const DEFAULTS = { met: "2020-01-01T00:00", decided: "2026-01-01T00:00" };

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
const hasSavedDates = () => localStorage.getItem(STORAGE_KEY) !== null;

const pad = (n) => String(n).padStart(2, "0");

// 年・ヶ月・日（カレンダー基準）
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
    const start = new Date(dates[el.dataset.key]);
    const future = start > now;
    const [a, b] = future ? [now, start] : [start, now];
    const totalSec = Math.floor((b - a) / 1000);
    const days = Math.floor(totalSec / 86400);
    const rest = totalSec % 86400;
    el.classList.toggle("future", future);
    el.querySelector(".num").textContent = days.toLocaleString("ja-JP");
    el.querySelector(".hms").textContent =
      `${pad(Math.floor(rest / 3600))}:${pad(Math.floor((rest % 3600) / 60))}:${pad(rest % 60)}`;
    const { y, m, d } = calendarDiff(a, b);
    el.querySelector(".ymd").textContent =
      [y && `${y}年`, (y || m) && `${m}ヶ月`, `${d}日`].filter(Boolean).join(" ");
  });
}

// 1秒ごとに描き直す（毎回計算し直すので、ずれは溜まらない）
function tick() {
  render();
  setTimeout(tick, 1000 - (Date.now() % 1000));
}
tick();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { render(); keepAwake(); }
});

// 設定
const dialog = document.getElementById("settings");
const form = document.getElementById("settings-form");
function openSettings() {
  const dates = loadDates();
  form.met.value = dates.met;
  form.decided.value = dates.decided;
  dialog.showModal();
}
document.getElementById("open-settings").addEventListener("click", openSettings);
dialog.addEventListener("close", () => {
  if (dialog.returnValue === "save" && form.met.value && form.decided.value) {
    saveDates({ met: form.met.value, decided: form.decided.value });
    render();
  }
});
if (!hasSavedDates()) openSettings();

// ホーム画面以外（Safariのタブなど）で開いたら知らせる
const standalone =
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (!standalone) {
  const n = document.getElementById("notice");
  n.textContent = "共有ボタン →「ホーム画面に追加」して、アイコンから開いてください";
  n.hidden = false;
}

// 置き時計として使うとき、画面が消えないようにする（対応端末のみ）
let wakeLock = null;
async function keepAwake() {
  try {
    if ("wakeLock" in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    }
  } catch { /* 非対応・拒否時は何もしない */ }
}
keepAwake();

// オフライン対応
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
}
