// The laptop's screen: a small working dashboard drawn on a canvas.
// Every figure comes from work.js. Positions are in drawing units, pointer input arrives as 0 to 1.
const CREAM = "#FBF4E2", INK = "#24211d", AMBER = "#F3DCA4", soft = (a) => `rgba(251,244,226,${a})`;
const num = (v) => parseFloat(v) * (v.endsWith("M") ? 1e6 : v.endsWith("K") ? 1e3 : 1);
const short = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n));
const day = (d, o) => new Date(`${d}T12:00`).toLocaleDateString("en-GB", o);
const sum = (a) => a.reduce((x, y) => x + y, 0), ease = (p) => 1 - (1 - p) ** 3;

export function dashboard({ canvas, narrow, big, ai, top, films, onFilm, onReel, changed }) {
  const W = narrow ? 880 : 1600, H = W / 1.6, g = canvas.getContext("2d");
  const reels = ai.map(([id, d, v]) => ({ id, d, v: num(v), t: +new Date(`${d}T12:00`) }));
  const vids = films.map(([id, title, v], i) => ({ i, title, v: num(v) }));
  const months = [...new Set(reels.map((r) => r.d.slice(0, 7)))];
  let tab = "overview", month = "all", p = 1, over = "", mark = -1, hits = [], plot = null;

  /* ---------- drawing helpers ---------- */
  const font = (size, weight = 500, wide = false) => { g.font = `${weight} ${size}px Archivo, Arial, sans-serif`; if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal"; };
  const text = (s, x, y, size, { w = 500, c = CREAM, a = "left", max = 0, wide = false } = {}) => {
    font(size, w, wide); g.fillStyle = c; g.textAlign = a; s = String(s);
    if (max && g.measureText(s).width > max) { while (s.length > 2 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1); s = `${s.trimEnd()}…`; }
    g.fillText(s, x, y); const width = g.measureText(s).width; g.textAlign = "left"; return width;
  };
  const box = (x, y, w, h, r, fill, edge = 0.14) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (edge) { const e = g.createLinearGradient(x, y, x + w * 0.4, y + h); e.addColorStop(0, soft(edge * 2.4)); e.addColorStop(1, soft(edge * 0.5)); g.strokeStyle = e; g.lineWidth = 2; g.stroke(); } };
  const card = (x, y, w, h) => { const f = g.createLinearGradient(x, y, x + w, y + h); f.addColorStop(0, soft(0.11)); f.addColorStop(1, soft(0.045)); box(x, y, w, h, 28, f); };
  const hit = (id, x, y, w, h, run) => { hits.push({ id, x, y, w, h, run }); return over === id; };
  const bar = (x, y, w, h, k, on) => { box(x, y, w, h, h / 2, soft(0.1), 0); if (k > 0) box(x, y, Math.max(h, w * k), h, h / 2, on ? CREAM : AMBER, 0); };
  const tip = (x, y, a, b) => {
    const k = narrow ? 1.15 : 1; font(34 * k, 700); const w = Math.max(g.measureText(b).width, (font(26 * k), g.measureText(a).width)) + 48 * k, h = 104 * k, L = Math.min(W - w - 16, Math.max(16, x - w / 2)), Y = Math.max(8, y - h - 24);
    g.save(); g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 32; g.shadowOffsetY = 12; box(L, Y, w, h, 18, "#FFFAF0", 0); g.restore();
    text(a, L + 24 * k, Y + 40 * k, 26 * k, { c: "rgba(36,33,29,.7)" }); text(b, L + 24 * k, Y + 80 * k, 34 * k, { w: 700, c: INK });
  };
  const icon = (kind, x, y, c) => {
    g.fillStyle = g.strokeStyle = c; g.lineWidth = 5; g.lineJoin = g.lineCap = "round";
    if (kind === "overview") for (const [a, b] of [[-17, -17], [3, -17], [-17, 3], [3, 3]]) { g.beginPath(); g.roundRect(x + a, y + b, 14, 14, 4); g.fill(); }
    if (kind === "reels") [16, 32, 23].forEach((h, k) => { g.beginPath(); g.roundRect(x - 18 + k * 14, y + 16 - h, 9, h, 3); g.fill(); });
    if (kind === "youtube") { g.beginPath(); g.moveTo(x - 10, y - 16); g.lineTo(x + 17, y); g.lineTo(x - 10, y + 16); g.closePath(); g.fill(); }
  };

  /* ---------- charts ---------- */
  const scale = (max) => { const step = [1e5, 2.5e5, 5e5, 1e6, 2.5e6, 5e6, 1e7].find((s) => max / s <= 3.4) || 1e7; return { step, top: Math.ceil(max / step) * step }; };
  const grid = (x, y, w, h, max) => { const { step, top: hi } = scale(max), f = narrow ? 24 : 26; for (let v = 0; v <= hi; v += step) { const Y = y + h - v / hi * h; g.fillStyle = soft(v ? 0.09 : 0.25); g.fillRect(x, Y, w, 2); text(v ? short(v) : "0", x - 16, Y + 9, f, { c: soft(0.6), a: "right" }); } return hi; };
  const total = (x, y, w, h) => {
    let run = 0; const t0 = reels[0].t, t1 = reels.at(-1).t, all = reels.map((r) => ({ r, x: x + (r.t - t0) / (t1 - t0) * w, v: (run += r.v) })), hi = grid(x, y, w, h, run), k = ease(p);
    const pts = all.map((q) => ({ ...q, y: y + h - q.v / hi * h }));
    g.save(); g.beginPath(); g.rect(x - 8, y - 40, (w + 16) * k, h + 60); g.clip();
    const path = () => { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) { const m = (pts[i - 1].x + pts[i].x) / 2; g.bezierCurveTo(m, pts[i - 1].y, m, pts[i].y, pts[i].x, pts[i].y); } };
    const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, "rgba(243,220,164,.42)"); f.addColorStop(1, "rgba(243,220,164,0)");
    path(); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); g.fillStyle = f; g.fill(); path(); g.strokeStyle = AMBER; g.lineWidth = 6; g.lineJoin = g.lineCap = "round"; g.stroke(); g.restore();
    months.forEach((m) => { const q = pts.find((z) => z.r.d.startsWith(m)); if (m !== months[1]) text(day(q.r.d, { month: "short" }), q.x, y + h + 40, narrow ? 24 : 26, { c: soft(0.6), a: m === months.at(-1) ? "center" : "left" }); });
    plot = { x, w, y, h, xs: pts.map((q) => q.x) };
    const q = pts[mark] || (k > 0.98 ? pts.at(-1) : null);
    if (q) { if (mark >= 0) { g.fillStyle = soft(0.35); g.fillRect(q.x - 1, y, 2, h); } g.fillStyle = "rgba(243,220,164,.25)"; g.beginPath(); g.arc(q.x, q.y, 20, 0, 7); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.arc(q.x, q.y, 9, 0, 7); g.fill(); if (mark >= 0) tip(q.x, q.y, day(q.r.d, { day: "numeric", month: "short" }), `${short(q.v)} total`); }
  };
  const each = (x, y, w, h) => {
    const list = reels.filter((r) => month === "all" || r.d.startsWith(month)), hi = grid(x, y, w, h, Math.max(...list.map((r) => r.v))), slot = w / list.length, bw = Math.min(56, slot * 0.68);
    list.forEach((r, i) => { const k = ease(Math.min(1, Math.max(0, p * 1.7 - i / list.length * 0.7))), H2 = Math.max(4, r.v / hi * h * k); g.beginPath(); g.roundRect(x + slot * (i + 0.5) - bw / 2, y + h - H2, bw, H2, [Math.min(8, bw / 3), Math.min(8, bw / 3), 0, 0]); g.fillStyle = i === mark ? CREAM : r.v >= 5e5 ? AMBER : soft(0.3); g.fill(); });
    let seen = ""; list.forEach((r, i) => { const m = r.d.slice(0, 7); if (m !== seen && (month !== "all" || m !== months[1])) text(month === "all" ? day(r.d, { month: "short" }) : day(r.d, { day: "numeric", month: "short" }), x + slot * i, y + h + 40, narrow ? 24 : 26, { c: soft(0.6) }); seen = m; });
    plot = { x, w, y, h, xs: list.map((_, i) => x + slot * (i + 0.5)), list };
    const r = list[mark]; if (r) tip(plot.xs[mark], y + h - r.v / hi * h, day(r.d, { day: "numeric", month: "short" }), `${short(r.v)} views`);
  };

  /* ---------- pieces ---------- */
  const kpi = (i, label, value, spark) => {
    const w = 448, x = 160 + i * 472, y = 136; card(x, y, w, 168); text(label, x + 32, y + 52, 28, { c: soft(0.72) }); text(value, x + 30, y + 128, 64, { w: 700, wide: true });
    if (spark) { const m = Math.max(...spark), n = spark.length, sw = 96 / n; spark.forEach((v, k) => { const h = Math.max(4, v / m * 64 * ease(p)); g.fillStyle = v === m ? AMBER : soft(0.28); g.beginPath(); g.roundRect(x + w - 128 + k * sw, y + 128 - h, Math.max(2, sw - 4), h, 2); g.fill(); }); }
  };
  const count = (n) => p >= 1 ? short(n) : short(n * ease(p));
  const byMonth = months.map((m) => sum(reels.filter((r) => r.d.startsWith(m)).map((r) => r.v)));
  const rows = (title, list) => {
    const x = 1104, y = 328, w = 448; card(x, y, w, 632); text(title, x + 32, y + 56, 32, { w: 700 });
    list.forEach((r, i) => { const h = 536 / list.length, Y = y + 80 + i * h, on = hit(r.id, x + 12, Y, w - 24, h - 4, r.run); if (on) box(x + 12, Y, w - 24, h - 4, 18, soft(0.12), 0); text(r.name, x + 32, Y + h / 2 - 4, 28, { max: w - 64 }); text(short(r.v), x + w - 32, Y + h / 2 + 32, 28, { w: 700, a: "right" }); bar(x + 32, Y + h / 2 + 18, w - 168, 8, r.v / list[0].v * ease(p), on); });
  };
  const chips = (list, right, y) => { let x = right; [...list].reverse().forEach(([id, label]) => { font(28, 600); const w = g.measureText(label).width + 40; x -= w; const on = month === id, h = hit(`m:${id}`, x, y, w, 56, () => { month = id; mark = -1; api.play(); }); box(x, y, w, 56, 28, on ? CREAM : soft(h ? 0.2 : 0.09), on ? 0 : 0.1); text(label, x + 20, y + 38, 28, { w: 600, c: on ? INK : CREAM }); x -= 8; }); };
  const reelRows = () => top.map(([id, title, v, , why]) => ({ id: `r:${id}`, name: why, v: num(v), run: () => onReel(id, title) }));
  const filmRow = (v) => ({ id: `f:${v.i}`, name: v.title, v: v.v, run: () => onFilm(v.i) });

  function draw() {
    hits = []; plot = null; g.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
    g.fillStyle = "#1d1a17"; g.fillRect(0, 0, W, H);
    const halo = g.createRadialGradient(0, 0, 40, 0, 0, W); halo.addColorStop(0, "rgba(243,220,164,.17)"); halo.addColorStop(1, "rgba(243,220,164,0)"); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    if (narrow) drawNarrow(); else drawWide(); changed();
  }
  function drawWide() {
    // sidebar
    g.fillStyle = soft(0.05); g.fillRect(0, 0, 120, H); g.fillStyle = soft(0.1); g.fillRect(118, 0, 2, H);
    box(32, 40, 56, 56, 14, CREAM, 0); text("K", 60, 84, 42, { w: 800, c: INK, a: "center", wide: true });
    ["overview", "reels", "youtube"].forEach((t, i) => { const y = 152 + i * 96, on = tab === t, h = hit(`t:${t}`, 20, y, 80, 80, () => api.open(t)); if (on || h) box(20, y, 80, 80, 22, on ? CREAM : soft(0.14), 0); icon(t, 60, y + 40, on ? INK : soft(h ? 1 : 0.65)); });
    text({ overview: "Overview", reels: "Talha Reviews AI", youtube: "YouTube" }[tab], 160, 92, 48, { w: 700, wide: true });
    if (tab === "reels") chips([["all", "All"], ...months.map((m) => [m, day(`${m}-01`, { month: "short" })])], 1552, 48);
    else text("As of 26 Dec 2026", 1552, 90, 28, { c: soft(0.6), a: "right" });
    if (tab === "overview") {
      kpi(0, "Views on my edits", big); kpi(1, "AI reel views", count(sum(reels.map((r) => r.v))), byMonth); kpi(2, "YouTube views", count(sum(vids.map((v) => v.v))), vids.slice(0, 10).map((v) => v.v));
      card(160, 328, 920, 632); text("AI reel views, running total", 192, 384, 32, { w: 700 }); total(272, 440, 768, 440); rows("Top videos", vids.slice(0, 5).map(filmRow));
    } else if (tab === "reels") {
      const list = reels.filter((r) => month === "all" || r.d.startsWith(month)).map((r) => r.v);
      kpi(0, "Views", count(sum(list))); kpi(1, "Best reel", count(Math.max(...list))); kpi(2, "Average per reel", count(sum(list) / list.length));
      card(160, 328, 920, 632); text("Views per reel", 192, 384, 32, { w: 700 }); each(272, 440, 768, 440); rows("Best hooks", reelRows());
    } else {
      kpi(0, "Views", count(sum(vids.map((v) => v.v)))); kpi(1, "Top video", count(vids[0].v)); kpi(2, "Average per video", count(sum(vids.map((v) => v.v)) / vids.length));
      card(160, 328, 1392, 632); text("Most watched", 192, 384, 32, { w: 700 }); text("Click a video to play it", 1520, 384, 28, { c: soft(0.6), a: "right" });
      vids.slice(0, 7).forEach((v, i) => { const y = 416 + i * 74, r = filmRow(v), on = hit(r.id, 176, y, 1360, 70, r.run); if (on) { box(176, y, 1360, 70, 18, soft(0.12), 0); g.save(); g.translate(212, y + 35); g.scale(0.7, 0.7); icon("youtube", 0, 0, CREAM); g.restore(); } else text(i + 1, 212, y + 45, 28, { c: soft(0.6), a: "center" }); text(v.title, 252, y + 45, 28, { max: 660 }); bar(948, y + 30, 440, 12, v.v / vids[0].v * ease(p), on); text(short(v.v), 1520, y + 45, 28, { w: 700, a: "right" }); });
    }
  }
  // On a phone the same data, one idea at a time and large enough to read
  function drawNarrow() {
    const lead = (n, l, r) => { text(n, 36, 116, 92, { w: 700, wide: true }); text(l, 844, 72, 30, { a: "right", c: soft(0.75) }); text(r, 844, 112, 30, { a: "right", w: 700 }); };
    if (tab === "overview") { lead(big, "AI reels", `${count(sum(reels.map((r) => r.v)))} views`); text("views on my edits", 40, 160, 28, { c: soft(0.75) }); total(104, 208, 736, 270); }
    else if (tab === "reels") { lead(count(Math.max(...reels.map((r) => r.v))), "Average reel", `${count(sum(reels.map((r) => r.v)) / reels.length)} views`); text("views on the best reel", 40, 160, 28, { c: soft(0.75) }); each(104, 208, 736, 270); }
    else { text("Most watched", 36, 68, 40, { w: 700, wide: true }); text(`${count(sum(vids.map((v) => v.v)))} views`, 844, 68, 32, { w: 700, a: "right" }); vids.slice(0, 5).forEach((v, i) => { const y = 96 + i * 88, r = filmRow(v), on = hit(r.id, 16, y, 848, 84, r.run); if (on) box(16, y, 848, 84, 18, soft(0.12), 0); text(v.title, 40, y + 40, 30, { max: 660 }); text(short(v.v), 840, y + 40, 30, { w: 700, a: "right" }); bar(40, y + 60, 800, 8, v.v / vids[0].v * ease(p), on); }); }
  }

  const find = (x, y) => hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  const api = {
    get tab() { return tab; },
    get busy() { return p < 1; },
    open(t) { tab = t; month = "all"; mark = -1; over = ""; api.play(); api.onTab?.(); },
    play() { p = api.still ? 1 : 0; draw(); },
    step(dt) { if (p < 1) { p = Math.min(1, p + dt / 1.3); draw(); } },
    // returns true when there is something to click under the pointer
    move(u, v) {
      const x = u * W, y = v * H, h = find(x, y), was = over + mark; over = h?.id || "";
      mark = -1; if (plot && x > plot.x - 12 && x < plot.x + plot.w + 12 && y > plot.y - 40 && y < plot.y + plot.h + 48) { let best = 1e9; plot.xs.forEach((q, i) => { if (Math.abs(q - x) < best) { best = Math.abs(q - x); mark = i; } }); }
      if (was !== over + mark && p >= 1) draw(); return !!h;
    },
    leave() { if (over || mark >= 0) { over = ""; mark = -1; draw(); } },
    click(u, v) { const h = find(u * W, v * H); h?.run(); return !!h; },
    draw,
  };
  return api;
}
