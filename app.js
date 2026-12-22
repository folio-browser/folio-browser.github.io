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

const W = { lake: "Blue lake", sunset: "Pink sunset", stars: "Purple night", dnieper: "Green moonlight", sand: "Desert sand" }, pal = {}, src = k => k === "own" ? own : `img/paint-${k}.webp`;
let own = "", shown = "", pinned = "", active = null, claude = 0;
const load = async k => { if (pal[k]) return pal[k]; const im = new Image(); im.src = src(k); await im.decode(); return pal[k] = palette(im); };
// The new wallpaper spreads out from the tab (or dot, or card) that asked for it
async function paint(k, at) {
  if (k === shown) return; shown = k; const p = await load(k); if (shown !== k) return;
  const d = document.createElement("div"); d.style.backgroundImage = `url("${src(k)}")`; $("#walls").append(d);
  R.style.setProperty("--ac", hex(p.accent)); R.style.setProperty("--side", hex(p.side));
  for (const b of $$("[data-k]")) { b.classList.toggle("on", b.dataset.k === k); b.setAttribute("aria-pressed", b.dataset.k === k); }
  const [x, y] = at || [innerWidth / 2, innerHeight / 2], r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  if (!calm && $("#walls").children.length > 1) await d.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], { duration: 1100, easing: "cubic-bezier(.5,0,.15,1)" }).finished;
  while (d.previousSibling) d.previousSibling.remove();
}
const mid = e => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pick = (k, e) => { stop(); pinned = pinned === k && k !== "own" ? "" : k; paint(pinned || (active === ideas ? TURN[level] : active.dataset.w), mid(e)); };
for (const k in W) {
  const b = document.createElement("button"); b.dataset.k = k; b.setAttribute("aria-label", W[k]); b.innerHTML = "<i></i>"; load(k).then(p => b.style.setProperty("--d", hex(p.accent))); $("#dots").append(b);
  const li = document.createElement("li"), c = document.createElement("button"); c.dataset.k = k; c.style.backgroundImage = `url(${src(k)})`; c.innerHTML = `<span>${W[k]}</span>`; li.append(c); $("#picks").append(li);
  b.onclick = () => pick(k, b); c.onclick = () => pick(k, c);
}
$("#picks").insertAdjacentHTML("beforeend", '<li><label data-own><input type="file" accept="image/*" class="own"><i class="ic" style="--i:url(img/icons/lucide-image.svg)"></i><span>Your own picture</span></label></li>');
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
    C.toggle("deep", s.id !== "home" && s.id !== "download"); if (s.id !== "claude") stop(); if (!pinned) paint(s === ideas ? TURN[level] : s.dataset.w, small.matches ? [innerWidth / 2, innerHeight] : mid(t)); }
  if (active.id === "claude" && !jump && active.getBoundingClientRect().top < innerHeight * .4) run();
}
// Every browser gets its own moment: scrolling decides whose turn it is, the pull itself always plays at its own pace, one after another.
const ideas = $("#ideas"), stick = $(".stick"), figs = $$("#orbit figure"), core = $(".core"), says = $$(".say"), cl = t => Math.min(1, Math.max(0, t)), ease = t => t * t * (3 - 2 * t);
const TURN = ["stars", "sunset", "lake", "sand", "dnieper", "stars", "lake"], FIRST = .45, STEP = .7, PULL = .95, a = figs.map(() => 0);
let clock = 0, level = 0, spin = 0, size = 1, loop = 0, then = 0, flip = null, full = 0;
const corePos = () => { const b = stick.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height * (small.matches ? .56 : .63)]; };
function say(n, quick) {   // the title changes with the same circle that brings the wallpaper
  if (n === level) return; const from = says[level], to = says[n]; level = n; stick.classList.toggle("done", n === 6); if (n === 6 && !quick) core.animate([{ scale: 1 }, { scale: 1.45 }, { scale: .92 }, { scale: 1 }], { duration: 900, easing: "cubic-bezier(.2,.8,.3,1)" }); flip?.forEach(f => f.cancel()); flip = null;
  says.forEach(e => { e.className = e === to ? "say in" : e === from && !quick ? "say out" : "say"; });
  if (active === ideas && !pinned) paint(TURN[n], corePos());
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
    if (was < 1 && t >= 1) core.animate([{ scale: 1 }, { scale: 1.22 }, { scale: .95 }, { scale: 1 }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" });
  });
  size += (1 + got * .07 - size) * (1 - Math.exp(-dt * 7)); core.style.transform = `translateY(${cy}px) scale(${size})`;
  full = got === 5 ? full + dt : 0; say(got === 5 && p > FIRST + 5 * STEP + .1 && (full > 1.7 || level === 6) ? 6 : got);   // Firefox gets its moment too
  loop = requestAnimationFrame(orbit);
}
if (calm) ideas.classList.add("calm");
else new IntersectionObserver(e => { cancelAnimationFrame(loop); then = 0;
  if (e.at(-1).isIntersecting) loop = requestAnimationFrame(orbit);
  else { const past = ideas.getBoundingClientRect().top < 0; a.fill(past ? 1 : 0); size = past ? 1.35 : 1; say(past ? 6 : 0, true); } }).observe(ideas);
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
  for (const [i, k] of ["stars", "dnieper", "sand"].entries()) {
    const b = $(`#dots [data-k=${k}]`); if (!await glide(spots || C.contains("shut") ? (spots || [() => [innerWidth / 2, innerHeight / 2]])[i % (spots?.length || 1)]() : mid(b), id)) return;
    ptr.firstChild.animate([{ scale: 1 }, { scale: .8 }, { scale: 1 }], { duration: 260, easing: "ease-out" }); if (!pinned) paint(k, pos); await wait(1500); if (claude !== id) return;
  }
  await glide([innerWidth * .62, innerHeight * .55], id); await wait(1600); if (claude === id) stop();
}
$("#stop").onclick = stop;
const vids = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !calm) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: .35 }); $$("video").forEach(v => { if (calm) v.controls = true; vids.observe(v); });
$("#hide").onclick = () => small.matches ? C.remove("drawer") : (C.add("shut"), $("#open").focus({ preventScroll: true })); $("#open").onclick = () => { C.remove("shut"); $("#hide").focus({ preventScroll: true }); }; $("#rel").onclick = () => location.reload(); $("#menu").onclick = () => C.add("drawer"); $("#veil").onclick = () => C.remove("drawer"); addEventListener("keydown", e => e.key === "Escape" && C.remove("drawer"));
// download: your system first. The release scripts edit the next four lines (publish-update.sh, publish-windows.sh): keep their shape.
const REL = "https://github.com/folio-browser/desktop/releases";
const WIN_READY = true;
const win = WIN_READY ? { href: REL + "/download/v0.5.3b/Folio-Setup.exe", label: "Download for Windows" }
  : { href: "#download", label: "Windows version coming soon" };
const lin = { href: REL + "/download/v0.5.2b/Folio-linux-x86_64.tar.xz", label: "Download for Linux" };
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
const pay = sham => { $("#tabKofi").setAttribute("aria-selected", !sham); $("#tabSham").setAttribute("aria-selected", sham); $("#payKofi").hidden = sham; $("#paySham").hidden = $("#shamQr").hidden = !sham; };
$("#tabKofi").onclick = () => pay(false); $("#tabSham").onclick = () => pay(true);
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
for (const t of $$("main .chips, main .stats, main .log, main .picks, main details, main .btn, main .shot:not(video), main .note, #orbit")) if (!t.closest("#ideas, .film, footer")) t.classList.add("rv");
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
track();
