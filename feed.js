// Hero-Hintergrund: so sähe ein Lauf der drei Werkzeuge aus. Rein dekorativ (aria-hidden).
// Zeilen mit "#" = Kopf, "+" = erledigt (Akzentfarbe).
const FEEDS = {
  syncie: [
    "# syncie  profile Photos -> Google Drive",
    "  scan    4 812 files, 23 changed",
    "  up      2026/11/IMG_4102.jpg        3.4 MB",
    "  up      2026/11/IMG_4103.jpg        3.1 MB",
    "  up      2026/11/VID_0412.mp4      182.0 MB",
    "  skip    Lightroom/catalog.lrcat   (locked)",
    "  bin     3 files kept until 28.02.2027",
    "+ done    23 files, 241 MB, 0 errors, 1m 48s",
    "# syncie  profile Work -> USB  E:\\",
    "  scan    12 390 files, 7 changed",
    "  copy    invoices/2026-11.pdf         0.2 MB",
    "  copy    projects/web/index.html      0.1 MB",
    "  keep    one-way: drafts/ untouched",
    "+ done    7 files, 0 errors, 9s",
  ],
  buggie: [
    "# buggie  Pixel 8, Android 15",
    "  adb     connected over Wi-Fi",
    "  app     com.example.shop 4.2.1",
    "  logcat  cleared",
    "  rec     screen recording started",
    "  shot    screenshot_01.png saved",
    "  shot    screenshot_02.png saved",
    "  rec     recording_01.mp4 saved (0:42)",
    "  logcat  logcat_01.txt saved (1 204 lines)",
    "  report  title: Cart total wrong after coupon",
    "+ copied  report to clipboard + run folder",
  ],
  speechpilot: [
    "# speechpilot  dictation on",
    "  heard   thanks for waiting comma one moment please full stop",
    "  typed   Thanks for waiting, one moment please.",
    "  /hi     Hi! How can I help you today?",
    "  /ship   Your order ships within 2 working days.",
    "  heard   new line see you tomorrow exclamation mark",
    "  typed   See you tomorrow!",
    "+ count   38 messages today",
  ],
};

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cols = [...document.querySelectorAll("[data-feed]")];
const btn = document.querySelector(".pause");
const MAX = 40;
let timer = null;
let tick = 0;

function add(col, i) {
  const lines = FEEDS[col.dataset.feed];
  const text = lines[i % lines.length];
  const p = document.createElement("p");
  if (text[0] === "#") p.className = "kopf";
  if (text[0] === "+") p.className = "ok";
  p.textContent = text.slice(2);
  col.append(p);
  if (col.children.length > MAX) col.firstElementChild.remove();
}

// Startbild: jede Spalte schon gefüllt, versetzt, damit nicht alle gleich aussehen
cols.forEach((col, c) => { for (let i = 0; i < 26; i++) add(col, i + c * 3); });

function step() {
  tick++;
  const c = tick % cols.length;                // reihum eine Spalte weiter
  const col = cols[c];
  col.dataset.i = (+col.dataset.i || 26 + c * 3) + 1;
  add(col, +col.dataset.i);
}

function play(on) {
  clearInterval(timer);
  timer = on ? setInterval(step, 650) : null;
  btn.setAttribute("aria-pressed", String(!on));
  btn.textContent = on ? btn.dataset.pause : btn.dataset.play;
}

if (still) btn.hidden = true;
else {
  let paused = false;
  play(true);
  btn.addEventListener("click", () => { paused = !paused; play(!paused); });
  document.addEventListener("visibilitychange", () => { if (!paused) play(!document.hidden); });
}
