(() => {
"use strict";
const HOME = [25.1988837, 55.3857707];
const $ = s => document.getElementById(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
// Ticks and quotes stay on this phone only.
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem("list." + k)); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("list." + k, JSON.stringify(v)); } catch (e) {} }
};
const done = store.get("done", {}), quote = store.get("quote", {}), open = {};
let asked = store.get("ask", {});
let mode = store.get("mode", "home"), showAll = store.get("all", false), hideDone = store.get("hide", false), sierra = store.get("sierra", false);
let me = null, watchId = null, active = null, sortedAt = null, pending = false, jump = false;

const ASK = ["Fits the 6.5 ft bed", "Price fitted, with VAT", "How many kg it holds", "Double wall aluminium", "Locks on both sides", "In stock, or how many days", "Warranty in writing", "Where the rain water drains", "Card or cash only"];
const HELLO = "Hi, I have a 2021 GMC Sierra 1500 extended cab with the 6.5 ft bed. Do you have a bed cover for it? Please send the type, the total price fitted with VAT, how many kg it holds, and a video of one fitted with the lock.";
const today = new Date(Date.now() + 144e5).getUTCDay(); // Dubai is UTC+4
const chat = s => { const n = s.w && s.w.match(/wa\.me\/(\d+)$/), m = !s.w && s.t && /^05\d{8}$/.test(s.t); return n || m ? `https://wa.me/${n ? n[1] : "971" + s.t.slice(1)}?text=${encodeURIComponent(HELLO)}` : s.w; };

const rad = d => d * Math.PI / 180;
const km = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const fmt = d => d < 0.95 ? Math.max(50, Math.round(d * 20) * 50) + " m" : d < 9.95 ? d.toFixed(1) + " km" : Math.round(d) + " km";
const dist = s => mode === "me" && me ? km(me, s.p) : (s.k != null ? s.k : km(HOME, s.p));

/* map */
const map = L.map("map", { zoomControl: false, attributionControl: true, maxZoom: 18 }).setView([25.183, 55.362], 13);
map.attributionControl.setPrefix(false);
// English and Arabic labels. Falls back to the standard map if that server does not answer.
const base = L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
let loaded = 0, failed = 0;
base.on("tileload", () => loaded++);
base.on("tileerror", () => {
  if (++failed < 4 || loaded || !map.hasLayer(base)) return;
  map.removeLayer(base);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: base.options.attribution }).addTo(map);
});
L.marker(HOME, { icon: L.divIcon({ className: "home", html: `<b>${ico("home")}</b>`, iconSize: [26, 26] }), interactive: false, zIndexOffset: -500 }).addTo(map);
let dot = null, ring = null;
const pins = {};

function pinIcon(s, n) {
  const c = ["pin", s.s ? "" : "call", done[s.id] ? "done" : "", s.x === 1 ? "rough" : "", active === s.id ? "on" : ""].filter(Boolean).join(" ");
  return L.divIcon({ className: "", html: `<div class="${c}"><b>${n}</b></div>`, iconSize: [42, 42] });
}

/* list */
const visible = () => SHOPS.filter(s => s.p && (showAll || s.s) && (!sierra || s.f) && !(hideDone && done[s.id]));
let current = [];

function row(s, n) {
  const d = !!done[s.id], lines = open[s.id] ? s.c : s.f ? [] : s.c.length < 4 ? s.c : s.c.slice(0, 3), wa = chat(s), h = s.o && s.o[today];
  const maps = s.g ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.n)}&destination_place_id=${s.g}` : s.p && !s.x ? `https://www.google.com/maps/dir/?api=1&destination=${s.p}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.n + " " + s.a + " " + s.e)}`;
  const acts = [
    s.t && `<a class="main" href="tel:${s.t}">${ico("phone")}Call</a>`,
    wa && `<a href="${esc(wa)}" target="_blank" rel="noopener">${ico("chat")}WhatsApp</a>`,
    s.i && `<a href="https://www.instagram.com/${esc(s.i)}/" target="_blank" rel="noopener">${ico("cam")}Instagram</a>`,
    s.p && `<a href="${esc(maps)}" target="_blank" rel="noopener">${ico("go")}Directions</a>`
  ].filter(Boolean).join("");
  const place = [s.a, s.e === "Dubai" && !/Sharjah/.test(s.a) ? "" : s.e].filter(Boolean).join(", ");
  return `<li class="shop${s.s ? "" : " call"}${d ? " done" : ""}${active === s.id ? " on" : ""}" id="s-${s.id}" data-id="${s.id}">
<button class="tick" data-do="tick" aria-pressed="${d}" aria-label="Mark ${esc(s.n)} as done"><i>${ico("check")}</i></button>
<div class="body"><button class="name" data-do="pin">${n ? `<b class="num">${n}</b>` : ""}<span>${esc(s.n)}</span></button>
<p class="meta">${s.p ? `<b>${s.x === 2 ? "about " : ""}${fmt(dist(s))}</b>, ` : ""}${esc(place)}</p>
${h ? `<p class="hrs${h === "closed" ? " shut" : ""}">${h === "closed" ? "Closed today" : /^open/.test(h) ? "Open 24 hours" : "Today " + esc(h)}</p>` : ""}
${s.f ? `<div class="fit"><b>For your Sierra</b><ul>${s.f.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
${lines.length ? `<ul class="covers">${lines.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
${lines.length < s.c.length ? `<button class="more" data-do="more">${s.f ? "All covers here" : "Show all " + s.c.length}</button>` : ""}
${acts ? `<div class="acts">${acts}</div>` : ""}
${d || quote[s.id] ? `<label class="quote">Quote <input data-quote type="text" maxlength="80" placeholder="Price and cover they offered" value="${esc(quote[s.id] || "")}"></label>` : ""}
</div></li>`;
}

function render() {
  const list = visible().map(s => ({ s, d: dist(s) })).sort((a, b) => a.d - b.d).map(o => o.s);
  current = list;
  $("list").innerHTML = list.length ? list.map((s, i) => row(s, i + 1)).join("") : `<li class="empty">Nothing left to show. Turn off Hide done to see every shop.</li>`;
  const web = SHOPS.filter(s => !s.p && (!sierra || s.f) && !(hideDone && done[s.id]));
  $("list2").innerHTML = web.map(s => row(s, 0)).join("");
  $("online").hidden = !web.length;
  const seen = {};
  list.forEach((s, i) => {
    if (s.x === 2) return;
    seen[s.id] = 1;
    if (!pins[s.id]) pins[s.id] = L.marker(s.p, { keyboard: false, title: s.n }).on("click", () => select(s.id, true));
    pins[s.id].setIcon(pinIcon(s, i + 1)).setZIndexOffset((s.s ? 1000 : 0) + (active === s.id ? 5000 : 0) - i);
    if (!map.hasLayer(pins[s.id])) pins[s.id].addTo(map);
  });
  for (const id in pins) if (!seen[id]) map.removeLayer(pins[id]);
  const near = mode === "me" && me, nd = SHOPS.filter(s => done[s.id]).length, extra = SHOPS.filter(s => s.p && !s.s).length;
  $("sub").textContent = (near ? `${list.length} shops, nearest to you first. Straight line.` : `${list.length} shops, nearest to Nad Al Hamar first. By road.`) + (nd ? ` ${nd} done.` : "");
  $("f-all").textContent = `${showAll ? "" : "+"}${extra} to call`;
  $("f-all").setAttribute("aria-label", `Show ${extra} more shops with no cover found online, call first`);
  $("f-fit").setAttribute("aria-pressed", sierra);
  $("f-all").setAttribute("aria-pressed", showAll);
  $("f-hide").setAttribute("aria-pressed", hideDone);
  $("m-home").setAttribute("aria-pressed", mode === "home");
  $("m-me").setAttribute("aria-pressed", mode === "me");
  $("locate").setAttribute("aria-pressed", watchId !== null);
  sortedAt = me;
}

function select(id, scroll) {
  active = active === id && !scroll ? null : id;
  document.querySelectorAll(".shop.on").forEach(e => e.classList.remove("on"));
  current.forEach((s, i) => { if (pins[s.id]) pins[s.id].setIcon(pinIcon(s, i + 1)).setZIndexOffset((s.s ? 1000 : 0) + (active === s.id ? 5000 : 0) - i); });
  const el = $("s-" + id);
  if (active && el) {
    el.classList.add("on");
    if (scroll) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });
  }
}

function fit() {
  const near = mode === "me" && me, pts = current.filter(s => s.x !== 2).slice(0, near ? 6 : 12).map(s => s.p);
  pts.push(near ? me : HOME);
  map.fitBounds(L.latLngBounds(pts), { padding: [34, 34], maxZoom: 16 });
}

/* location */
const say = t => { $("msg").textContent = t || ""; $("msg").hidden = !t; };
function found(pos) {
  const first = !me; me = [pos.coords.latitude, pos.coords.longitude];
  say("");
  if (!dot) {
    ring = L.circle(me, { radius: pos.coords.accuracy, stroke: false, fillColor: "#1a73e8", fillOpacity: .13, interactive: false }).addTo(map);
    dot = L.marker(me, { icon: L.divIcon({ className: "me", html: "<b></b>", iconSize: [20, 20] }), interactive: false, zIndexOffset: 9000 }).addTo(map);
  }
  dot.setLatLng(me); ring.setLatLng(me).setRadius(Math.min(pos.coords.accuracy, 2000));
  // Re-sort while the list is at the top. If you are reading further down, wait until you scroll back.
  if (mode === "me" && (first || !sortedAt || km(sortedAt, me) > 0.2)) {
    if (!first && (scrollY > 80 || (document.activeElement && document.activeElement.matches("[data-quote]")))) pending = true; else render();
  }
  if (mode === "me" && first) fit(); else if (jump) map.setView(me, Math.max(map.getZoom(), 15));
  jump = false;
}
function lost(err) {
  if (me && err.code !== 1) return;
  stop();
  say(err.code === 1 ? "Location is blocked for this page. On iPhone open Settings, Privacy, Location Services, Safari Websites and choose While Using. Then tap Near me again." : "Could not find your location. Check that Location Services is on, then tap Near me again.");
  mode = "home"; store.set("mode", mode); render(); fit();
}
function stop() { if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null; }
function start() {
  if (!("geolocation" in navigator)) return lost({ code: 2 });
  if (watchId === null) { if (!me) say("Finding you"); watchId = navigator.geolocation.watchPosition(found, lost, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }); }
  $("locate").setAttribute("aria-pressed", true);
}
function setMode(m) {
  mode = m; store.set("mode", m); active = null;
  if (m === "me") start();
  render();
  if (m === "home" || me) fit();
  scrollTo({ top: 0 });
}

$("m-home").onclick = () => setMode("home");
$("m-me").onclick = () => setMode("me");
$("locate").onclick = () => { jump = !me; start(); if (me) map.setView(me, Math.max(map.getZoom(), 15)); };
$("f-all").onclick = () => { showAll = !showAll; store.set("all", showAll); render(); };
$("f-fit").onclick = () => { sierra = !sierra; store.set("sierra", sierra); render(); fit(); };
$("f-hide").onclick = () => { hideDone = !hideDone; store.set("hide", hideDone); render(); };

document.querySelector("main").addEventListener("click", e => {
  const b = e.target.closest("[data-do]"); if (!b) return;
  const id = b.closest(".shop").dataset.id, act = b.dataset.do;
  if (act === "tick") {
    if (done[id]) delete done[id]; else done[id] = Date.now();
    store.set("done", done);
    const top = $("s-" + id).getBoundingClientRect().top; render();
    const el = $("s-" + id); if (el) { scrollBy(0, el.getBoundingClientRect().top - top); el.querySelector(".tick").focus({ preventScroll: true }); }
  } else if (act === "more") { open[id] = 1; render(); }
  else if (act === "pin") {
    const s = SHOPS.find(x => x.id === id); select(id, false);
    if (active && s.p && s.x !== 2) map.setView(s.p, Math.max(map.getZoom(), 15));
  }
});
document.addEventListener("input", e => {
  if (!e.target.matches("[data-quote]")) return;
  const id = e.target.closest(".shop").dataset.id, v = e.target.value.trim();
  if (v) quote[id] = v; else delete quote[id];
  store.set("quote", quote);
});
document.addEventListener("focusin", e => { if (e.target.matches("[data-quote]")) document.body.classList.add("typing"); });
document.addEventListener("focusout", e => { if (e.target.matches("[data-quote]")) document.body.classList.remove("typing"); });
addEventListener("scroll", () => { if (pending && scrollY < 40) { pending = false; render(); } }, { passive: true });

/* questions for the counter */
function askDraw() {
  $("askl").innerHTML = ASK.map((q, i) => `<label><input type="checkbox" data-ask="${i}"${asked[i] ? " checked" : ""}>${q}</label>`).join("");
  $("askn").textContent = `${ASK.filter((q, i) => asked[i]).length} of ${ASK.length}`;
}
$("askl").addEventListener("change", e => { const i = e.target.dataset.ask; if (e.target.checked) asked[i] = 1; else delete asked[i]; store.set("ask", asked); $("askn").textContent = `${ASK.filter((q, n) => asked[n]).length} of ${ASK.length}`; });
$("askc").onclick = () => { asked = {}; store.set("ask", asked); askDraw(); };

new ResizeObserver(() => { document.documentElement.style.setProperty("--toph", $("top").offsetHeight + "px"); map.invalidateSize(); }).observe($("top"));

askDraw(); render(); fit();
if (mode === "me") start();
else if (navigator.permissions) navigator.permissions.query({ name: "geolocation" }).then(p => { if (p.state === "granted") start(); }).catch(() => {});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
