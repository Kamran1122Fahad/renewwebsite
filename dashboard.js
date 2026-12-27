// The laptop's screen: a small working dashboard drawn on a canvas. Every figure comes from work.js.
// Drawing units are twice the site's: an 8-point step is 16 here. Type: 28 label, 32 text, 40 title, 48 page, 80 figure, 144 headline.
// Glass has three layers: cards on the lit background, controls on the cards, the tooltip above everything.
const CREAM = "#FBF4E2", INK = "#24211D", soft = (a) => `rgba(251,244,226,${a})`, dim = soft(0.66);
const TONE = ["#F5DFAA", "#A9966C", "#FBF4E2"], NAMES = ["TikTok", "Instagram", "YouTube"];
const num = (v) => parseFloat(v) * (v.endsWith("M") ? 1e6 : v.endsWith("K") ? 1e3 : 1);
const short = (n, d = 1) => n >= 1e6 ? `${(n / 1e6).toFixed(d).replace(/\.0$/, "")}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n));
const day = (d, o) => new Date(`${d}T12:00`).toLocaleDateString("en-GB", o);
const sum = (a) => a.reduce((x, y) => x + y, 0), ease = (p) => 1 - (1 - p) ** 3;

export function dashboard({ canvas, narrow, talha, ai, top, films, onFilm, onReel, changed }) {
  const W = narrow ? 896 : 1600, H = Math.round(W / 1.545), g = canvas.getContext("2d");
  const reels = ai.map(([id, d, v]) => ({ id, d, v: num(v) })), aiMonths = [...new Set(reels.map((r) => r.d.slice(0, 7)))];
  const vids = films.map(([id, title, v], i) => ({ i, title, v: num(v) }));
  const months = talha.months.map((m, i) => { const [y, mo] = talha.from.split("-").map(Number), t = new Date(y, mo - 1 + i, 1, 12); return { t, v: m.map((x) => x * 1e3) }; });
  const totals = [0, 1, 2].map((k) => sum(months.map((m) => m.v[k]))), all = sum(totals);
  let tab = "overview", only = -1, month = "all", p = 1, over = "", mark = -1, hits = [], plot = null, tipAt = null;

  /* ---------- drawing ---------- */
  const font = (size, w = 500, wide = false) => { g.font = `${w} ${size}px Archivo, Arial, sans-serif`; if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal"; };
  const text = (s, x, y, size, { w = 500, c = CREAM, a = "left", max = 0, wide = false } = {}) => {
    font(size, w, wide); g.fillStyle = c; g.textAlign = a; s = String(s);
    if (max && g.measureText(s).width > max) { while (s.length > 2 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1); s = `${s.trimEnd()}…`; }
    g.fillText(s, x, y); const width = g.measureText(s).width; g.textAlign = "left"; return width;
  };
  const shape = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const fill = (x, y, w, h, r, c) => { shape(x, y, w, h, r); g.fillStyle = c; g.fill(); };
  const edge = (x, y, w, h, r, a) => { shape(x + 1, y + 1, w - 2, h - 2, r); const e = g.createLinearGradient(x, y, x + w * 0.5, y + h); e.addColorStop(0, soft(a)); e.addColorStop(0.5, soft(a * 0.22)); e.addColorStop(1, soft(a * 0.4)); g.strokeStyle = e; g.lineWidth = 2; g.stroke(); };
  const card = (x, y, w, h, r = 32) => {
    g.save(); g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 48; g.shadowOffsetY = 16; fill(x, y, w, h, r, "#2a2621"); g.restore();
    const f = g.createLinearGradient(x, y, x + w * 0.6, y + h); f.addColorStop(0, "rgba(120,106,82,.62)"); f.addColorStop(0.55, "rgba(74,66,54,.6)"); f.addColorStop(1, "rgba(58,52,44,.66)"); fill(x, y, w, h, r, f); edge(x, y, w, h, r, 0.5);
  };
  const hit = (id, x, y, w, h, run) => { hits.push({ id, x, y, w, h, run }); return over === id; };
  const chip = (id, label, x, y, on, run, size = 28) => { font(size, 600); const w = Math.ceil(g.measureText(label).width) + 48, h = hit(id, x, y, w, 56, run); fill(x, y, w, 56, 28, on ? CREAM : soft(h ? 0.24 : 0.1)); if (!on) edge(x, y, w, 56, 28, 0.3); text(label, x + 24, y + 38, size, { w: 600, c: on ? INK : CREAM }); return w; };
  const chipsRight = (list, right, y) => { font(28, 600); let x = right - sum(list.map(([, l]) => Math.ceil(g.measureText(l).width) + 48)) - (list.length - 1) * 8; list.forEach(([id, l, on, run]) => { x += chip(id, l, x, y, on, run) + 8; }); };
  const bar = (x, y, w, h, k, c) => { fill(x, y, w, h, h / 2, soft(0.12)); if (k > 0) fill(x, y, Math.max(h, w * k), h, h / 2, c); };
  const icon = (kind, x, y, c) => {
    if (kind === "overview") for (const [a, b] of [[-18, -18], [2, -18], [-18, 2], [2, 2]]) fill(x + a, y + b, 16, 16, 5, c);
    if (kind === "reels") [16, 34, 24].forEach((h, k) => fill(x - 18 + k * 14, y + 17 - h, 9, h, 3, c));
    if (kind === "youtube") { g.beginPath(); g.moveTo(x - 10, y - 17); g.lineTo(x + 18, y); g.lineTo(x - 10, y + 17); g.closePath(); g.fillStyle = c; g.fill(); }
  };
  const tip = () => {
    if (!tipAt) return; const { x, y, a, b, rows = [] } = tipAt; font(40, 700); const w = Math.max(g.measureText(b).width, rows.length ? 272 : 0, (font(28), g.measureText(a).width)) + 64, h = 120 + (rows.length ? rows.length * 40 + 16 : 0), L = Math.min(W - w - 16, Math.max(16, x - w / 2)), Y = Math.max(16, y - h - 24);
    g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 48; g.shadowOffsetY = 16; fill(L, Y, w, h, 24, "#FFFAF0"); g.restore();
    text(a, L + 32, Y + 48, 28, { c: "rgba(36,33,29,.66)" }); text(b, L + 32, Y + 94, 40, { w: 700, c: INK });
    rows.forEach(([n, v, c], i) => { const Q = Y + 148 + i * 40; fill(L + 32, Q - 18, 16, 16, 5, c === CREAM ? "#CFC6B0" : c === TONE[0] ? "#E2BF6C" : c); text(n, L + 60, Q - 2, 28, { c: "rgba(36,33,29,.8)" }); text(v, L + w - 32, Q - 2, 28, { w: 700, c: INK, a: "right" }); });
  };

  /* ---------- charts ---------- */
  const grid = (x, y, w, h, max) => { const step = [1e5, 2.5e5, 5e5, 1e6, 2.5e6, 5e6, 1e7].find((s) => max / s <= 3.2) || 1e7, hi = Math.ceil(max / step) * step; for (let v = 0; v <= hi; v += step) { const Y = y + h - v / hi * h; g.fillStyle = soft(v ? 0.1 : 0.3); g.fillRect(x, Y, w, 2); text(v ? short(v) : "0", x - 16, Y + 10, 28, { c: dim, a: "right" }); } return hi; };
  const byMonth = (x, y, w, h) => {
    const list = months.map((m) => ({ ...m, s: only < 0 ? sum(m.v) : m.v[only] })), hi = grid(x, y, w, h, Math.max(...list.map((m) => m.s))), slot = w / list.length, bw = Math.floor(slot * 0.62);
    list.forEach((m, i) => {
      const k = ease(Math.min(1, Math.max(0, p * 1.6 - i / list.length * 0.6))), X = x + slot * i + (slot - bw) / 2, H2 = m.s / hi * h * k; if (H2 < 1) return;
      g.save(); shape(X, y + h - H2, bw, H2, [Math.min(10, H2), Math.min(10, H2), 0, 0]); g.clip(); let Y = y + h; g.globalAlpha = mark < 0 || mark === i ? 1 : 0.4;
      (only < 0 ? [0, 1, 2] : [only]).forEach((q) => { const part = m.v[q] / hi * h * k; g.fillStyle = TONE[q]; g.fillRect(X, Y - part, bw, part + 0.5); Y -= part; }); g.restore();
      if (i % (narrow ? 6 : 3) === 1) text(m.t.toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), x + slot * (i + 0.5), y + h + 44, 28, { c: dim, a: "center" });
    });
    plot = { x, w, y, h, xs: list.map((_, i) => x + slot * (i + 0.5)) };
    const m = list[mark]; if (m) tipAt = { x: plot.xs[mark], y: y + h - m.s / hi * h, a: m.t.toLocaleDateString("en-GB", { month: "long", year: "numeric" }), b: `${short(m.s)} views`, rows: only < 0 && !narrow ? m.v.map((v, q) => [NAMES[q], short(v), TONE[q]]).filter((r) => r[1] !== "0") : [] };
  };
  const byReel = (x, y, w, h) => {
    const list = reels.filter((r) => month === "all" || r.d.startsWith(month)), hi = grid(x, y, w, h, Math.max(...list.map((r) => r.v))), slot = w / list.length, bw = Math.min(56, slot * 0.68); let seen = "";
    list.forEach((r, i) => {
      const k = ease(Math.min(1, Math.max(0, p * 1.7 - i / list.length * 0.7))), H2 = Math.max(4, r.v / hi * h * k), m = r.d.slice(0, 7); g.globalAlpha = mark < 0 || mark === i ? 1 : 0.4; shape(x + slot * (i + 0.5) - bw / 2, y + h - H2, bw, H2, [Math.min(8, bw / 3), Math.min(8, bw / 3), 0, 0]); g.fillStyle = r.v >= 5e5 ? TONE[0] : soft(0.36); g.fill(); g.globalAlpha = 1;
      if (month === "all" ? m !== seen && m !== aiMonths[1] : i % Math.ceil(list.length / 5) === 0) text(day(r.d, month === "all" ? { month: "short" } : { day: "numeric", month: "short" }), x + slot * i, y + h + 44, 28, { c: dim }); seen = m;
    });
    plot = { x, w, y, h, xs: list.map((_, i) => x + slot * (i + 0.5)) };
    const r = list[mark]; if (r) tipAt = { x: plot.xs[mark], y: y + h - r.v / hi * h, a: day(r.d, { day: "numeric", month: "long" }), b: `${short(r.v)} views` };
  };
  const count = (n, d) => short(p >= 1 ? n : n * ease(p), d);
  const share = (x, y, w, h) => { g.save(); shape(x, y, w, h, h / 2); g.clip(); g.fillStyle = soft(0.12); g.fillRect(x, y, w, h); let X = x; totals.forEach((v, q) => { const s = v / all * w * ease(p); g.globalAlpha = only < 0 || only === q ? 1 : 0.28; g.fillStyle = TONE[q]; g.fillRect(X, y, Math.max(0, s - 4), h); X += s; }); g.restore(); };

  function draw() {
    hits = []; plot = tipAt = null; g.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
    g.fillStyle = "#1b1815"; g.fillRect(0, 0, W, H);
    for (const [x, y, r, c] of [[W * 0.12, 0, W * 0.62, "243,214,152,.34"], [W * 0.95, H * 0.5, W * 0.5, "148,122,82,.34"], [W * 0.4, H * 1.1, W * 0.5, "110,98,78,.4"]]) { const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, `rgba(${c})`); b.addColorStop(1, `rgba(${c.replace(/[^,]+$/, "0")})`); g.fillStyle = b; g.fillRect(0, 0, W, H); }
    (narrow ? small : wide)(); tip(); changed();
  }

  /* ---------- full size ---------- */
  const platformRow = (q, x, y, w, h) => {
    const on = only === q, o = hit(`p:${q}`, x, y, w, h, () => { only = on ? -1 : q; mark = -1; api.play(); });
    if (on || o) { fill(x, y, w, h, 24, soft(on ? 0.2 : 0.1)); edge(x, y, w, h, 24, on ? 0.45 : 0.2); }
    fill(x + 24, y + h / 2 - 12, 24, 24, 8, TONE[q]); text(NAMES[q], x + 64, y + h / 2 + 12, 32); text(count(totals[q]), x + w - 24, y + h / 2 + 14, 40, { w: 700, a: "right" });
  };
  function wide() {
    card(32, 32, 96, H - 64); fill(52, 56, 56, 56, 16, CREAM); text("K", 80, 100, 40, { w: 800, c: INK, a: "center", wide: true });
    ["overview", "reels", "youtube"].forEach((t, i) => { const y = 160 + i * 88, on = tab === t, h = hit(`t:${t}`, 44, y, 72, 72, () => api.open(t)); if (on || h) { fill(44, y, 72, 72, 24, on ? CREAM : soft(0.16)); } icon(t, 80, y + 36, on ? INK : soft(h ? 1 : 0.7)); });
    const x = 160, r = 1568, w = r - x, bottom = H - 32;
    text({ overview: "Talha Reviews", reels: "Talha Reviews AI", youtube: "YouTube" }[tab], x, 80, 48, { w: 700, wide: true });
    if (tab === "overview") {
      chipsRight([["o:-1", "All", only < 0, () => { only = -1; mark = -1; api.play(); }], ...NAMES.map((n, q) => [`o:${q}`, n, only === q, () => { only = q; mark = -1; api.play(); }])], r, 40);
      card(x, 128, 848, 304); text(`${only < 0 ? "Views" : `${NAMES[only]} views`} since March 2025`, x + 40, 184, 32, { c: dim }); text(count(only < 0 ? all : totals[only]), x + 34, 324, 144, { w: 700, wide: true }); share(x + 40, 368, 768, 24);
      card(1040, 128, 528, 304); [0, 1, 2].forEach((q) => platformRow(q, 1056, 144 + q * 91, 496, 88));
      card(x, 464, w, bottom - 464); text("Views by month posted", x + 40, 520, 32, { w: 700 }); text(`Public counts, ${talha.checked}`, r - 40, 520, 28, { c: dim, a: "right" }); byMonth(x + 128, 568, w - 168, bottom - 568 - 72);
    } else if (tab === "reels") {
      chipsRight([["m:all", "All", month === "all", () => { month = "all"; mark = -1; api.play(); }], ...aiMonths.map((m) => [`m:${m}`, day(`${m}-01`, { month: "short" }), month === m, () => { month = m; mark = -1; api.play(); }])], r, 40);
      const list = reels.filter((q) => month === "all" || q.d.startsWith(month)).map((q) => q.v);
      card(x, 128, 848, 304); text("Reel views", x + 40, 184, 32, { c: dim }); text(count(sum(list)), x + 34, 324, 144, { w: 700, wide: true });
      [["Best reel", Math.max(...list)], ["Average reel", sum(list) / list.length]].forEach(([l, v], i) => { const y = 160 + i * 128; text(l, x + 808, y + 24, 28, { c: dim, a: "right" }); text(count(v), x + 808, y + 88, 64, { w: 700, a: "right", wide: true }); });
      card(x, 464, 848, bottom - 464); text("Views per reel", x + 40, 520, 32, { w: 700 }); byReel(x + 128, 568, 680, bottom - 568 - 72);
      card(1040, 128, 528, bottom - 128); text("Hooks that worked", 1080, 184, 32, { w: 700 });
      const h = (bottom - 216 - 16) / top.length; top.forEach(([id, title, v, , why], i) => { const y = 216 + i * h, on = hit(`r:${id}`, 1056, y, 496, h - 8, () => onReel(id, title)); if (on) { fill(1056, y, 496, h - 8, 24, soft(0.14)); edge(1056, y, 496, h - 8, 24, 0.3); } text(why, 1080, y + 48, 32, { w: 600, max: 336 }); text(title, 1080, y + 88, 28, { c: dim, max: 448 }); text(count(num(v)), 1528, y + 48, 32, { w: 700, a: "right" }); bar(1080, y + 116, 448, 8, num(v) / num(top[0][2]) * ease(p), TONE[0]); });
    } else {
      card(x, 128, w, 208); text("Views since March 2025", x + 40, 184, 32, { c: dim }); text(count(totals[2]), x + 34, 300, 112, { w: 700, wide: true });
      text("Top video", r - 40, 184, 28, { c: dim, a: "right" }); text(count(vids[0].v), r - 40, 256, 64, { w: 700, a: "right", wide: true }); text("Pick a video to play it", r - 40, 300, 28, { c: dim, a: "right" });
      card(x, 368, w, bottom - 368); const n = 7, h = (bottom - 368 - 32) / n;
      vids.slice(0, n).forEach((v, i) => { const y = 384 + i * h, m = y + h / 2 + 11, on = hit(`f:${v.i}`, x + 16, y, w - 32, h - 4, () => onFilm(v.i)); if (on) { fill(x + 16, y, w - 32, h - 4, 24, soft(0.14)); edge(x + 16, y, w - 32, h - 4, 24, 0.3); g.save(); g.translate(x + 60, y + h / 2 - 2); g.scale(0.72, 0.72); icon("youtube", 0, 0, CREAM); g.restore(); } else text(i + 1, x + 60, m, 28, { c: dim, a: "center" }); text(v.title, x + 104, m, 32, { max: 760 }); bar(x + 904, y + h / 2 - 6, 320, 12, v.v / vids[0].v * ease(p), on ? CREAM : TONE[0]); text(short(v.v), r - 40, m, 32, { w: 700, a: "right" }); });
    }
  }

  /* ---------- phone: one idea at a time, large enough to read ---------- */
  function small() {
    if (tab === "overview") {
      text(count(all), 32, 112, 96, { w: 700, wide: true }); text("views since March 2025", 36, 160, 30, { c: dim });
      NAMES.forEach((n, q) => { const y = 48 + q * 44; fill(600, y - 18, 20, 20, 6, TONE[q]); text(n, 632, y, 30, { c: dim }); text(count(totals[q], 0), 864, y, 30, { w: 700, a: "right" }); });
      byMonth(112, 208, 752, H - 208 - 72);
    } else if (tab === "reels") {
      text(count(sum(reels.map((r) => r.v))), 32, 112, 96, { w: 700, wide: true }); text("views on Talha Reviews AI", 36, 160, 30, { c: dim }); text("Best reel", 864, 64, 30, { c: dim, a: "right" }); text(count(Math.max(...reels.map((r) => r.v))), 864, 120, 48, { w: 700, a: "right" });
      byReel(112, 208, 752, H - 208 - 72);
    } else {
      text(`${count(totals[2])} views`, 32, 72, 48, { w: 700, wide: true }); text("Tap to play", 864, 70, 30, { c: dim, a: "right" });
      vids.slice(0, 5).forEach((v, i) => { const y = 104 + i * 92, on = hit(`f:${v.i}`, 16, y, 864, 88, () => onFilm(v.i)); if (on) fill(16, y, 864, 88, 24, soft(0.14)); text(v.title, 40, y + 42, 32, { max: 672 }); text(short(v.v), 856, y + 42, 32, { w: 700, a: "right" }); bar(40, y + 62, 816, 8, v.v / vids[0].v * ease(p), TONE[0]); });
    }
  }

  const find = (x, y) => hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  const api = {
    get tab() { return tab; },
    get busy() { return p < 1; },
    open(t) { tab = t; month = "all"; only = mark = -1; over = ""; api.play(); api.onTab?.(); },
    play() { p = api.still ? 1 : 0; draw(); },
    step(dt) { if (p < 1) { p = Math.min(1, p + dt / 1.2); draw(); } },
    // true when there is something to click under the pointer
    move(u, v) {
      const x = u * W, y = v * H, h = find(x, y), was = over + mark; over = h?.id || ""; mark = -1;
      if (plot && x > plot.x - 12 && x < plot.x + plot.w + 12 && y > plot.y - 24 && y < plot.y + plot.h + 56) { let best = 1e9; plot.xs.forEach((q, i) => { if (Math.abs(q - x) < best) { best = Math.abs(q - x); mark = i; } }); }
      if (was !== over + mark && p >= 1) draw(); return !!h;
    },
    leave() { if (over || mark >= 0) { over = ""; mark = -1; draw(); } },
    click(u, v) { const h = find(u * W, v * H); h?.run(); return !!h; },
    draw,
  };
  return api;
}
