{
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const loop = (slug, no) => `<img src="assets/loops/${slug}-${no}.jpg" alt="" loading="lazy"><video muted loop playsinline preload="none" data-src="assets/loops/${slug}-${no}.mp4"></video>`;

/* Render the work from work.js */
const cover = ([id, title, views, file], cls, label) => file
  ? `<button type="button" class="${cls}" data-reel="${AI_SLUG}/${id}" aria-label="Play ${esc(title)}">${loop(AI_SLUG, id)}${label}</button>`
  : `<a class="${cls}" data-ig="${id}" href="https://www.instagram.com/reel/${id}/" target="_blank" rel="noopener" aria-label="Play ${esc(title)}"><img src="assets/thumbnails/ai-${id}.jpg" alt="" loading="lazy" decoding="async">${label}</a>`;
const views = (n) => `<span class="count" data-n="${n}">${n}</span> views`;
$("#wall").innerHTML = AI_REELS.map((r, i) => cover(r, `cam${i === 0 ? " on" : ""}`, `<em></em><b>${esc(r[1])}<small>${views(r[2])}</small></b><i></i>`)).join("");
$("#hooks").innerHTML = AI_TOP.map((r) => `<article>${cover(r, "fresh", `<em></em><b hidden>${esc(r[1])}</b>`)}<div><h4>${esc(r[4])}</h4><p class="big">${views(r[2])}</p></div></article>`).join("");

/* One bar for every reel on the account */
const num = (v) => parseFloat(v) * (v.endsWith("M") ? 1e6 : 1e3);
const day = (d, o) => new Date(`${d}T12:00`).toLocaleDateString("en-GB", o);
const most = Math.max(...AI_ALL.map((r) => num(r[2])));
$("#chart").innerHTML = AI_ALL.map(([id, d, v], i) => `<a href="https://www.instagram.com/reel/${id}/" data-ig="${id}" data-i="${i}" target="_blank" rel="noopener" aria-label="${day(d, { day: "numeric", month: "long" })}, ${v} views"><i class="${num(v) >= 5e5 ? "hit" : ""}" style="height:${Math.max(1.2, num(v) / most * 100).toFixed(1)}%;transition-delay:${i * 14}ms"></i></a>`).join("");
$("#axis").innerHTML = AI_ALL.map(([, d], i) => i === 0 || d.slice(0, 7) !== AI_ALL[i - 1][1].slice(0, 7) ? `<span style="left:${(i / AI_ALL.length * 100).toFixed(2)}%">${day(d, { month: "short" })}</span>` : "").join("");
const read = $("#read"), hint = read.textContent;
const tell = (e) => { const a = e.target.closest("[data-i]"); if (a) { const [, d, v] = AI_ALL[a.dataset.i]; read.textContent = `${day(d, { day: "numeric", month: "long" })}: ${v} views`; } };
const chart = $("#chart"), thumb = matchMedia("(pointer: coarse)").matches;
chart.addEventListener("pointerover", tell);
// On a phone the bars are thin: slide a finger along them to read, tap the same bar again to watch
let picked = null;
const slideTo = (x, y) => { const a = document.elementFromPoint(x, y)?.closest("#chart [data-i]"); if (!a) return; chart.querySelector(".now-bar")?.classList.remove("now-bar"); a.classList.add("now-bar"); tell({ target: a }); return a; };
chart.addEventListener("touchmove", (e) => { const t = e.touches[0]; picked = slideTo(t.clientX, t.clientY) || picked; }, { passive: true });
chart.addEventListener("click", (e) => { const a = e.target.closest("[data-i]"); if (!thumb || !a || a === picked) return; e.preventDefault(); e.stopPropagation(); picked = slideTo(e.clientX, e.clientY) || a; read.textContent += ". Tap again to watch"; });
$("#chart").addEventListener("focusin", tell);
$("#chart").addEventListener("pointerleave", (e) => { if (e.pointerType === "touch") return; read.textContent = hint; });
$("#clients").insertAdjacentHTML("beforeend", CLIENTS.map((c) => `<article class="client"><div class="who"><img src="assets/clients/${c.slug}/profile/avatar-full.jpg" alt="" loading="lazy"><h3>${esc(c.name)}</h3><a class="text" href="${c.link}" target="_blank" rel="noopener">${esc(c.handle)}</a></div><div class="reels">${c.reels.map(([no, title]) => `<button type="button" class="reel" data-reel="${c.slug}/${no}" aria-label="Play ${esc(c.name)}: ${esc(title)}"><span>${loop(c.slug, no)}<em></em></span></button>`).join("")}</div></article>`).join(""));
$("#mosaic").innerHTML = THUMBS.map(([id, src]) => `<a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener" aria-label="Watch this video on YouTube"><img src="${src}" alt="Thumbnail design" loading="lazy"></a>`).join("");

/* Plans: the list, the form options and the picked plan all come from PLANS */
const planList = (set, top) => PLANS[set].cards.map((c, i) => `<article class="plan${i === 1 ? " top" : ""}"><h3>${esc(c.name)}${i === 1 ? `, ${top}` : ""}</h3><p class="big"><span class="count" data-n="${c.price}">${c.price}</span> <small>a month</small></p><p class="per">${esc(c.per)}</p><ul>${c.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><a class="btn" href="#contact" data-plan="${esc(c.name)}">Choose ${esc(c.name)}</a></article>`).join("");
$("#p-sys").innerHTML = planList("system", "best fit");
$("#p-edit").innerHTML = planList("edit", "most popular");
const cardsAll = [...PLANS.system.cards, ...PLANS.edit.cards];
$("#f-plan").innerHTML = ["", ...cardsAll.map((c) => c.name), "Script writing only"].map((n) => {
  const c = cardsAll.find((x) => x.name === n);
  return `<option value="${esc(n)}">${n ? esc(n) + (c ? `, ${c.price} a month` : "") : "Not sure yet"}</option>`;
}).join("");
const showPicked = () => {
  const c = cardsAll.find((x) => x.name === $("#f-plan").value), box = $("#picked");
  box.hidden = !c;
  if (c) box.innerHTML = `<p>Your plan</p><h3>${esc(c.name)}</h3><p class="big">${c.price} <small>a month</small></p><p>${esc(c.per)}</p>`;
};
const choosePlan = (name) => { $("#f-plan").value = name; showPicked(); };
$("#f-plan").addEventListener("change", showPicked);

/* Numbers count up when they come on screen: "1.4M" runs from 0 to 1.4 */
const roll = (el) => {
  const [, sign, raw, unit] = el.dataset.n.match(/^(\$?)([\d.,]+)(.*)$/), num = raw.replace(/,/g, "");
  if (calm) return;
  const end = +num, dec = (num.split(".")[1] || "").length, t0 = performance.now(), run = (el.run = (el.run || 0) + 1);
  const step = (t) => {
    if (el.run !== run) return;
    const p = Math.min(1, Math.max(0, (t - t0) / 1500));
    el.textContent = p < 1 ? sign + (end * (1 - (1 - p) ** 4)).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + unit : el.dataset.n;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
const counted = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { counted.unobserve(e.target); roll(e.target); }
}), { threshold: 0.6 });
document.querySelectorAll(".count").forEach((el) => counted.observe(el));

const grown = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove("flat"); grown.disconnect(); } }), { threshold: 0.35 });
if (!calm) { $("#chart").classList.add("flat"); grown.observe($("#chart")); }

/* Plan tabs */
const tabs = [...document.querySelectorAll("[role=tab]")];
// Phones show the plans as a row to swipe, starting on the recommended one
const middle = (panel) => { const c = panel.children[1]; if (panel.scrollWidth > panel.clientWidth) panel.scrollLeft = c.offsetLeft - (panel.clientWidth - c.offsetWidth) / 2; };
middle($("#p-sys"));
addEventListener("load", () => middle($("#p-sys")));
const openTab = (t) => tabs.forEach((x) => {
  const on = x === t, panel = document.getElementById(x.getAttribute("aria-controls"));
  x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; panel.hidden = !on;
  if (on) { panel.querySelectorAll(".count").forEach(roll); middle(panel); }
});
tabs.forEach((t, i) => {
  t.addEventListener("click", () => openTab(t));
  t.addEventListener("keydown", (e) => { if (/Arrow(Left|Right)/.test(e.key)) { const n = tabs[(i + 1) % tabs.length]; openTab(n); n.focus(); } });
});

/* Loops only load and play while they are on screen */
// Phones play the two clearest ones, the rest keep their picture
const inView = new Map(), few = matchMedia("(pointer:coarse)").matches ? 2 : 99;
const seen = new IntersectionObserver((entries) => {
  entries.forEach(({ target: v, isIntersecting, intersectionRatio }) => isIntersecting ? inView.set(v, intersectionRatio) : (inView.delete(v), v.pause()));
  if (calm) return;
  [...inView].sort((a, b) => b[1] - a[1]).forEach(([v], i) => { if (i >= few) return v.pause(); if (!v.src) v.src = v.dataset.src; if (v.paused) v.play().catch(() => {}); });
}, { threshold: few < 9 ? [0.15, 0.5, 0.85] : 0.15 });
document.querySelectorAll("video[data-src]").forEach((v) => seen.observe(v));

/* Hero wall cuts from one camera to the next when its bar fills up */
const wall = $("#wall");
const cams = [...wall.children];
const cutTo = (cam) => {
  if (cam.classList.contains("on")) return;
  cams.forEach((c) => c.classList.toggle("on", c === cam));
  roll(cam.querySelector(".count"));
};
wall.addEventListener("animationend", (e) => {
  const shown = cams.filter((c) => c.offsetWidth);
  cutTo(shown[(shown.indexOf(e.target.closest(".cam")) + 1) % shown.length]);
});
cams.forEach((c) => {
  c.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { cutTo(c); wall.classList.add("hold"); } });
  c.addEventListener("focus", () => cutTo(c));
});
wall.addEventListener("pointerleave", () => wall.classList.remove("hold"));

/* Full reel player with sound */
const ai = AI_REELS.concat(AI_TOP).filter((r) => r[3]).map(([id, title]) => ({ key: `${AI_SLUG}/${id}`, src: `assets/clients/${AI_SLUG}/reels/reel-${id}.mp4`, poster: `assets/loops/${AI_SLUG}-${id}.jpg`, title }));
const all = ai.concat(CLIENTS.flatMap((c) => c.reels.map(([no, title]) => ({ key: `${c.slug}/${no}`, src: `assets/clients/${c.slug}/reels/reel-${no}.mp4`, poster: `assets/loops/${c.slug}-${no}.jpg`, title: `${c.name}: ${title}` })))).filter((r, i, list) => list.findIndex((x) => x.key === r.key) === i);
const player = $("#player"), pv = $("#pvideo");
let at = 0;
const show = (i) => {
  at = (i + all.length) % all.length;
  pv.poster = all[at].poster; pv.src = all[at].src;
  $("#ptitle").textContent = all[at].title;
  pv.play().catch(() => {});
};
const ig = $("#pig");
const inFrame = window.self !== window.top; // previews block Instagram's player, so the link opens Instagram there
document.addEventListener("click", (e) => {
  const insta = e.target.closest("[data-ig]");
  if (insta && !inFrame && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    player.classList.add("insta");
    $("#ptitle").textContent = insta.querySelector("b")?.firstChild.textContent || insta.getAttribute("aria-label");
    ig.src = `https://www.instagram.com/reel/${insta.dataset.ig}/embed/`;
    player.showModal();
  }
  const reel = e.target.closest("[data-reel]");
  if (reel) { player.showModal(); show(all.findIndex((r) => r.key === reel.dataset.reel)); }
  const plan = e.target.closest("[data-plan]");
  if (plan) choosePlan(plan.dataset.plan);
});
$("#pprev").onclick = () => show(at - 1);
$("#pnext").onclick = () => show(at + 1);
$("#pclose").onclick = () => player.close();
player.addEventListener("click", (e) => { if (e.target === player) player.close(); });
player.addEventListener("close", () => { player.classList.remove("insta"); ig.removeAttribute("src"); pv.pause(); pv.removeAttribute("src"); pv.load(); });

/* YouTube screen */
const screen = $("#screen");
let film = FILMS[0];
const embed = (id) => { screen.innerHTML = `<iframe src="https://www.youtube.com/embed/${id}?autoplay=1&rel=0" title="YouTube player" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`; };
const pick = (i) => {
  film = FILMS[i];
  const [id, title, views] = film;
  screen.href = `https://www.youtube.com/watch?v=${id}`;
  screen.innerHTML = `<img src="assets/clients/talha-reviews/youtube/${id}.jpg" alt=""><b>Play video</b>`;
  screen.setAttribute("aria-label", `Play ${title}`);
  $(".films").style.setProperty("--pic", `url("assets/clients/talha-reviews/youtube/${id}.jpg")`);
  $("#ftitle").textContent = title; $("#fviews").textContent = `${views} views`;
  [...$("#list").children].forEach((b, n) => b.setAttribute("aria-pressed", n === i));
};
$("#list").innerHTML = FILMS.map(([, title, views], i) => `<button type="button" data-film="${i}">${esc(title)}<span>${views}</span></button>`).join("");
$("#list").addEventListener("click", (e) => { const b = e.target.closest("[data-film]"); if (b) pick(+b.dataset.film); });
// Plays in place on the real site. Inside a preview frame the link opens YouTube.
screen.addEventListener("click", (e) => { if (window.self === window.top) { e.preventDefault(); embed(film[0]); } });
pick(0);

$("#more").onclick = (e) => { $("#list").classList.add("all"); e.currentTarget.hidden = true; };

/* Phone menu */
const menu = $("#menu"), setMenu = (on) => { $("#bar").classList.toggle("open", on); menu.setAttribute("aria-expanded", on); };
menu.onclick = () => setMenu(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", (e) => { if (!e.target.closest("#menu")) setMenu(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

/* The header turns to dark glass while a dark section is under it */
const bar = $("#bar"), darks = [...document.querySelectorAll(".opening, .navy, .strip, .deep, footer")];
const under = () => { const y = bar.offsetTop + 32; bar.classList.toggle("over", darks.some((d) => { const r = d.getBoundingClientRect(); return r.top <= y && r.bottom > y; })); };
addEventListener("scroll", under, { passive: true });
addEventListener("resize", under);
under();

/* Timeline playhead follows the scroll */
const steps = $("#track"), head = $("#head");
const scrub = () => {
  const r = steps.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
  head.style.left = `calc(${(p * 100).toFixed(2)}% - 1px)`;
};
addEventListener("scroll", scrub, { passive: true });
addEventListener("resize", scrub);
scrub();

$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  const d = new FormData(e.target);
  const body = `Name: ${d.get("name")}\nEmail: ${d.get("email")}\nPackage: ${$("#f-plan").selectedOptions[0].textContent}\n\n${d.get("brief")}`;
  location.href = `mailto:kamrannouman6@gmail.com?subject=${encodeURIComponent(`Project enquiry from ${d.get("name")}`)}&body=${encodeURIComponent(body)}`;
});

/* The 3D studio. If it cannot run, the plain welcome stays and everything is still on the page. */
const studio = $("#studio");
const toForm = (name) => { choosePlan(name); $("#contact").scrollIntoView({ behavior: calm ? "auto" : "smooth" }); };
const clip = (slug, who, no, title) => ({ slug, who, title, cover: `assets/loops/${slug}-${no}.jpg`, loop: `assets/loops/${slug}-${no}.mp4`, full: `assets/clients/${slug}/reels/reel-${no}.mp4` });
const studioReels = [
  ...CLIENTS.flatMap((c) => c.reels.map(([no, title]) => clip(c.slug, c.name, no, title))),
  ...AI_REELS.filter((r) => !r[3]).map(([id, title]) => ({ slug: "ai-instagram", who: "Talha Reviews AI", title, cover: `assets/thumbnails/ai-${id}.jpg`, ig: id })),
];
const ready = import("./studio.js").then((m) => m.startStudio({
  plans: PLANS, films: FILMS, reels: studioReels, diaries: DIARIES, progress: PROGRESS, calm, inFrame, book: toForm,
  reviews: REVIEWS.some((r) => r.text) ? REVIEWS.filter((r) => r.text) : MY_NOTES, own: !REVIEWS.some((r) => r.text),
  playReel: (id, title) => {
    const a = Object.assign(document.createElement("a"), { href: `https://www.instagram.com/reel/${id}/`, target: "_blank", rel: "noopener", hidden: true });
    a.dataset.ig = id; a.setAttribute("aria-label", title); document.body.append(a); a.click(); a.remove();
  },
})).catch((err) => { console.warn("3D studio unavailable:", err); studio.classList.add("plain"); });
$("#todrawer").addEventListener("click", () => { studio.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); ready.then((x) => setTimeout(() => x?.go("plans"), calm ? 0 : 500)); });

/* Scrolling dissolves the studio and brings the reels up through it */
if (!calm) {
  const lead = $("#lead"), next = $("#ai .ai"), layers = [$("#stage"), $("#tube")], hud = $(".studio .hud"), intro = $(".intro");
  const curve = (x, a, b) => { const p = Math.min(1, Math.max(0, (x - a) / (b - a))); return p * p * (3 - 2 * p); };
  let queued = false;
  const dissolve = () => {
    queued = false;
    const p = -lead.getBoundingClientRect().top / studio.offsetHeight, out = 1 - curve(p, 0.12, 0.82);
    if (p > 2.6) return;
    const on = studio.classList.contains("ready");
    layers.forEach((el) => { el.style.opacity = p < 0.02 ? "" : out; if (p >= 0.02) el.style.transition = "none"; });
    if (!thumb) layers[0].style.transform = `scale(${1 + curve(p, 0, 1) * 0.05})`;
    hud.style.opacity = p < 0.02 ? "" : 1 - curve(p, 0.02, 0.3); hud.style.transition = p < 0.02 ? "" : "none";
    hud.style.visibility = p > 0.3 ? "hidden" : "";
    if (!on) intro.style.opacity = 1 - curve(p, 0.05, 0.5); else intro.style.opacity = "";
    next.style.opacity = curve(p, 0.28, 0.72);
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(dissolve); } }, { passive: true });
  addEventListener("resize", dissolve);
  dissolve();
}

/* A slow, small float for reels and cards. Phones skip it to save battery. */
if (!calm && !thumb) {
  const afloat = [...document.querySelectorAll(".hooks .fresh, .reel, .plan, .full, .picked")];
  const onScreen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("live", e.isIntersecting)));
  afloat.forEach((el, i) => {
    el.classList.add("fl");
    el.style.setProperty("--d", `${-(i * 0.73 % 6).toFixed(2)}s`);
    el.style.setProperty("--t", `${(4.4 + i * 1.37 % 2.8).toFixed(2)}s`);
    onScreen.observe(el);
  });
}
}
