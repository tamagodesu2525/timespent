// The Together ceremony:
//   1. Four quote cards, turned one at a time
//   2. Partner says the vow in Japanese          → checked
//   3. I say the vow in English                  → checked
//   4. Both hold one circle each for 3 seconds   → the second clock starts now,
//                                                   and both recordings are saved
// Nothing is saved until step 4 completes. Recordings stay on this device (IndexedDB).

// ---- Settings for the ceremony ------------------------------------------
const DEBUG = true;          // debug button + rehearsal; turn off in the next version
const HOLD_MS = 3000;
const PASS = 0.85;           // how close the words must be (0–1)
const MAX_TRIES = 3;         // after this many misses, allow "keep this recording"
const MAX_LISTEN_MS = 15000; // stop listening after this long

const VOWS = [
  {
    key: "ja", lang: "ja-JP", who: "Partner", title: "In Japanese",
    text: "最悪の時も愛し続けます",
    accept: ["最悪の時も愛し続けます", "さいあくのときもあいしつづけます"],
  },
  {
    key: "en", lang: "en-US", who: "Me", title: "In English",
    text: "Even in the worst of times, I will keep loving you.",
    accept: ["Even in the worst of times, I will keep loving you."],
  },
];

// ---- Local storage for recordings (IndexedDB) -----------------------------
const VowDB = (() => {
  let dbp;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open("timespent", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("vows");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction("vows", mode);
      const req = fn(t.objectStore("vows"));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: (k, v) => run("readwrite", (s) => s.put(v, k)),
    get: (k) => run("readonly", (s) => s.get(k)),
    del: (k) => run("readwrite", (s) => s.delete(k)),
  };
})();
// Ask the browser to keep our data even when storage is tight
navigator.storage?.persist?.().catch(() => {});

// ---- Matching what was heard against the vow ------------------------------
function normalizeText(s) {
  return s.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s\p{P}\p{S}]/gu, "");
}
function similarity(a, b) {
  a = normalizeText(a); b = normalizeText(b);
  if (!a.length && !b.length) return 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
const bestScore = (heard, accept) => Math.max(...accept.map((t) => similarity(heard, t)));

// ---- Debug log ------------------------------------------------------------
const $ = (id) => document.getElementById(id);
function dlog(msg) {
  if (!DEBUG) return;
  const el = $("debug-log");
  el.textContent += `[${new Date().toTimeString().slice(0, 8)}] ${msg}\n`;
  el.scrollTop = el.scrollHeight;
}

// ---- Screens --------------------------------------------------------------
const overlay = $("ceremony");
function showStep(name) {
  overlay.querySelectorAll(".step").forEach((s) => (s.hidden = s.dataset.step !== name));
}
function bloom() {
  const b = document.createElement("div");
  b.className = "bloom";
  for (let i = 0; i < 24; i++) {
    const p = document.createElement("i");
    const a = (i / 24) * Math.PI * 2;
    p.style.setProperty("--x", `${Math.cos(a) * (90 + Math.random() * 90)}px`);
    p.style.setProperty("--y", `${Math.sin(a) * (90 + Math.random() * 90)}px`);
    p.style.animationDelay = `${Math.random() * 0.2}s`;
    p.style.background = i % 2 ? "var(--orange)" : "var(--teal)";
    b.appendChild(p);
  }
  overlay.appendChild(b);
  setTimeout(() => b.remove(), 2200);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Step 1: hold two circles together for 3 seconds ----------------------
function holdTogether() {
  showStep("hold");
  const buttons = [...overlay.querySelectorAll(".hold")];
  const rings = overlay.querySelectorAll(".hold .ring");
  const held = new Map();
  let t0 = null;
  const setProgress = (p) => rings.forEach((r) => (r.style.strokeDashoffset = String(1 - p)));
  setProgress(0);

  return new Promise((resolve) => {
    let done = false;
    function frame(now) {
      if (done || t0 === null) return;
      const p = Math.min(1, (now - t0) / HOLD_MS);
      setProgress(p);
      if (p >= 1) { done = true; cleanup(); dlog("HOLD complete"); resolve(); }
      else requestAnimationFrame(frame);
    }
    function update() {
      if (held.size === 2 && t0 === null) { t0 = performance.now(); requestAnimationFrame(frame); }
      if (held.size < 2 && t0 !== null) { t0 = null; setProgress(0); }
    }
    const handlers = buttons.map((btn, i) => {
      const down = (e) => {
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch {}
        held.set(i, e.pointerId); btn.classList.add("on"); update();
      };
      const up = (e) => {
        if (held.get(i) !== e.pointerId) return;
        held.delete(i); btn.classList.remove("on"); update();
      };
      btn.addEventListener("pointerdown", down);
      ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => btn.addEventListener(t, up));
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
      return { btn, down, up };
    });
    function cleanup() {
      handlers.forEach(({ btn, down, up }) => {
        btn.removeEventListener("pointerdown", down);
        ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => btn.removeEventListener(t, up));
        btn.classList.remove("on");
      });
    }
  });
}

// ---- Step 2/3: say the vow ------------------------------------------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const MIME = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/aac"]
  .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));

// Record and recognize at the same time. Resolves with { text, blob }.
async function listenOnce(lang) {
  let stream, recorder, chunks = [];
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream, MIME ? { mimeType: MIME } : undefined);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start();
    dlog(`REC start ${lang} (${recorder.mimeType})`);
  } catch (e) {
    dlog(`REC error: ${e.name} ${e.message}`);
  }
  const recStopped = new Promise((res) => {
    if (!recorder) return res(null);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: recorder.mimeType });
      dlog(`REC stop: ${Math.round(blob.size / 1024)} KB`);
      res(blob.size ? blob : null);
    };
  });

  const heard = $("vow-heard");
  let text = "";
  if (SR) {
    await new Promise((res) => {
      const r = new SR();
      r.lang = lang; r.interimResults = true; r.continuous = false;
      const timer = setTimeout(() => { try { r.stop(); } catch {} }, MAX_LISTEN_MS);
      r.onresult = (e) => {
        text = [...e.results].map((x) => x[0].transcript).join("");
        if (DEBUG) heard.textContent = text;
      };
      r.onerror = (e) => dlog(`RECOG error: ${e.error}`);
      r.onend = () => { clearTimeout(timer); res(); };
      try { r.start(); dlog(`RECOG start ${lang}`); } catch (e) { dlog(`RECOG start error: ${e.message}`); res(); }
      $("vow-stop").onclick = () => { try { r.stop(); } catch {} };
    });
  } else {
    dlog("RECOG not available → stop by button");
    await new Promise((res) => {
      const timer = setTimeout(res, MAX_LISTEN_MS);
      $("vow-stop").onclick = () => { clearTimeout(timer); res(); };
    });
  }
  if (recorder?.state === "recording") recorder.stop();
  const blob = await recStopped;
  dlog(`HEARD "${text}"`);
  return { text, blob };
}

async function sayVow(vow, rehearsal) {
  showStep("vow");
  $("vow-who").textContent = `${vow.title} · ${vow.who}`;
  $("vow-text").textContent = vow.text;
  const status = $("vow-status");
  const speak = $("vow-speak"), stop = $("vow-stop"), keep = $("vow-keep"), force = $("vow-force");
  const player = $("vow-player");
  let tries = 0;
  vow._last = null;
  keep.hidden = true; player.hidden = true; $("vow-score").textContent = "";
  status.textContent = "Tap “Speak”, then say the words above.";

  for (;;) {
    speak.hidden = false; stop.hidden = true; $("vow-heard").textContent = "";
    // Wait for Speak (or Keep / Force from a previous try)
    const choice = await new Promise((res) => {
      speak.onclick = () => res("speak");
      keep.onclick = () => res("keep");
      force.onclick = () => res("force");
    });
    if (choice === "keep" || choice === "force") {
      if (!vow._last) { dlog("FORCE ignored: nothing recorded yet"); continue; }
      if (choice === "force") dlog("FORCE pass (debug)");
      return finishVow(vow, vow._last, rehearsal, choice);
    }
    speak.hidden = true; stop.hidden = false; keep.hidden = true; player.hidden = true;
    status.textContent = "Listening…";
    const { text, blob } = await listenOnce(vow.lang);
    stop.hidden = true;
    const score = SR ? bestScore(text, vow.accept) : 0;
    vow._last = { text, blob, score };
    if (DEBUG) $("vow-score").textContent = `match ${(score * 100).toFixed(0)}% (pass ≥ ${PASS * 100}%)`;
    dlog(`SCORE ${(score * 100).toFixed(0)}%  tries=${tries + 1}`);

    if (!blob) { status.textContent = "Couldn’t record. Please try again."; continue; }
    if (SR && score >= PASS) return finishVow(vow, vow._last, rehearsal, "pass");

    tries++;
    player.src = URL.createObjectURL(blob); player.hidden = false;
    if (!SR || tries >= MAX_TRIES) {
      status.textContent = SR
        ? "Still not matching. Listen, and keep this recording if it’s right."
        : "Listen back. Keep it if it’s right.";
      keep.hidden = false;
    } else {
      status.textContent = "That didn’t quite match. Please try once more.";
    }
  }
}

async function finishVow(vow, last, rehearsal, how) {
  $("vow-player").hidden = true; $("vow-keep").hidden = true;
  $("vow-status").textContent = "Thank you.";
  dlog(`VOW ok ${vow.key} (${how})`);
  bloom();
  await wait(1200);
  return { ...last, how };
}

// ---- The whole ceremony ---------------------------------------------------
// Quote cards, turned one at a time; the last one leads on to the vows
function askReady() {
  showStep("intro");
  const deck = $("deck");
  const cards = [...deck.querySelectorAll(".qcard")];
  const dots = $("qdots");
  dots.innerHTML = cards.map(() => "<i></i>").join("");
  let i = 0;
  function show() {
    cards.forEach((c, k) => {
      c.classList.toggle("gone", k < i);
      c.classList.toggle("current", k === i);
      c.style.zIndex = String(cards.length - k);
    });
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
    const last = i === cards.length - 1;
    $("intro-yes").style.visibility = last ? "visible" : "hidden";
    $("intro-hint").style.visibility = last ? "hidden" : "visible";
  }
  const go = (d) => { i = Math.max(0, Math.min(cards.length - 1, i + d)); show(); };
  let x0 = null;
  deck.onpointerdown = (e) => { x0 = e.clientX; };
  deck.onpointerup = (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0; x0 = null;
    if (dx < -40) go(1); else if (dx > 40) go(-1); else if (Math.abs(dx) < 10) go(1);
  };
  deck.onpointercancel = () => { x0 = null; };
  show();
  return new Promise((res) => ($("intro-yes").onclick = res));
}

async function startCeremony({ rehearsal = false } = {}) {
  overlay.hidden = false;
  overlay.classList.toggle("rehearsal", rehearsal);
  $("debug-log").textContent = "";
  dlog(`START rehearsal=${rehearsal} SR=${!!SR} mime=${MIME} online=${navigator.onLine}`);

  await askReady();
  const said = {};
  for (const v of VOWS) said[v.key] = await sayVow(v, rehearsal);

  await holdTogether();
  const at = localStamp(new Date());
  if (!rehearsal) {
    saveDates({ ...loadDates(), decided: at });
    for (const v of VOWS) {
      const r = said[v.key];
      await VowDB.put(v.key, {
        audio: await r.blob.arrayBuffer(), type: r.blob.type,
        heard: r.text, score: r.score, how: r.how, at,
      });
    }
    dlog(`SAVED decided=${at} + ${VOWS.length} recordings`);
  } else {
    dlog("(rehearsal) nothing saved");
  }
  bloom();
  await wait(1400);

  showStep("done");
  await new Promise((res) => ($("ceremony-close").onclick = res));
  overlay.hidden = true;
  render();
  document.querySelector('.clock[data-key="decided"]').classList.add("begin");
}

// ---- Settings: listen to our vows -----------------------------------------
async function fillVowPlayers() {
  const box = $("vow-list");
  box.innerHTML = "";
  for (const v of VOWS) {
    const rec = await VowDB.get(v.key);
    if (!rec) continue;
    const row = document.createElement("div");
    row.className = "vow-row";
    const label = document.createElement("p");
    label.textContent = `${v.title} · ${v.who}`;
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.src = URL.createObjectURL(new Blob([rec.audio], { type: rec.type }));
    row.append(label, audio);
    if (DEBUG) {
      const del = document.createElement("button");
      del.type = "button"; del.className = "link"; del.textContent = "Delete (debug)";
      del.onclick = async () => { await VowDB.del(v.key); fillVowPlayers(); };
      row.append(del);
    }
    box.append(row);
  }
  $("vow-section").hidden = !box.children.length;
}

// ---- Wiring -----------------------------------------------------------------
$("together").addEventListener("click", () => startCeremony());
$("open-settings").addEventListener("click", fillVowPlayers);
$("ceremony-cancel").addEventListener("click", () => location.reload());
if (DEBUG) {
  $("debug-toggle").hidden = false;
  $("debug-toggle").addEventListener("click", () => $("debug-panel").toggleAttribute("hidden"));
  $("debug-copy").addEventListener("click", () =>
    navigator.clipboard.writeText($("debug-log").textContent).catch(() => {}));
  $("vow-force").hidden = false;
  $("rehearsal-link").hidden = false;
  $("rehearsal-link").addEventListener("click", (e) => {
    e.preventDefault();
    $("settings").close();
    startCeremony({ rehearsal: true });
  });
}
