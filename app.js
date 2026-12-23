// The whole site is a Folio window. Normal scrolling; each section is a tab with its own wallpaper.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], R = document.documentElement, C = R.classList;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, small = matchMedia("(max-width: 820px)"), wait = ms => new Promise(r => setTimeout(r, ms));
// Folio's own palette code, from the live site's app.js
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

const W = { night: "Grey night", snow: "First snow", field: "Red tree", evening: "Orange evening", bonsai: "Red bonsai", planet: "Purple planet", ember: "Ember", camp: "Campfire" }, DOTS = ["night", "snow", "bonsai", "planet", "field"], pal = { film: { accent: [255, 176, 137], side: [16, 19, 24] } }, src = (k, s = "") => k === "own" ? own : k === "film" ? "img/paint-film.webp" : `img/w-${k}${s}.webp`;
let own = "", shown = "", pinned = "", active = null, claude = 0;
const load = async k => { if (pal[k]) return pal[k]; const im = new Image(); im.src = src(k, "-s"); await im.decode(); return pal[k] = palette(im); };
// The new wallpaper spreads out from the tab (or dot, or card) that asked for it
async function paint(k, at) {
  if (k === shown) return; shown = k; const p = await load(k), full = new Image(); full.src = src(k); await full.decode().catch(() => {}); if (shown !== k) return;
  if (k !== "film") dress(k, p, at);
  const d = document.createElement("div"), pic = document.createElement("i"); pic.style.backgroundImage = `url("${src(k)}")`; d.append(pic); $("#walls").append(d);
  R.style.setProperty("--ac", hex(p.accent)); R.style.setProperty("--side", hex(p.side));
  for (const b of $$("[data-k]")) { b.classList.toggle("on", b.dataset.k === k); b.setAttribute("aria-pressed", b.dataset.k === k); }
  if (!at && !calm && $("#walls").children.length > 1) {   // scrolled here: a panel of the wall comes forward until you are inside it
    const o = { duration: 1150, easing: "cubic-bezier(.6,0,.12,1)" }, l = small.matches ? 0 : 130; pic.animate([{ scale: 1.22 }, { scale: 1 }], o);
    await d.animate([{ clipPath: `inset(14% calc(40% - ${l}px) 14% calc(40% + ${l}px) round 20px)`, opacity: 0 }, { opacity: 1, offset: .16 }, { clipPath: "inset(0% 0% 0% 0% round 0px)", opacity: 1 }], o).finished;
    while (d.previousSibling) d.previousSibling.remove(); return;
  }
  const [x, y] = at || [innerWidth / 2, innerHeight / 2], r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  if (!calm && $("#walls").children.length > 1) await d.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], { duration: 1100, easing: "cubic-bezier(.5,0,.15,1)" }).finished;
  while (d.previousSibling) d.previousSibling.remove();
}
// the big window: every layer is Folio's own (28px blur and tint for the sidebar, its accent rule, its icons), so any picture works
async function dress(k, p, at) {
  const box = $("#mywin"), d = document.createElement("div"); d.className = "pane"; d.innerHTML = '<i class="gl"></i><i class="ac"></i><i class="ov"></i><i class="fm"></i>';
  d.style.backgroundImage = `url("${src(k)}")`; if (k === "snow") d.style.background = `url("${src(k)}") 0 42%/132%`;   // its tree stands clear of the clock
  d.style.setProperty("--ac", hex(p.accent)); d.style.setProperty("--side", hex(p.side)); d.style.transition = "none"; box.append(d);
  const b = box.getBoundingClientRect(), x = at ? Math.max(0, Math.min(b.width, at[0] - b.x)) : b.width / 2, y = at ? Math.max(0, Math.min(b.height, at[1] - b.y)) : b.height / 2;
  if (!calm && box.children.length > 1) await d.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(b.width, b.height)}px at ${x}px ${y}px)` }], { duration: 1200, easing: "cubic-bezier(.5,0,.15,1)" }).finished;
  while (d.previousSibling) d.previousSibling.remove();
}
const mid = e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pick = (k, e) => { stop(); pinned = pinned === k && k !== "own" ? "" : k; paint(pinned || (active.dataset.w), mid(e)); };
for (const k in W) {
  const b = document.createElement("button"); b.dataset.k = k; b.setAttribute("aria-label", W[k]); b.innerHTML = "<i></i>"; if (DOTS.includes(k)) { load(k).then(p => b.style.setProperty("--d", hex(p.accent))); $("#dots").append(b); }
  const li = document.createElement("li"), c = document.createElement("button"); c.dataset.k = k; c.style.backgroundImage = `url(${src(k, "-s")})`; c.setAttribute("aria-label", W[k]); li.style.setProperty("--n", $("#picks").children.length); li.append(c); $("#picks").append(li);
  b.onclick = () => pick(k, b); c.onclick = () => pick(k, c);
}
$("#picks").insertAdjacentHTML("beforeend", '<li style="--n:8"><label data-own><input type="file" accept="image/*" class="own"><i class="ic" style="--i:url(img/icons/lucide-image.svg)"></i><span>Your own</span></label></li>');
for (const f of $$(".own")) f.onchange = () => { if (!f.files[0]) return; own = URL.createObjectURL(f.files[0]); delete pal.own; if (shown === "own") shown = ""; $("[data-own]").style.backgroundImage = `url("${own}")`; pick("own", f.parentElement); };
// tabs: a click goes straight to that tab's wallpaper, not through every one on the way
let jump = null, jt; const land = () => { if (jump) { jump = null; track(); } };
addEventListener("scrollend", land); for (const t of ["wheel", "touchstart"]) addEventListener(t, land, { passive: true });
const secs = $$("main section"), tabs = secs.map(s => { const a = document.createElement("a"); a.href = "#" + s.id; a.innerHTML = `<i class="ic" style="--i:url(${s.dataset.i === "mark" ? "assets/folio-mark.svg" : s.dataset.i})"></i>${s.dataset.t}`; a.onclick = () => { C.remove("drawer"); jump = s; clearTimeout(jt); jt = setTimeout(land, 1500); track(); }; $("#tabs").append(a); return a; });
$("#bar .n").textContent = secs.length;
function track() {
  const y = innerHeight * .5; let i = 0; secs.forEach((s, j) => { if (s.getBoundingClientRect().top <= y) i = j; });
  if (scrollY + innerHeight > R.scrollHeight - 4) i = secs.length - 1;
  if (jump) i = secs.indexOf(jump);
  const s = secs[i]; if (s !== active) { active = s; tabs.forEach((t, j) => { t.classList.toggle("on", j === i); j === i ? t.setAttribute("aria-current", "true") : t.removeAttribute("aria-current"); });
    $("#sel").style.transform = `translateY(${tabs[i].offsetTop}px)`; const box = $("#tabs"), t = tabs[i]; if (t.offsetTop < box.scrollTop || t.offsetTop + 44 > box.scrollTop + box.clientHeight) box.scrollTop = t.offsetTop - 60;
    for (const w of $$(".where")) w.textContent = s.id === "home" ? "" : "/" + s.id;
    C.toggle("at-privacy", s.id === "privacy"); C.toggle("deep", s.id !== "home"); if (s.id !== "claude") stop(); if (!pinned) paint(s.dataset.w); }
  if (active.id === "claude" && !jump && active.getBoundingClientRect().top < innerHeight * .4) run();
}
// Every browser gets its own moment: scrolling decides whose turn it is, the pull itself always plays at its own pace, one after another.
const ideas = $("#ideas"), stick = $(".stick"), figs = $$("#orbit figure"), core = $(".core"), says = $$(".say"), cl = t => Math.min(1, Math.max(0, t)), ease = t => t * t * (3 - 2 * t);
const FIRST = .45, STEP = .7, PULL = .95, a = figs.map(() => 0);
let clock = 0, level = 0, spin = 0, size = 1, loop = 0, then = 0, flip = null, full = 0;
const corePos = () => { const b = stick.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height * (small.matches ? .56 : .63)]; };
function say(n, quick) {   // a circle from the F changes the title; the wallpaper stays the same for the whole section (Sammy, 2026-12-23)
  if (n === level) return; const from = says[level], to = says[n]; level = n; stick.classList.toggle("done", n === 6); if (n === 6 && !quick) core.animate([{ scale: 1 }, { scale: 1.25 }, { scale: .97 }, { scale: 1 }], { duration: 900, easing: "cubic-bezier(.2,.8,.3,1)" }); flip?.forEach(f => f.cancel()); flip = null;
  says.forEach(e => { e.className = e === to ? "say in" : e === from && !quick ? "say out" : "say"; });
  if (quick) return; const [x, y] = corePos(), b = stick.getBoundingClientRect(), R0 = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  for (const e of [from, to]) { e.style.setProperty("--x", x - b.x + "px"); e.style.setProperty("--y", y - b.y + "px"); }
  flip = [from, to].map(e => e.animate([{ "--r": "0px" }, { "--r": R0 + "px" }], { duration: 1100, easing: "cubic-bezier(.5,0,.15,1)" }));
  flip[1].finished.then(() => { from.className = from === says[level] ? "say in" : "say"; }, () => {});
}
function orbit(now) {
  const b = stick.getBoundingClientRect(), r = ideas.getBoundingClientRect(), dt = then ? Math.min(.05, (now - then) / 1000) : 0, seen = r.top < innerHeight * .35 && r.bottom > innerHeight * .65; clock = seen ? clock + dt * .44 : r.top > innerHeight || r.bottom < 0 ? 0 : clock; const p = clock; then = now; spin += dt * .09;
  const cy = b.height * (small.matches ? .56 : .63), rx = Math.min(b.width * .36, 470), ry = Math.min(b.height * .25, small.matches ? 1e4 : b.height * .37 - 104, rx * (small.matches ? 1.35 : .95));   // the lowest logo keeps its name on screen
  let got = 0;
  figs.forEach((f, i) => {
    const due = p > FIRST + i * STEP, free = due ? i === 0 || a[i - 1] >= 1 : i === 4 || a[i + 1] <= 0, was = a[i];
    if (free) a[i] = cl(a[i] + (due ? dt : -dt) / PULL);
    const t = a[i], lean = ease(cl((p - (FIRST + i * STEP - .4)) / .4)) * .1 * (1 - t), back = Math.sin(Math.PI * cl(t / .34)) * .13, dive = ease(cl((t - .2) / .8)) ** 1.5, d = (1 + back - lean) * (1 - dive);
    const an = i * 1.2566 - 1.57 + spin + dive * 2.6; got += t >= 1;
    f.style.transform = `translate(${Math.cos(an) * rx * d}px,${cy + Math.sin(an) * ry * d}px) scale(${(1 + back * .6) * (1 - dive * .72)})`; f.style.opacity = 1 - cl((t - .93) / .07); f.children[0].style.rotate = dive * 260 + "deg"; f.children[1].style.opacity = 1 - cl(t * 5);
    if (was < 1 && t >= 1) core.animate([{ scale: 1 }, { scale: 1.12 }, { scale: .985 }, { scale: 1 }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" });
  });
  size += (1 + got * .05 - size) * (1 - Math.exp(-dt * 7)); core.style.transform = `translateY(${cy}px) scale(${size})`;
  full = got === 5 ? full + dt : 0; say(got === 5 && p > FIRST + 5 * STEP + .1 && (full > 1.7 || level === 6) ? 6 : got);   // Firefox gets its moment too
  loop = requestAnimationFrame(orbit);
}
if (calm) ideas.classList.add("calm");
else new IntersectionObserver(e => { cancelAnimationFrame(loop); then = 0;
  if (e.at(-1).isIntersecting) loop = requestAnimationFrame(orbit);
  else { const past = ideas.getBoundingClientRect().top < 0; a.fill(past ? 1 : 0); size = past ? 1.25 : 1; say(past ? 6 : 0, true); } }).observe(ideas);
let q = 0; const tick = () => { q ||= requestAnimationFrame(() => { q = 0; track(); }); };
addEventListener("scroll", tick, { passive: true }); addEventListener("resize", tick); new ResizeObserver(tick).observe($("main"));
// Claude takes over the window's own buttons: it picks wallpapers while you watch. Scrolling stays yours.
const ptr = $("#ptr"); let pos = [0, 0], done = false;
function stop() { if (!claude) return; claude = 0; C.remove("run"); setTimeout(() => { if (!claude) { ptr.style.visibility = "hidden"; } }, calm ? 0 : 420); }
// one smooth curve per move, drawn frame by frame (keyframe chains jerked at their joins)
function glide(to, id) {
  const a = pos, d = Math.hypot(to[0] - a[0], to[1] - a[1]), dur = 650 + d * .95, c = [(a[0] + to[0]) / 2 - (to[1] - a[1]) * .18, (a[1] + to[1]) / 2 + (to[0] - a[0]) * .18], t0 = performance.now();
  return new Promise(done => { (function f(now) {
    if (claude !== id) return done(false);
    const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2, u = 1 - e;
    pos = [u * u * a[0] + 2 * u * e * c[0] + e * e * to[0], u * u * a[1] + 2 * u * e * c[1] + e * e * to[1]];
    ptr.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
    k < 1 ? requestAnimationFrame(f) : done(true);
  })(t0); });
}
async function run() {
  if (claude || done || calm) return; done = true; const id = claude = Date.now(); C.add("run"); ptr.style.visibility = "visible"; pos = [innerWidth + 20, innerHeight * .4]; ptr.getAnimations().forEach(a => a instanceof CSSTransition || a.cancel()); ptr.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
  const spots = small.matches ? [[.3, .55], [.7, .4], [.5, .65]].map(([x, y]) => () => [innerWidth * x, innerHeight * y]) : null;
  for (const [i, k] of ["night", "bonsai", "planet"].entries()) {
    const b = $(`#dots [data-k=${k}]`); if (!await glide(spots || C.contains("shut") ? (spots || [() => [innerWidth / 2, innerHeight / 2]])[i % (spots?.length || 1)]() : mid(b), id)) return;
    ptr.firstChild.animate([{ scale: 1 }, { scale: .8 }, { scale: 1 }], { duration: 260, easing: "ease-out" }); if (!pinned) paint(k, pos); await wait(1500); if (claude !== id) return;
  }
  await glide([innerWidth * .62, innerHeight * .55], id); await wait(1600); if (claude === id) stop();
}
$("#stop").onclick = stop;
const vids = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !calm) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: .35 }); $$("video:not(#reel video)").forEach(v => { if (calm) v.controls = true; vids.observe(v); });
$("#hide").onclick = () => small.matches ? C.remove("drawer") : (C.add("shut"), $("#open").focus({ preventScroll: true })); $("#open").onclick = () => { C.remove("shut"); $("#hide").focus({ preventScroll: true }); }; $("#rel").onclick = () => location.reload(); $("#menu").onclick = () => C.add("drawer"); $("#veil").onclick = () => C.remove("drawer"); addEventListener("keydown", e => e.key === "Escape" && C.remove("drawer"));
// download: your system first. The release scripts edit the next four lines (publish-update.sh, publish-windows.sh): keep their shape.
const REL = "https://github.com/folio-browser/desktop/releases";
const WIN_READY = true;
const win = WIN_READY ? { href: REL + "/download/v0.5.4b/Folio-Setup.exe", label: "Download for Windows" }
  : { href: "#download", label: "Windows version coming soon" };
const lin = { href: REL + "/download/v0.5.4b/Folio-linux-x86_64.tar.xz", label: "Download for Linux" };
const apk = { href: "https://github.com/folio-browser/android/releases/download/v0.3b/Folio-android.apk", label: "Download for Android" };
const ua = navigator.userAgent, all = { Windows: win, Linux: lin, Android: apk }, os = /android/i.test(ua) ? "Android" : /linux/i.test(ua) ? "Linux" : "Windows";
const ios = /iphone|ipad/i.test(ua) || (/mac/i.test(ua) && navigator.maxTouchPoints > 1), none = ios || /mac/i.test(ua);
for (const a of $$(".dl")) { const last = a.closest("#download"); a.href = none && !last ? "#download" : all[os].href; $("span", a).textContent = none ? "Get Folio" : all[os].label; if (none && last) a.hidden = true; }
$("#osnote").textContent = none ? `Folio runs on Windows, Linux and Android. There is no ${ios ? "iPhone" : "Mac"} version yet.` : { Windows: "Windows 10 and 11, 99 MB. The first time, Windows may show a blue box: choose More info, then Run anyway.", Linux: "Linux, 64-bit, 103 MB. Unpack it anywhere and run folio.", Android: "Android 8 and newer, 154 MB, an early beta. Your phone will ask to allow installs from your browser the first time." }[os];
$("#other").innerHTML = (none ? "Folio for " : "Also for ") + Object.keys(all).filter(k => none || k !== os).map(k => `<a href="${all[k].href}">${k}</a>`).join(" · ");
if (ios || os === "Android") { const b = $("#dlShare"), url = "https://folio-browser.github.io/"; b.hidden = !ios; b.onclick = async () => {
  try { if (navigator.share) { await navigator.share({ title: "Folio", text: "Folio, a free browser for Windows, Linux and Android", url }); return; } } catch (e) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; } catch { b.textContent = url; } }; }
// support
$("#tabSham").onclick = e => { const p = $("#paySham"); p.hidden = !p.hidden; e.currentTarget.setAttribute("aria-expanded", !p.hidden); };
$("#copySham").onclick = async e => { const b = e.currentTarget, c = $("#shamAddr"); try { await navigator.clipboard.writeText(c.textContent.trim()); b.textContent = "Copied"; setTimeout(() => b.textContent = "Copy address", 1600); } catch { getSelection().selectAllChildren(c); } };
// other pages sit under the tabs; links to the old page's sections still land in the right place
$("#tabs").insertAdjacentHTML("beforeend", '<hr><a href="arc.html"><i class="ic" style="--i:url(img/win/rocket.svg)"></i>Coming from Arc</a><a href="changelog.html"><i class="ic" style="--i:url(img/win/flag.svg)"></i>Changelog</a>');
const OLD = { top: "home", manifesto: "ideas", compare: "ideas", films: "features", cmd: "features", keys: "features", wallpapers: "yours", everywhere: "phone", bench: "light", wins: "light", numbers: "light", heavy: "faq" }, to = OLD[location.hash.slice(1)];
if (to) { history.replaceState(null, "", "#" + to); $("#" + to).scrollIntoView({ behavior: "instant" }); }
// entrances (Sammy: text never moved, film captions felt static)
for (const t of $$("main h1, main h2, main h3, main .lead, .film p")) {
  if (t.closest("#ideas")) continue; let d = 0;
  t.innerHTML = t.innerHTML.split(/(<[^>]+>| +)/).map(p => !p || p.startsWith("<") || !p.trim() ? p : `<span class="w" style="--d:${d++}">${p}</span>`).join("");
}
for (const t of $$("main .chips, main .count, main .also, main .mywin, main .arc, main .picks, main details, main .btn, main .shot:not(video), main .note, #orbit")) if (!t.closest("#ideas, .film, footer")) t.classList.add("rv");
const io = new IntersectionObserver(es => es.forEach(e => { for (const x of [e.target, ...$$(".rv, .film", e.target)]) x.classList.toggle("in", e.isIntersecting); }), { rootMargin: "0px 0px -12% 0px" });
for (const t of $$("main section > *, .film, .film > div, main details, main .rv")) io.observe(t);
// films fetch a screen early and only reveal once a frame is ready
const near = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const v = e.target, f = v.closest(".film"); near.unobserve(v);
  const ok = () => f.classList.add("ready"); const p = new Image(); p.onload = ok; p.src = v.poster; v.preload = "auto"; v.addEventListener("loadeddata", ok, { once: true }); v.load(); }), { rootMargin: "120% 0px" });
$$(".film video").forEach(v => near.observe(v));
// one section per wheel click. Firefox's scroll snap does this by itself; Chromium pulls a single mouse click back to where it was,
// so there a mouse wheel moves one section at a time. Trackpads (small first steps) keep the browser's own scrolling.
const units = $$("main > section:not(#features), .film, footer").sort((x, y) => x.compareDocumentPosition(y) & 4 ? -1 : 1), snaps = matchMedia("(min-width: 1280px) and (min-height: 580px), (min-width: 1000px) and (min-height: 660px), (min-width: 900px) and (min-height: 880px)");
if (!CSS.supports("-moz-appearance", "none")) {
  let last = 0, mouse = false, moved = 0, goal = -1; addEventListener("scrollend", () => goal = -1);
  addEventListener("wheel", e => {
    if (!snaps.matches || e.ctrlKey || e.shiftKey || !e.deltaY || e.target.closest("#side")) return;
    const box = e.target.closest(".a"); if (box && (e.deltaY > 0 ? box.scrollTop + box.clientHeight < box.scrollHeight - 1 : box.scrollTop > 0)) return;
    const now = performance.now(); if (now - last > 200) mouse = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && !e.deltaX); last = now;
    if (!mouse) return;
    const off = units.map(u => { const b = u.getBoundingClientRect(); return Math.abs(u.matches("footer") ? b.bottom - innerHeight : (b.top + b.bottom - innerHeight) / 2); });
    const at = goal < 0 || now - moved > 1500 ? off.indexOf(Math.min(...off)) : goal, to = at + Math.sign(e.deltaY);
    if (units[at].offsetHeight > innerHeight + 2) return;   // taller than the window: let it scroll
    e.preventDefault(); if (now - moved < 380 || !units[to]) return;
    moved = now; goal = to; units[to].scrollIntoView({ block: units[to].matches("footer") ? "end" : "center", behavior: calm ? "instant" : "smooth" });
  }, { passive: false });
}
// hero film. It starts with sound wherever the browser lets a page do that. Most refuse until the visitor has clicked or pressed a key once:
// then it starts silent, and that first click or key brings the sound in (from the top if the film has only just begun).
const home = $("#home"), reel = $("#reel"), fv = $("video", reel), fSound = $("#fSound"), fPlay = $("#fPlay"), fSeek = $("#fSeek"), fBig = $("#fBig");
let quiet = false, blocked = false, held = calm || !!navigator.connection?.saveData, onScreen = false, idle;
try { quiet = localStorage.folioFilmQuiet === "1"; } catch {}
const icon = (b, n) => $(".ic", b).style.setProperty("--i", `url(img/icons/lucide-${n}.svg)`);
function face() {
  const off = fv.muted, stopped = fv.paused && (held || fv.ended);
  reel.classList.toggle("hush", off && blocked && !stopped); reel.classList.toggle("still", stopped); reel.classList.toggle("end", fv.ended); reel.classList.toggle("fresh", stopped && !fv.currentTime);
  icon(fSound, off ? "volume-x" : "volume-2"); fSound.setAttribute("aria-label", off ? "Turn on sound" : "Turn off sound");
  icon(fPlay, fv.ended ? "rotate-ccw" : fv.paused ? "play" : "pause"); fPlay.setAttribute("aria-label", fv.ended ? "Play again" : fv.paused ? "Play" : "Pause");
  icon(fBig, fv.ended ? "rotate-ccw" : "play"); fBig.setAttribute("aria-label", fv.ended ? "Play the film again" : "Play the film");
}
async function roll() {
  if (held || !onScreen || document.hidden || fv.ended) return;
  fv.muted = quiet || (blocked && !navigator.userActivation?.hasBeenActive);
  try { await fv.play(); if (!fv.muted) blocked = false; }
  catch (e) { if (e.name === "NotAllowedError" && !fv.muted) { blocked = true; fv.muted = true; try { await fv.play(); } catch (e2) { if (e2.name === "NotAllowedError") held = true; } } }
  face();
}
function loud() {   // only from a real click or key
  quiet = false; try { localStorage.folioFilmQuiet = "0"; } catch {}
  if (blocked && fv.currentTime < 10) fv.currentTime = 0;
  blocked = false; fv.muted = false; roll();
}
function first(e) {
  if (!blocked || quiet || e.target.closest?.(".reel button, a:not([href^='#']), .dl") || (e.type === "keydown" && /^(Escape|Tab|Shift|Control|Alt|Meta|Arrow|Page|F\d)/.test(e.key))) return;
  if (onScreen) loud(); else blocked = false;   // scrolled away: the sound is there when they come back
}
addEventListener("click", first, true); addEventListener("keydown", first, true);
fSound.onclick = () => { if (fv.muted) loud(); else { quiet = true; blocked = false; fv.muted = true; try { localStorage.folioFilmQuiet = "1"; } catch {} face(); } };
const flick = () => { if (fv.paused) { held = false; if (fv.ended) fv.currentTime = 0; roll(); } else { held = true; fv.pause(); } };
fPlay.onclick = fBig.onclick = flick;
let wasBlocked = false; addEventListener("pointerdown", () => wasBlocked = blocked && !quiet, true);
fv.onclick = () => { if (wasBlocked) wasBlocked = false; else flick(); };   // the click that brought the sound in does not also pause
$("#fFull").onclick = () => document.fullscreenElement ? document.exitFullscreen() : reel.requestFullscreen ? reel.requestFullscreen() : fv.webkitEnterFullscreen?.();
fSeek.oninput = () => { if (fv.duration) { fv.currentTime = fSeek.value * fv.duration; if (!held) roll(); } };
fv.ontimeupdate = () => { const p = fv.duration ? fv.currentTime / fv.duration : 0; fSeek.value = p; fSeek.style.setProperty("--p", p * 100 + "%"); fSeek.setAttribute("aria-valuetext", Math.round(fv.currentTime) + " seconds"); };
for (const t of ["play", "pause", "ended", "volumechange"]) fv.addEventListener(t, face);
reel.onpointermove = () => { reel.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => reel.classList.add("idle"), 2200); };
new IntersectionObserver(e => { onScreen = e.at(-1).isIntersecting; onScreen ? roll() : fv.pause(); }, { threshold: .5 }).observe(reel);
document.addEventListener("visibilitychange", () => document.hidden ? fv.pause() : roll());
// the wall: nine wallpapers on a curved wall that turns slowly behind the film. It spins in once and settles into the drift.
// Drawn by the graphics card in one pass; still with reduced motion, a plain picture where WebGL2 is missing, stopped while out of sight.
const wall = async (cv, host, core, shade) => {
  const tiny = small.matches, TW = tiny ? 400 : 800, TH = tiny ? 500 : 1000, flat = () => { cv.classList.remove("on"); host.classList.add("flat"); };
  const gl = cv.getContext("webgl2", { antialias: false, powerPreference: "low-power" }); if (!gl) return flat();
  const im = new Image(); im.src = `img/hero-wall${tiny ? "-s" : ""}.webp`; try { await im.decode(); } catch { return flat(); }
  const vs = `#version 300 es
  void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0,1);}`, fs = `#version 300 es
  precision highp float;precision highp sampler2DArray;uniform sampler2DArray pic;uniform vec4 box;uniform vec4 wall;uniform vec2 shade;uniform float mid;out vec4 o;
  void main(){
    vec2 p=vec2(gl_FragCoord.x,box.y-gl_FragCoord.y);float t=(p.x-mid)/max(mid,box.x-mid),a=abs(t);
    float h=box.w+(wall.x-box.w)*pow(a,wall.w),u=(atan(t*2.3)/2.3223+.5)*wall.y+wall.z,v=(p.y-box.z)/h+.5;
    float f=fract(u),e=fwidth(u),d=1./h;vec2 q=vec2((f-.025)/.95,v);
    float m=smoothstep(.025-e*.5,.025+e*.5,f)*smoothstep(.025-e*.5,.025+e*.5,1.-f)*smoothstep(-d,d,v)*smoothstep(-d,d,1.-v);
    vec3 c=textureGrad(pic,vec3(clamp(q,0.,1.),mod(floor(u),9.)),vec2(dFdx(u),dFdx(v)),vec2(0.,dFdy(v))).rgb;
    float k=m*(1.-(shade.x+shade.y*(1.-a)*(1.-a)));o=vec4(c*k,k);}`;
  let pr, U, raf = 0, seen = true, from = 0, spent = 0;
  function make() {
    pr = gl.createProgram();
    for (const [k, t] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, t); gl.compileShader(x); gl.attachShader(pr, x); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr); U = n => gl.getUniformLocation(pr, n); U = { box: U("box"), wall: U("wall"), shade: U("shade"), mid: U("mid") };
    const T = gl.TEXTURE_2D_ARRAY, cut = document.createElement("canvas"), x = cut.getContext("2d"); cut.width = TW; cut.height = TH;
    gl.bindTexture(T, gl.createTexture()); gl.texStorage3D(T, tiny ? 9 : 10, gl.RGBA8, TW, TH, 9);
    for (let i = 0; i < 9; i++) { x.drawImage(im, i % 3 * TW, (i / 3 | 0) * TH, TW, TH, 0, 0, TW, TH); gl.texSubImage3D(T, 0, 0, 0, i, TW, TH, 1, gl.RGBA, gl.UNSIGNED_BYTE, cut); }
    gl.generateMipmap(T); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return true;
  }
  function draw() {
    if (gl.isContextLost()) return;
    const W = host.clientWidth, H = host.clientHeight, s = Math.min(devicePixelRatio || 1, 2, 2880 / W), w = Math.round(W * s), h = Math.round(H * s), fh = core.offsetHeight, ph = small.matches;
    if (document.fullscreenElement) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    const edge = ph ? fh * 2.15 : Math.max(H * 1.16, fh * 2.5), cy = core.offsetTop + fh / 2, n = ph ? 7 : Math.min(18, Math.max(8, 9.1 * W / H));
    const turn = calm ? 0 : spent * .035 - 3.2 * (1 - Math.min(1, spent / 3.4)) ** 4;
    gl.uniform2f(U.shade, ...shade); gl.uniform1f(U.mid, (core.offsetLeft + core.offsetWidth / 2) * s); gl.uniform4f(U.box, w, h, cy * s, fh * s * (ph ? 1.3 : .75)); gl.uniform4f(U.wall, edge * s, n, 9 + (turn - n / 2) % 9 + 9, ph ? 1.6 : 2.2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const tick = now => { raf = requestAnimationFrame(tick); spent += Math.min(.05, (now - (from || now)) / 1000); from = now; draw(); };
  const go = () => { cancelAnimationFrame(raf); from = 0; if (seen && !document.hidden) calm ? draw() : raf = requestAnimationFrame(tick); };
  if (!make()) return flat();
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(raf); flat(); });
  cv.addEventListener("webglcontextrestored", () => { if (make()) { cv.width = 0; host.classList.remove("flat"); cv.classList.add("on"); go(); } });
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; go(); }).observe(host); document.addEventListener("visibilitychange", go);
  new ResizeObserver(() => { if (calm) draw(); }).observe(host);
  draw(); cv.classList.add("on");
};
wall($("#wall"), home, reel, [.12, .5]);
// and again at the very end, where the film's place is taken by the last word
{ const o = new IntersectionObserver(e => { if (e.at(-1).isIntersecting) { o.disconnect(); wall($("#wall2"), $("#download"), $("#endbox"), [.2, .72]); } }, { rootMargin: "100% 0px" }); o.observe($("#download")); }
// 244 requests, 24 left. The dots fill whatever the words leave free, always exactly 244 of them, and one goes out per step of the number.
// The number rolls like a counter: every digit is drawn many times along the way it moved, so it smears while fast and lands sharp.
{ const sec = $("#light"), box = $("#reqs"), words = $(".mid", sec), num = $("#count"), N = 244, K = 24, T = 4600, WAIT = 700, bx = box.getContext("2d");
  const roll = document.createElement("canvas"), rx = roll.getContext("2d"); roll.setAttribute("aria-hidden", "true"); num.append(roll); num.classList.add("roll");
  const order = [...Array(N).keys()], rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77);
  for (let i = N - 1; i > 0; i--) { const k = rnd() * (i + 1) | 0; [order[i], order[k]] = [order[k], order[i]]; }
  const rank = []; order.forEach((v, i) => rank[v] = i);
  const val = ms => N - (N - K) * (1 - (1 - cl(ms / T) ** 1.5) ** 3);   // slow start, slow landing
  const gone = Array(N - K); for (let i = 0, ms = 0; i < N - K; i++) { while (ms < T && val(ms) > N - 1 - i + .02) ms += 4; gone[i] = ms; }
  const cross = gone[N - 100];                                          // when the third digit leaves
  const speed = ms => (val(ms - 8) - val(ms + 8)) / 16;                 // steps per ms
  const wheel = (ms, unit) => { const v = val(ms); if (unit === 1) return v; const w = Math.min(unit, Math.max(1, speed(ms) * 160)), r = v % unit; return Math.floor(v / unit) + Math.max(0, (r - (unit - w)) / w); };
  let raf = 0, cells = [], rad = 0, now = calm ? 1e6 : 0, d = 1, glyph = [], cw = 0, cap = 0, pitch = 0;
  const digits = () => { const cs = getComputedStyle(num), fs = parseFloat(cs.fontSize), font = `${cs.fontWeight} ${fs * d}px ${cs.fontFamily}`; rx.font = font;
    const m = [..."0123456789"].map(c => rx.measureText(c)); cap = Math.max(...m.map(x => x.actualBoundingBoxAscent)); const wide = Math.max(...m.map(x => x.width)); cw = wide - fs * d * .05; pitch = cap * 1.3;
    glyph = m.map((x, i) => { const g = document.createElement("canvas"); g.width = Math.ceil(wide); g.height = Math.ceil(cap * 1.06); const c = g.getContext("2d"); c.font = font; c.fillStyle = cs.getPropertyValue("--text") || "#f2f0f6"; c.fillText(i, (wide - x.width) / 2, cap * 1.02); return g; });
    roll.width = Math.ceil(cw * 3 + wide * .2); roll.height = Math.ceil(cap * 1.4); roll.style.width = roll.width / d + "px"; roll.style.height = roll.height / d + "px"; };
  const number = ms => { const W = roll.width, H = roll.height, out = cl((ms - cross + 260) / 520), left = 1 - out * out * (3 - 2 * out), x0 = (W - cw * (2 + left)) / 2 - cw * (1 - left), top = (H - cap * 1.06) / 2;
    rx.globalCompositeOperation = "source-over"; rx.clearRect(0, 0, W, H);
    [100, 10, 1].forEach((unit, col) => { const at = wheel(ms, unit), was = wheel(Math.max(0, ms - 26), unit), run = Math.min((was - at) * .55, .2), n = run * pitch < 1.5 ? 1 : Math.min(90, Math.ceil(run * pitch / 2) + 2), x = x0 + col * cw - (glyph[0].width - cw) / 2;
      rx.save(); rx.beginPath(); rx.rect(x, 0, glyph[0].width, H); rx.clip();
      const draw = (q, al) => { const b = Math.floor(q), f = q - b; for (const k of [b, b + 1]) { if (unit === 100 && k < 1) continue; const y = top + (f - (k - b)) * pitch * -1; if (y > H || y < -cap * 1.1) continue; rx.globalAlpha = al; rx.drawImage(glyph[((k % 10) + 10) % 10], x, y); } };
      if (n === 1) draw(at, unit === 100 ? left : 1); else { rx.globalCompositeOperation = "lighter"; for (let i = 0; i < n; i++) draw(at + run * i / (n - 1), (unit === 100 ? left : 1) * 1.1 / n); }
      rx.restore(); });
    rx.globalAlpha = 1; rx.globalCompositeOperation = "destination-in"; const e = (H - cap) / 2 / H * .85, g = rx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "transparent"); g.addColorStop(e, "#000"); g.addColorStop(1 - e, "#000"); g.addColorStop(1, "transparent"); rx.fillStyle = g; rx.fillRect(0, 0, W, H); };
  const dots = ms => { bx.setTransform(d, 0, 0, d, 0, 0); bx.clearRect(0, 0, box.width, box.height); const ac = getComputedStyle(sec).getPropertyValue("--ac") || "#a9c";
    cells.forEach(([x, y], i) => { const keep = rank[i] < K, p = keep ? 0 : cl((ms - gone[rank[i] - K]) / 480), s = p < .3 ? 1 + .14 * Math.sin(p / .3 * Math.PI) : 1 - .7 * (1 - (1 - (p - .3) / .7) ** 3);
      bx.globalAlpha = 1 - .72 * p; bx.fillStyle = keep ? "#fff" : ac; bx.beginPath(); bx.arc(x, y, rad * s, 0, 7); bx.fill(); }); bx.globalAlpha = 1; };
  const paint = () => { if (cells.length) { dots(now); number(Math.min(now, T)); } };
  const lift = e => parseFloat(getComputedStyle(e.closest(".rv") || $(".w", e) || e).translate.split(" ")[1]) || 0;   // words wait a little lower before they enter: measure where they will land
  const lay = () => { d = Math.min(2, devicePixelRatio || 1); digits();
    const W = sec.clientWidth, H = sec.clientHeight, s = sec.getBoundingClientRect(), g = 22, rects = [...$$("h2, .count span, .also p, .note a", words)].map(e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), o = lift(e); return [b.left - s.left - g, b.right - s.left + g, b.top - o - s.top - g, b.bottom - o - s.top + g]; });
    const b = num.getBoundingClientRect(), up = lift(num), mx = b.left + b.width / 2 - s.left, half = cw * 1.5 / d; rects.push([mx - half - g, mx + half + g, b.top - up - s.top - g, b.bottom - up - s.top + g]); let c = 90, all = [];
    for (; c > 8; c -= .5) { all = []; const nx = Math.floor(W / c), ny = Math.floor(H / c), ox = (W - nx * c) / 2, oy = (H - ny * c) / 2;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = ox + (i + .5) * c, y = oy + (j + .5) * c; if (rects.some(([a, b, t, d]) => x > a - c * .3 && x < b + c * .3 && y > t - c * .3 && y < d + c * .3)) continue; all.push([x, y]); }
      if (all.length >= N) break; }
    const near = new Set(all.map((p, i) => [Math.hypot((p[0] - W / 2) / W, (p[1] - H / 2) / H), i]).sort((a, b) => a[0] - b[0]).slice(0, all.length - N).map(v => v[1]));
    cells = all.filter((_, i) => !near.has(i)); rad = c * .3; box.width = W * d; box.height = H * d; paint(); };
  new ResizeObserver(lay).observe(sec); document.fonts?.ready.then(lay);
  if (!calm) new IntersectionObserver(e => { const on = e.at(-1).isIntersecting; cancelAnimationFrame(raf); now = 0; if (!on) return paint();
    const t0 = performance.now() + WAIT; (function f(t) { now = Math.max(0, t - t0); paint(); if (now < T + 1500) raf = requestAnimationFrame(f); })(performance.now()); }, { threshold: .45 }).observe(sec);
}
face(); requestAnimationFrame(() => requestAnimationFrame(() => home.classList.add("go")));
track();

// privacy: the full list of addresses opens over the page; a click outside closes it
{ const d = $("#log"); $("#logOpen").onclick = () => d.showModal(); $("button", d).onclick = () => d.close(); d.onclick = e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }; }
