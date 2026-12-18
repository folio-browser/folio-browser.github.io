// Folio site: the wallpaper you pick recolors the whole page, with the same palette code Folio runs
// (FolioTheme.palette and lightVersion, browser/components/folio-settings/content/folio-theme.js).
document.documentElement.classList.remove("no-js");
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = matchMedia("(max-width: 860px)");

const WALLS = {
  lake: { name: "Misty morning by Bohinj lake", img: "img/paint-lake.webp" },
  sunset: { name: "My god is here and here I wait, DeeAshley", img: "img/paint-sunset.webp" },
  stars: { name: "Purple starry sky night view", img: "img/paint-stars.webp" },
  dnieper: { name: "Moonlit Night on the Dnieper, Kuindzhi", img: "img/paint-dnieper.webp" },
  sand: { name: "Ripples form patterns, orange sands", img: "img/paint-sand.webp" },
};

// ---- Folio's palette (ported 1:1 where it matters: hue buckets, lifted accent, dark sidebar, 4.5:1 contrast) ----
const lum = (rgb) => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const hex = (a) => "#" + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function palette(img) {
  const N = 48, c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, N, N);
  const px = ctx.getImageData(0, 0, N, N).data;
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let ar = 0, ag = 0, ab = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    ar += r; ag += g; ab += b; n++;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (s < 0.12 || l < 0.12 || l > 0.92) continue;
    let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const bk = buckets[Math.floor(h / 30)], w = s * (1 - Math.abs(2 * l - 1) * 0.5);
    bk.w += w; bk.r += r * w; bk.g += g * w; bk.b += b * w;
  }
  const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
  const toRgb = (r, g, b) => [r, g, b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255));
  const mono = best.w / n < 0.01;
  let accent = mono ? [212, 212, 216] : toRgb(best.r / best.w, best.g / best.w, best.b / best.w);
  if (!mono) {
    const [r, g, b] = accent.map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const L = 0.64, S = Math.max(0.55, Math.min(0.95, s));
    const C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs(((h / 60) % 2) - 1)), m = L - C / 2;
    const [r1, g1, b1] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
    accent = toRgb(r1 + m, g1 + m, b1 + m);
  }
  const avg = [ar / n, ag / n, ab / n].map(v => v * 255);
  const side = avg.map((v, i) => Math.round(v * 0.28 + [16, 15, 20][i] * 0.72));
  for (let i = 0; i < 20 && contrast(accent, side) < 4.5; i++) accent = accent.map(v => Math.round(v + (255 - v) * 0.1));
  return { accent, side, avg };
}
// The light page: paper from the wallpaper (Folio's lightVersion recipe), and an accent deep enough for 4.5:1 on it.
function pagePalette(p) {
  const paper = p.avg.map(v => 242 * 0.78 + v * 0.22);
  const paper2 = paper.map(v => v - 16);
  let a = p.accent;
  for (let i = 0; i < 30 && (contrast(a, paper) < 4.8); i++) a = a.map(v => v * 0.9);
  const soft = paper.map(v => v * 0.32);
  return { paper, paper2, accent: a, soft };
}
const cache = new Map();
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
// Dark is the default (it is how Folio looks, and see-through Folio asks sites for dark); light follows the system.
const lightMq = matchMedia("(prefers-color-scheme: light)");
let lastSrc = null, lastCaption = null;
async function applyWall(src, caption) {
  lastSrc = src; if (caption) lastCaption = caption;
  let p = cache.get(src);
  if (!p) { p = palette(await loadImg(src)); cache.set(src, p); }
  if (src !== lastSrc) return;
  const set = (k, v) => root.style.setProperty(k, v);
  if (lightMq.matches) {
    const q = pagePalette(p);
    set("--paper", hex(q.paper)); set("--paper-2", hex(q.paper2)); set("--ink", "#121115"); set("--soft", hex(q.soft));
    set("--accent", hex(q.accent)); set("--accent-ink", "#ffffff");
    set("--field", hex(p.side)); set("--field-ink", "#f2f0f6"); set("--glow", hex(p.accent));
    $("meta[name=theme-color]")?.setAttribute("content", hex(q.paper));
  } else {
    // Folio's own dark palette: the sidebar color as paper, its accent (already 4.5:1 on it) for the action.
    const paper = p.side, paper2 = p.side.map(v => v + (255 - v) * 0.06), field = p.side.map(v => v * 0.72);
    set("--paper", hex(paper)); set("--paper-2", hex(paper2)); set("--ink", "#ffffff"); set("--soft", "#ebe9f0"); // all text white (2026-11-27)
    set("--accent", hex(p.accent)); set("--accent-ink", "#ffffff"); // white on every button (2026-11-27)
    set("--field", hex(field)); set("--field-ink", "#f2f0f6"); set("--glow", hex(p.accent));
    $("meta[name=theme-color]")?.setAttribute("content", hex(paper));
  }
  set("--mock-side", p.side.join(","));
  set("--mock-accent", hex(p.accent));
  set("--mock-wall", `url("${src}")`);
  if (caption) $("#stageCaption").textContent = caption;
}
lightMq.addEventListener("change", () => lastSrc && applyWall(lastSrc, lastCaption));

// ---- picking a wallpaper ----
let current = "lake", activeStage = "shot";
function showShot(key) {
  for (const img of $$("#shots img")) img.classList.toggle("on", img.dataset.key === key);
}
function pick(key) {
  current = key;
  $(".own").classList.remove("on");
  $("#stage").classList.remove("ownpic");
  for (const b of $$("#picks button")) b.setAttribute("aria-pressed", String(b.dataset.key === key));
  showShot(key);
  $("#stage").classList.toggle("ui", activeStage === "ui");
  applyWall(WALLS[key].img, WALLS[key].name);
}
let userPicked = false;
for (const b of $$("#picks button")) b.addEventListener("click", () => { userPicked = true; pick(b.dataset.key); stopCycle(); });
// Phones: the stage is far up the page, so the picker carries its own copy of the shot (2026-12-12).
const pickPrev = (() => {
  const picks = $("#picks"); if (!picks) return null;
  const box = document.createElement("div"); box.className = "pick-preview";
  const im = document.createElement("img"); im.className = "pp-shot"; im.alt = ""; im.decoding = "async";
  im.src = $('#shots img[data-key="lake"]').getAttribute("src");
  const own = document.createElement("div"); own.className = "pp-own";   // your picture + Folio's real window over it
  box.append(im, own); picks.before(box); return box;
})();
function previewShot(key) {
  if (!pickPrev) return;
  const im = $(".pp-shot", pickPrev);
  const src = $(`#shots img[data-key="${key}"]`)?.getAttribute("src"); if (!src) return;
  if (!pickPrev.classList.contains("is-own") && im.getAttribute("src") === src) return;
  pickPrev.classList.add("swap");
  setTimeout(() => { im.src = src; pickPrev.classList.remove("is-own"); pickPrev.classList.remove("swap"); }, 180);
}
// Your own picture in the picker's preview (2026-12-12, Sammy: "the colors changed but the browser picture stayed the blue lake"):
// the same window the stage builds (#ownWin: Folio's window lifted off the real screenshots, F + clock tinted by the picture).
function previewOwn() {
  if (!pickPrev) return;
  const layer = $(".pp-own", pickPrev), win = $("#ownWin").cloneNode(true);
  win.removeAttribute("id"); for (const e of win.querySelectorAll("[id]")) e.removeAttribute("id");
  layer.replaceChildren(win);
  pickPrev.classList.add("swap");
  setTimeout(() => { pickPrev.classList.add("is-own"); pickPrev.classList.remove("swap"); }, 180);
}
{ const base = showOwn; showOwn = async function () { const r = await base(); if (ownUrl) previewOwn(); return r; }; }
for (const b of $$("#picks button")) b.addEventListener("click", () => previewShot(b.dataset.key));

// Your own picture: read in this page only (never uploaded), then shown in the HTML Folio. It belongs to the wallpaper
// section: the films and Make it yours were shot on the lake, so there the stage wears the lake and your picture comes
// back when you return (2026-11-27, Sammy: "its background is being shown on others").
let ownUrl = "";
function showOwn() {
  if (!ownUrl) return;
  current = "own";
  for (const b of $$("#picks button")) b.setAttribute("aria-pressed", "false");
  $(".own").classList.add("on");
  showShot("none");
  $("#stage").classList.add("ownpic");
  return applyWall(ownUrl, "Your picture as Folio's new tab: read on this page, never uploaded");
}
$("#ownFile").addEventListener("change", async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (ownUrl) URL.revokeObjectURL(ownUrl);
  ownUrl = URL.createObjectURL(f);
  userPicked = true;
  stopCycle();
  $("#ownSwatch").style.backgroundImage = `url("${ownUrl}")`;
  await showOwn();
});
// Back to what the visitor had before a film or Make it yours took the stage.
const restore = (k) => { if (k === "own") showOwn(); else if (k && userPicked) pick(k); };

// ---- the stage follows the reading column: real screenshots, or Folio built in HTML for the controls ----
// Films: the block in the middle of the screen plays its recording in the stage (phones: inline, while visible).
const films = $$(".film");
let filmOn = null;
// The films were recorded on the blue lake wallpaper: while one plays, the stage and the page wear that wallpaper and the
// slow wallpaper cycle waits (2026-11-26, Sammy: "the wallpapers behind keep changing but the recordings don't").
let beforeFilm = null, beforeUi = null;
function showFilm(key) {
  if (filmOn === key) return;
  if (key && !filmOn) { beforeFilm = current; if (current !== "lake") { const keep = cycle; pick("lake"); cycle = keep; } }
  if (!key && filmOn && beforeFilm && beforeFilm !== "lake") restore(beforeFilm);
  filmOn = key;
  $("#stage").classList.toggle("filming", !!key);
  for (const v of $$("#stageFilms video")) {
    const on = v.dataset.film === key;
    v.classList.toggle("on", on);
    if (on) { v.currentTime = 0; if (!reduce) v.play().catch(() => {}); } else v.pause();
  }
}
const fio = new IntersectionObserver((es) => {
  for (const e of es) {
    if (phone.matches) {
      const v = $(".film-inline", e.target);
      if (e.isIntersecting && !reduce) v.play().catch(() => {}); else v.pause();
      continue;
    }
    if (e.isIntersecting) showFilm(e.target.dataset.film);
    else if (filmOn === e.target.dataset.film) showFilm(null);
  }
}, { rootMargin: "-40% 0px -40% 0px" });
for (const f of films) fio.observe(f);

const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    activeStage = en.target.dataset.stage;
    const ui = activeStage === "ui";
    // The Make it yours shots were taken on the blue lake: the page wears it there, like during the films.
    if (ui && current !== "lake") { beforeUi = current; const keep = cycle; pick("lake"); cycle = keep; }
    if (!ui && beforeUi) { const b = beforeUi; beforeUi = null; restore(b); }
    $("#stage").classList.toggle("ui", ui);
  }
}, { rootMargin: "-45% 0px -45% 0px" });
for (const s of $$("[data-stage]")) io.observe(s);

// Until the visitor picks one, the stage cycles slowly through the five (the signature crossfade).
const ORDER = Object.keys(WALLS);
let cycle = null;
// Phones (2026-12-12, Sammy: "performs horribly on phones"): no slow cycle. Every step recolors the whole page with
// 1.2 s color transitions, a full repaint in the middle of a scroll. Picking a wallpaper still recolors it.
const PHONE = matchMedia("(max-width: 860px)").matches;
function startCycle() {
  if (reduce || PHONE) return;
  cycle = setInterval(() => {
    if (document.hidden || filmOn || activeStage === "ui") return; // the films and the real shots were taken on the lake
    const k = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
    pick(k);
  }, 6500);
}
function stopCycle() { clearInterval(cycle); cycle = null; }
startCycle();

// ---- Make it yours: real Folio settings (shots retaken on 0.4b with Island, 2026-12-18: real04b/shoot.sh), each combination a real screenshot (img/real/<layout>-<side>-<width>) ----
const LAYOUT_NOTE = { // Folio's own descriptions, from Settings, Look and Feel
  vertical: "A sidebar with the address bar inside it. No top bar.",
  horizontal: "A top bar across the window, with the sidebar beside the page.",
  compact: "The sidebar is hidden. Only the top bar and the page.",
  island: "The address bar floats over the page as a small pill, and opens wide when you use it.",
};
const look = { layout: "vertical", side: "left", width: "wide" };
function showLook() {
  const img = $("#realShot");
  const next = `img/real/${look.layout}-${look.side}-${look.width}.webp`;
  if (!img.src.endsWith(next)) { img.style.opacity = ".4"; img.onload = () => { img.style.opacity = "1"; }; img.src = next; }
  img.alt = `Folio in the ${look.layout} layout` + (look.layout === "compact" ? "" : `, sidebar on the ${look.side}, ${look.width === "icons" ? "icons only" : "full tabs"}`);
  $("#ctlLayoutNote").textContent = LAYOUT_NOTE[look.layout];
  // Compact has no sidebar: its side and width do nothing, so they say so.
  for (const id of ["#ctlSide", "#ctlWidth"]) $(id).classList.toggle("off", look.layout === "compact");
}
// preload, so a click swaps at once
for (const l of ["vertical", "horizontal", "compact", "island"]) for (const s of ["left", "right"]) for (const w of ["wide", "icons"]) { const i = new Image(); i.src = `img/real/${l}-${s}-${w}.webp`; }
function seg(id, fn) {
  const g = $(id);
  g.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    for (const x of $$("button", g)) x.setAttribute("aria-checked", String(x === b));
    fn(b.dataset.v);
  });
  g.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const bs = $$("button", g), i = bs.findIndex(x => x.getAttribute("aria-checked") === "true");
    const n = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length]; n.click(); n.focus();
  });
}
seg("#ctlLayout", (v) => { look.layout = v; showLook(); });
seg("#ctlSide", (v) => { look.side = v; showLook(); });
seg("#ctlWidth", (v) => { look.width = v; showLook(); });
showLook();

// Folio's new tab clock (for "Your own picture"): updates on the minute.
function tick() {
  const d = new Date();
  $("#npTime").textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("#npDate").textContent = d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}
tick();
setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000);

// ---- download: the visitor's system first ----
(function () {
  const ua = navigator.userAgent, plat = navigator.userAgentData?.platform || navigator.platform || "";
  const isLinux = /linux/i.test(plat) && !/android/i.test(ua);
  const isMac = /mac/i.test(plat) && !/iphone|ipad/i.test(ua);
  const isPhone = /android|iphone|ipad/i.test(ua);
  // Zen way: files live on GitHub Releases (NOT marked pre-release: /latest skips those and the button would 404).
  // Direct file of the newest release: GitHub redirects /latest/download/<name> straight to the file, so the visitor's
  // download starts on this page and never sees GitHub (Sammy, 2026-11-27). Release assets MUST keep these exact names.
  const REL = "https://github.com/folio-browser/desktop/releases";
  // Windows is live since 2026-11-28 (publish-windows.sh set WIN_READY and the exact-tag link). false = "coming soon", no dead link.
  const WIN_READY = true;
  const win = WIN_READY ? { href: REL + "/download/v162.0.1/Folio-Setup.exe", label: "Download for Windows" }
    : { href: "#download", label: "Windows version coming soon" };
  const lin = { href: REL + "/download/v162.0.1/Folio-linux-x86_64.tar.xz", label: "Download for Linux" };
  const [main, other] = isLinux ? [lin, win] : [win, lin];
  $("#dlMain").href = main.href; $("#dlMain").textContent = main.label;
  // Like Zen: one button for the system you're on; the other one is a quiet line, not a second button.
  for (const p of $$(".dl-os [data-os]")) p.hidden = p.dataset.os !== (isLinux ? "linux" : "win");
  const o = document.createElement("a"); o.href = other.href; o.textContent = isLinux ? "Folio for Windows" : "Folio for Linux";
  const apk = document.createElement("a"); apk.href = "https://github.com/folio-browser/android/releases/download/v0.2b/Folio-android.apk"; apk.textContent = "Folio for Android";
  $("#dlOther").replaceChildren("On another computer? ", o, ". On your phone? ", apk, " (early beta)");
  $("#navBtn").href = "#download"; // the nav button scrolls to "Stop looking"; the real file is the button there
  if (isMac) $("#dlSay").textContent = "Folio runs on Windows and Linux. There is no Mac version yet.";
  // Phones: Android gets the app (2026-12-17, early beta); iPhones are told there is none and can send the link on.
  if (isPhone) {
    $("#download").classList.add("on-phone"); $("#dlPhone").hidden = false;
    if (!/android/i.test(ua)) { // iPhone and iPad: nothing to install there
      $("#dlPhoneSay").textContent = "Folio runs on Windows, Linux and Android. There is no iPhone version yet.";
      $("#dlApk").hidden = true; $("#dlShare").hidden = false;
    }
    const btn = $("#dlShare"), url = "https://folio-browser.github.io/";
    btn.addEventListener("click", async () => {
      try { if (navigator.share) { await navigator.share({ title: "Folio", text: "Folio, a free browser for Windows, Linux and Android", url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); btn.textContent = "Link copied. Open it on your computer"; } catch (e) { btn.textContent = url; }
    });
  }
})();

// ---- entrances: every heading rises letter by letter (like the hero), then its text, then the rest.
// Reversible (2026-11-27, Sammy): leaving a section plays it backwards, coming back plays it again.
if (!reduce) {
  for (const h of $$("main h2, .after h2, .compare h2, .arc h2")) {
    if (h.querySelector(".lt")) continue;
    const text = h.textContent; let i = 0;
    h.setAttribute("aria-label", text);
    h.replaceChildren(...text.split(" ").flatMap((w, k, all) => {
      const word = document.createElement("span"); word.className = "word"; word.setAttribute("aria-hidden", "true");
      for (const ch of w) { const s = document.createElement("span"); s.className = "lt"; s.style.setProperty("--i", i++); s.textContent = ch; word.append(s); }
      return [word]; // gaps are margins (style.css), so flex headings keep them
    }));
    h.classList.add("letters");
  }
  const groups = $$(".films-head > .say, .film, .showcase, .features, .cmp-head, .arc-count, .arc-say, .nw, .bench, .privacy, .pv-log, .numbers, .kb-say, .faq, .download");
  for (const g of groups) [...g.children].forEach((c, i) => { if (!c.classList.contains("letters")) { c.classList.add("rise"); c.style.setProperty("--d", `${Math.min(i, 6) * 80 + 180}ms`); } });
  const rio = new IntersectionObserver((es) => {
    for (const e of es) {
      const on = e.isIntersecting;
      if (e.target.classList.contains("letters")) e.target.classList.toggle("in", on);
      else for (const c of e.target.children) c.classList.toggle("in", on);
    }
  }, { rootMargin: "-8% 0px -8% 0px" });
  for (const g of groups) rio.observe(g);
  for (const h of $$("h2.letters")) rio.observe(h);
}

// Phones: the stage is not pinned, so Folio-in-HTML moves into the features section as its own sticky field.
function placeMock() {
  const mock = $("#mock"), feats = $("#features");
  if (phone.matches && mock.parentElement !== feats) feats.insertBefore(mock, feats.children[1]);
  else if (!phone.matches && mock.parentElement === feats) $("#stage").insertBefore(mock, $(".stage-bar"));
}
phone.addEventListener("change", placeMock);
placeMock();

// ---- questions: one open at a time, smooth (the CSS animates the row height) ----
$$(".q").forEach((q, i) => {
  const b = $(".q-btn", q), a = $(".q-a", q);
  a.id = "qa-" + i; b.setAttribute("aria-controls", a.id);
  b.addEventListener("click", () => {
    const open = !q.classList.contains("open");
    for (const o of $$(".q.open")) { o.classList.remove("open"); $(".q-btn", o).setAttribute("aria-expanded", "false"); }
    q.classList.toggle("open", open); b.setAttribute("aria-expanded", String(open));
  });
});

// ---- compare: drag the divider (pointer, a click anywhere, or the arrow keys) ----
const CMP = {
  chrome: { name: "Chrome", img: "img/cmp-chrome.webp" },
  firefox: { name: "Firefox", img: "img/cmp-firefox.webp" },
  vivaldi: { name: "Vivaldi", img: "img/cmp-vivaldi.webp" },
  zen: { name: "Zen", img: "img/cmp-zen.webp" },
};
(function () {
  const box = $("#cmp"), handle = $("#cmpHandle");
  if (!box) return;
  let x = 50, drag = false;
  const set = (v) => { x = Math.max(0, Math.min(100, v)); box.style.setProperty("--x", x + "%"); handle.setAttribute("aria-valuenow", String(Math.round(x))); };
  const at = (e) => { const r = box.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
  box.addEventListener("pointerdown", (e) => { drag = true; box.setPointerCapture(e.pointerId); set(at(e)); });
  box.addEventListener("pointermove", (e) => { if (drag) set(at(e)); });
  for (const ev of ["pointerup", "pointercancel"]) box.addEventListener(ev, () => { drag = false; });
  handle.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 10 : 2;
    const to = { ArrowLeft: x - step, ArrowRight: x + step, Home: 0, End: 100 }[e.key];
    if (to !== undefined) { set(to); e.preventDefault(); }
  });
  const tabs = $$(".cmp-tabs button");
  for (const t of tabs) t.addEventListener("click", () => {
    for (const o of tabs) o.setAttribute("aria-selected", String(o === t));
    const c = CMP[t.dataset.vs];
    $("#cmpB").src = c.img; $("#cmpB").alt = "The page in " + c.name;
    $("#cmpLogo").src = `img/logos/${t.dataset.vs}.png`; $("#cmpLogo").alt = c.name;
    set(50);
  });
})();

// ---- the headline rises letter by letter, like "Welcome to Folio" in Folio's own tour ----
(function () {
  const h = $("#heroTitle");
  if (!h || reduce) return;
  const text = h.textContent; let i = 0;
  h.setAttribute("aria-label", text);
  h.replaceChildren(...text.split(" ").flatMap((w, k, all) => {
    const word = document.createElement("span"); word.className = "word"; word.setAttribute("aria-hidden", "true");
    for (const ch of w) { const s = document.createElement("span"); s.className = "ltr"; s.style.setProperty("--i", i++); s.textContent = ch; word.append(s); }
    return k < all.length - 1 ? [word, " "] : [word];
  }));
})();
// The hero plays on load, falls away when you scroll past it, and plays again when you come back (2026-11-27).
(function () {
  const hero = $(".hero"); if (!hero) return;
  requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add("in")));
  new IntersectionObserver((es) => { for (const e of es) hero.classList.toggle("in", e.isIntersecting); }, { rootMargin: "-8% 0px -8% 0px" }).observe(hero);
})();

// ---- the logos merge into Folio: once, a moment after the section is in view (time to read the five words) ----
(function () {
  const orbit = $("#orbit"), sec = $("#manifesto");
  if (!orbit) return;
  const go = () => { orbit.classList.add("go"); sec.classList.add("done"); };
  if (reduce) { go(); return; }
  let timer = 0;
  const oio = new IntersectionObserver((es) => {
    for (const e of es) {
      // reversible: leaving sends the logos back out to the ring, coming back merges them again
      if (e.isIntersecting) timer = setTimeout(go, 1400);
      else { clearTimeout(timer); orbit.classList.remove("go"); sec.classList.remove("done"); }
    }
  }, { threshold: 0.6 });
  oio.observe(sec);
})();

// ---- the Folio window on the stage leans toward the pointer, a few degrees, like an object in the hand ----
(function () {
  const stage = $("#stage");
  if (!stage || reduce || matchMedia("(hover: none)").matches) return;
  let raf = 0;
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => stage.style.setProperty("--tilt", `perspective(1600px) rotateY(${(x * 7).toFixed(2)}deg) rotateX(${(-y * 5).toFixed(2)}deg)`));
  });
  stage.addEventListener("pointerleave", () => stage.style.setProperty("--tilt", "perspective(1600px)"));
})();

// ---- numbers count up once, when the band comes into view ----
(function () {
  const nums = $$(".num-big");
  const fmt = (n) => n.toLocaleString("en-US");
  const run = (el) => {
    const to = Number(el.dataset.to); if (reduce || to === 0) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = 1400;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(to * e)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  // counts up every time the band comes back into view
  const nio = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) nums.forEach(run); else nums.forEach((el) => { el.textContent = "0"; }); }, { threshold: 0.4 });
  if ($(".numbers")) nio.observe($(".numbers"));
})();

// ---- Arc: days left, on the visitor's own clock (their own midnight, their own time zone); counts down to it whenever
// the section comes into view, and ticks over by itself at midnight on a page left open (2026-11-27). ----
(function () {
  const num = $("#arcNum"); if (!num) return;
  const end = new Date(2026, 11, 22); // December 22, 2026, local midnight
  const daysLeft = () => Math.ceil((end - new Date()) / 86400000);
  let days = 0;
  const show = () => {
    days = daysLeft();
    if (days <= 0) {
      $(".arc-count").hidden = true;
      $("#arcHead").textContent = "Arc has closed.";
      return false;
    }
    num.textContent = days;
    $("#arcUnit").textContent = days === 1 ? "day left on Arc." : "days left on Arc.";
    return true;
  };
  const atMidnight = () => {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(() => { if (show()) atMidnight(); }, next - now + 500);
  };
  if (!show()) return;
  atMidnight();
  // a laptop that slept through midnight: check again when the page is looked at
  document.addEventListener("visibilitychange", () => { if (!document.hidden && daysLeft() !== days) show(); });
  const run = () => {
    if (reduce) return;
    const from = Math.min(99, days + 40), t0 = performance.now(), dur = 1300;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); num.textContent = Math.round(from - (from - days) * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) run(); }, { threshold: 0.5 }).observe($(".arc"));
})();

// ---- Folio by hand: big keycaps press each shortcut; the list picks one, otherwise it plays them in turn ----
(function () {
  const keys = $("#kbKeys"), act = $("#kbAct"), list = $$("#kbList button");
  if (!keys || !list.length) return;
  let cur = 0, auto = null, pressT = [], pausedUntil = 0;
  const show = (i) => {
    cur = i;
    for (const b of list) b.setAttribute("aria-current", String(b === list[i]));
    pressT.forEach(clearTimeout); pressT = [];
    const parts = list[i].dataset.keys.split(" ");
    const nodes = []; let n = 0;
    parts.forEach((p, k) => {
      if (k) { const plus = document.createElement("span"); plus.className = "kc-plus"; plus.textContent = "+"; plus.style.setProperty("--i", n++); nodes.push(plus); }
      const cap = document.createElement("span");
      const mouse = p.startsWith("+");
      cap.className = "kc" + (mouse ? " mouse" : ""); cap.style.setProperty("--i", n++);
      cap.textContent = mouse ? (p.slice(1) === "scroll" ? "Scroll" : "Click") : p;
      nodes.push(cap);
    });
    keys.replaceChildren(...nodes);
    act.textContent = list[i].dataset.act;
    act.style.animation = "none"; void act.offsetWidth; act.style.animation = "";
    if (reduce) return;
    // press the keys one after another, hold, release together (how hands play a shortcut)
    const caps = $$(".kc", keys);
    caps.forEach((c, k) => pressT.push(setTimeout(() => c.classList.add("down"), 600 + k * 150)));
    pressT.push(setTimeout(() => caps.forEach((c) => c.classList.remove("down")), 600 + caps.length * 150 + 650));
  };
  const next = () => { if (Date.now() < pausedUntil) return; show((cur + 1) % list.length); };
  list.forEach((b, i) => {
    const pick = () => { pausedUntil = Date.now() + 8000; show(i); };
    b.addEventListener("click", pick); b.addEventListener("mouseenter", pick); b.addEventListener("focus", pick);
  });
  show(0);
  new IntersectionObserver((es) => {
    for (const e of es) {
      clearInterval(auto);
      if (e.isIntersecting) { show(cur); if (!reduce) auto = setInterval(next, 3000); }
    }
  }, { threshold: 0.4 }).observe($("#keys"));
})();

// ---- the nav tabs: the section you're reading is the selected tab; the highlight slides to it ----
(function () {
  const bar = $("#navTabs"); if (!bar) return;
  const glider = $(".nav-glider", bar), links = $$("a", bar);
  // which tab each part of the page belongs to
  const owner = { films: "#films", wallpapers: "#films", features: "#films", numbers: "#films", manifesto: "#films", arc: "#films",
    compare: "#compare", claude: "#films", everywhere: "#films", cmd: "#films", bench: "#bench", privacy: "#privacy", keys: "#privacy", faq: "#faq" };
  const place = (a) => {
    for (const l of links) l.setAttribute("aria-current", String(l === a));
    bar.classList.toggle("has-current", !!a);
    if (!a) return;
    glider.style.width = a.offsetWidth + "px";
    glider.style.transform = `translateX(${a.offsetLeft}px)`;
    if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: "smooth" });
  };
  let cur = null;
  const seen = new Map();
  const spy = new IntersectionObserver((es) => {
    for (const e of es) seen.set(e.target.id, e.isIntersecting);
    const id = [...seen].find(([, on]) => on)?.[0];
    const a = id ? links.find(l => l.getAttribute("href") === owner[id]) : null;
    if (a !== cur) { cur = a; place(a); }
  }, { rootMargin: "-45% 0px -45% 0px" });
  for (const id of Object.keys(owner)) { const s = document.getElementById(id); if (s) spy.observe(s); }
  addEventListener("resize", () => cur && place(cur));
})();

applyWall(WALLS.lake.img, WALLS.lake.name);

// Support: Ko-fi first (most visitors aren't in Syria), ShamCash second. Put the Ko-fi page URL here when it exists.
const KOFI_URL = "https://ko-fi.com/sammynashed";
(function () {
  const tk = document.getElementById("tabKofi"), ts = document.getElementById("tabSham");
  if (!tk) return;
  const pk = document.getElementById("payKofi"), ps = document.getElementById("paySham"), qr = document.getElementById("shamQr");
  const show = (sham) => {
    tk.setAttribute("aria-selected", String(!sham)); ts.setAttribute("aria-selected", String(sham));
    pk.hidden = sham; ps.hidden = !sham; if (qr) qr.hidden = !sham;
  };
  tk.addEventListener("click", () => show(false)); ts.addEventListener("click", () => show(true));
  document.getElementById("toSham")?.addEventListener("click", () => { show(true); ts.focus(); });
  if (KOFI_URL) { const b = document.getElementById("kofiBtn"); b.href = KOFI_URL; b.hidden = false; document.getElementById("kofiSoon").hidden = true; }
})();
// Support: copy the ShamCash address
document.getElementById("copySham")?.addEventListener("click", async (e) => {
  const b = e.currentTarget, a = document.getElementById("shamAddr").textContent.trim();
  try { await navigator.clipboard.writeText(a); } catch (_) { const r = document.createRange(); r.selectNodeContents(document.getElementById("shamAddr")); getSelection().removeAllRanges(); getSelection().addRange(r); }
  b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy address"), 1600);
});

// ---- phones, designed for phones (2026-12-12) ----
(function () {
  const phoneQ = matchMedia("(max-width: 860px)");
  // header menu: the sections open as a sheet under the bar
  const nav = $("body > .nav"), menu = $("#navMenu");
  if (nav && menu) {
    const set = (on) => { nav.classList.toggle("open", on); menu.setAttribute("aria-expanded", String(on)); };
    menu.addEventListener("click", (e) => { e.stopPropagation(); set(!nav.classList.contains("open")); });
    for (const a of $$("#navTabs a")) a.addEventListener("click", () => set(false));
    document.addEventListener("click", (e) => { if (!nav.contains(e.target)) set(false); });
    addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    phoneQ.addEventListener("change", () => set(false));
  }
  // films: one swipeable row with dots
  const filmsSec = $("#films"), cards = $$(".film");
  let track = null, dots = null;
  const wrap = () => {
    if (track || !filmsSec || !cards.length) return;
    track = document.createElement("div"); track.className = "film-track";
    cards[0].before(track); for (const c of cards) track.append(c);
    dots = document.createElement("div"); dots.className = "film-dots";
    cards.forEach((c, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", c.querySelector("h3")?.textContent || "Film " + (i + 1));
      b.addEventListener("click", () => track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: "smooth" })); dots.append(b); });
    track.after(dots);
    const mark = () => { const mid = track.scrollLeft + track.clientWidth / 2; let k = 0, best = 1e9;
      cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < best) { best = d; k = i; } });
      [...dots.children].forEach((b, i) => b.setAttribute("aria-current", String(i === k))); };
    track.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true }); mark();
  };
  const unwrap = () => { if (!track) return; for (const c of cards) track.before(c); track.remove(); dots.remove(); track = dots = null; };
  const apply = () => (phoneQ.matches ? wrap() : unwrap());
  apply(); phoneQ.addEventListener("change", apply);
  // privacy log: groups open on tap (the first one open)
  $$(".pv-group").forEach((g, i) => { if (i === 0) g.classList.add("open"); $(".pv-head", g)?.addEventListener("click", () => g.classList.toggle("open")); });
  // shortcuts: on phones each row shows its keys (there is no keyboard to try them on)
  for (const b of $$("#kbList button")) {
    const m = document.createElement("span"); m.className = "kb-mini"; m.setAttribute("aria-hidden", "true");
    for (const k of b.dataset.keys.split(" ")) { const kb = document.createElement("kbd"); const t = k.replace(/^\+/, ""); kb.textContent = t[0].toUpperCase() + t.slice(1); m.append(kb); }
    b.append(m);
  }
})();
