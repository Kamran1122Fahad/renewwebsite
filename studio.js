// The studio that opens the site: two screens, client diaries, plan packs and a wall of reviews.
import * as T from "three";
import { RoundedBoxGeometry } from "./assets/vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";
import { Reflector } from "./assets/vendor/Reflector.js";
import { looks, noise, rim, through, flame, caustic, fog, dust, varnish } from "./surfaces.js";

const INK = "#2B2A28", CREAM = "#EFE7D3", MID = "#8b8475", GLOW = ["#ffe2ae", "#4aa8ff"];
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new T.Vector3(x, y, z);

export async function startStudio({ plans, films, reels, diaries, reviews, facts, calm, inFrame, book, playReel }) {
  await Promise.all(["700 60px Archivo", "500 30px Archivo", "700 40px Caveat"].map((f) => document.fonts.load(f)));
  const canvas = $("#stage"), box = $("#studio"), lite = innerWidth < 760 || navigator.hardwareConcurrency < 4;
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 1.8));
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25;
  const scene = new T.Scene();
  scene.background = new T.Color("#1a1815");
  scene.fog = new T.Fog("#1a1815", 16, 34);
  scene.environment = new T.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.2;
  const cam = new T.PerspectiveCamera(34, 1, 0.1, 60), moving = [];

  /* ---------- helpers ---------- */
  const mat = (color, roughness = 0.7, metalness = 0, extra = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const add = (parent, geo, m, x = 0, y = 0, z = 0, cast = true) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };
  const block = (parent, w, h, d, m, x = 0, y = 0, z = 0, r = 0.03) => add(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
  const rod = (parent, r1, r2, h, m, x = 0, y = 0, z = 0, seg = 36) => add(parent, new T.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
  const group = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };
  const mark = (o, act) => { o.traverse((c) => { c.userData.act = act; }); return o; };
  const paint = (w, h, draw) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.type = (size, weight = 700, wide = true) => { g.font = `${weight} ${size}px Archivo, Arial, sans-serif`; if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal"; };
    g.hand = (size) => { g.font = `700 ${size}px Caveat, cursive`; if ("fontStretch" in g) g.fontStretch = "normal"; };
    g.lines = (text, x, y, max, step, limit = 9) => {
      let line = "", n = 0;
      for (const w of String(text).split(" ")) { if (line && g.measureText(line + " " + w).width > max) { g.fillText(line, x, y + n++ * step); line = w; if (n >= limit) return y + n * step; } else line = line ? line + " " + w : w; }
      g.fillText(line, x, y + n * step);
      return y + (n + 1) * step;
    };
    draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };
  const logo = (g, x, y, s, fg, bg) => {
    g.save(); g.translate(x, y); g.scale(s / 128, s / 128); g.fillStyle = bg; g.strokeStyle = fg; g.lineWidth = 8;
    g.beginPath(); g.roundRect(10, 10, 102, 102, 8); g.fill(); g.stroke(); g.fillStyle = fg;
    g.fill(new Path2D("M37 29h18v27l24-27h24L72 62l34 38H81L55 69v31H37z")); g.fill(new Path2D("M19 94h18v18H19zM92 16h20v20H92z")); g.restore();
  };
  const pics = new Map();
  const picture = (url) => { if (!pics.has(url)) pics.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).then((b) => createImageBitmap(b)).catch(() => null)); return pics.get(url); };
  const cover = (g, im, x, y, w, h) => { if (!im) return; const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); };
  // Ambient occlusion: a soft dark patch where things meet
  const soft = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, "rgba(8,6,4,.85)"); r.addColorStop(0.55, "rgba(8,6,4,.38)"); r.addColorStop(1, "rgba(8,6,4,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const aoM = new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, toneMapped: false });
  const ao = (x, z, w, d, y = 0.004, parent = scene) => { const o = new T.Mesh(new T.PlaneGeometry(w, d), aoM); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.renderOrder = 1; parent.add(o); return o; };

  /* ---------- surfaces ---------- */
  const res = lite ? 256 : 384;
  const wood = looks.wood(res), plaster = looks.plaster(res), hide = looks.leather(res), cloth = looks.cloth(256);
  const topM = new T.MeshStandardMaterial({ ...wood }), dark = rim(mat("#191816", 0.42, 0.25), "#ffe2b0", 0.12), metal = mat("#a9a69d", 0.32, 0.85), frontM = mat("#3b3833", 0.55), knob = mat("#c9b78e", 0.3, 0.8), ivory = mat("#e9e1cd", 0.55), inside = mat("#2a2723", 0.95);

  /* ---------- room ---------- */
  add(scene, new T.PlaneGeometry(34, 15), new T.MeshStandardMaterial({ ...plaster }), 0, 3.4, -2.3, false);
  const floor = add(scene, new T.PlaneGeometry(34, 18), mat("#23201c", 0.85), 0, -3.2, 5, false); floor.rotation.x = -Math.PI / 2;
  const deskTop = block(scene, 11, 0.18, 3.5, topM, 0, -0.09, 0, 0.05);
  const wallShade = new T.Mesh(new T.PlaneGeometry(34, 1.3), new T.MeshBasicMaterial({ map: paint(8, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "rgba(8,6,4,0)"); r.addColorStop(1, "rgba(8,6,4,.72)"); g.fillStyle = r; g.fillRect(0, 0, 8, 128); }), transparent: true, depthWrite: false }));
  wallShade.position.set(0, 0.62, -2.285); scene.add(wallShade);
  // cabinets, with a gap where the diary drawer slides
  for (const s of [-1, 1]) {
    block(scene, 3, 3, 0.1, frontM, s * 3.55, -1.68, -1.5); block(scene, 0.1, 3, 3.2, frontM, s * 5.02, -1.68, 0); block(scene, 0.1, 3, 3.2, frontM, s * 2.08, -1.68, 0);
    for (let k = s < 0 ? 1 : 0; k < 3; k++) { block(scene, 2.84, 0.88, 0.1, frontM, s * 3.55, -0.66 - k * 0.95, 1.62, 0.03); block(scene, 0.9, 0.06, 0.08, knob, s * 3.55, -0.45 - k * 0.95, 1.7, 0.03); }
  }
  const tray = (x, w, act) => {
    const g = group(scene, x, 0, 0);
    block(g, w, 0.88, 0.1, frontM, 0, -0.66, 1.62, 0.035); block(g, 0.95, 0.07, 0.1, knob, 0, -0.45, 1.7, 0.03);
    block(g, w - 0.16, 0.05, 2.5, inside, 0, -1, 0.35, 0.01); block(g, w - 0.16, 0.62, 0.06, ivory, 0, -0.72, -0.88, 0.01);
    for (const s of [-1, 1]) block(g, 0.06, 0.62, 2.5, ivory, s * (w / 2 - 0.1), -0.72, 0.35, 0.01);
    ao(0, 0.4, w * 1.05, 2.9, -0.968, g);
    return mark(g, act);
  };
  const planTray = tray(0, 3.9, "plans"), diaryTray = tray(-3.55, 2.84, "diaries");

  /* ---------- posters ---------- */
  const poster = (x, y, w, h, draw, rz = 0) => {
    const g = group(scene, x, y, -2.2); g.rotation.z = rz;
    block(g, w + 0.14, h + 0.14, 0.09, dark, 0, 0, 0, 0.02);
    add(g, new T.PlaneGeometry(w, h), mat("#fff", 0.35, 0, { map: paint(600, Math.round(600 * h / w), draw) }), 0, 0, 0.05, false);
  };
  poster(3.0, 3.6, 1.15, 1.55, (g, w, h) => { g.fillStyle = "#171614"; g.fillRect(0, 0, w, h); g.fillStyle = CREAM; g.type(104); g.lines("Create more. Click less.", 46, 170, w - 80, 108); g.fillStyle = MID; for (let i = 0; i < 9; i++) g.fillRect(46 + i * 57, h - 190 + Math.abs(i - 4) * 16, 34, 120 - Math.abs(i - 4) * 16); });
  poster(4.5, 3.5, 1.15, 1.55, (g, w, h) => {
    g.fillStyle = "#d9cfb9"; g.fillRect(0, 0, w, h); g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(70, h - 130); g.bezierCurveTo(330, h - 130, 210, 210, w - 70, 210); g.stroke();
    g.fillStyle = INK; for (const [x, y] of [[70, h - 130], [w - 70, 210]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-19, -19, 38, 38); g.restore(); }
    g.type(56); g.fillText("Ease in.", 60, 110); g.fillText("Stand out.", 250, h - 50);
  }, 0.015);

  /* ---------- main screen ---------- */
  const MS = V(-0.25, 1.78, -0.95), MW = 4.3, MH = MW * 9 / 16;
  const main = group(scene, MS.x, MS.y, MS.z);
  block(main, MW + 0.1, MH + 0.1, 0.1, dark, 0, 0, 0, 0.04);
  const mainM = new T.MeshBasicMaterial({ toneMapped: false, color: "#fff" }), mainFace = add(main, new T.PlaneGeometry(MW, MH), mainM, 0, 0, 0.055, false);
  block(main, 0.2, 0.8, 0.1, metal, 0, -MH / 2 - 0.18, -0.12); block(main, 1.25, 0.05, 0.75, metal, 0, -MS.y + 0.03, -0.05, 0.02);
  const bar = block(main, 2.3, 0.1, 0.14, dark, 0, MH / 2 + 0.13, 0.03, 0.05);
  const barM = new T.MeshBasicMaterial({ color: GLOW[0], toneMapped: false }), barLight = add(main, new T.BoxGeometry(2.1, 0.03, 0.02), barM, 0, MH / 2 + 0.15, -0.06, false);
  mark(main, "screen"); bar.userData.act = barLight.userData.act = "light";
  ao(MS.x, -0.98, 1.9, 1.3);

  /* ---------- second screen, upright ---------- */
  const TS = V(3.05, 1.46, -0.5), TW = 1.28, TH = TW * 16 / 9, TR = -0.3;
  const tall = group(scene, TS.x, TS.y, TS.z, TR);
  block(tall, TW + 0.09, TH + 0.09, 0.09, dark, 0, 0, 0, 0.04);
  const tallM = new T.MeshBasicMaterial({ toneMapped: false }), tallFace = add(tall, new T.PlaneGeometry(TW, TH), tallM, 0, 0, 0.05, false);
  block(tall, 0.12, 0.6, 0.08, metal, 0, -TH / 2 - 0.12, -0.1); block(tall, 0.85, 0.05, 0.6, metal, 0, -TS.y + 0.03, -0.05, 0.02);
  mark(tall, "reels"); ao(TS.x, TS.z, 1.35, 1);

  /* ---------- laptop ---------- */
  const mac = group(scene, -3.35, 0, 0.28, 0.42), alu = mat("#bdb9ae", 0.34, 0.8);
  block(mac, 1.75, 0.055, 1.18, alu, 0, 0.04, 0, 0.05); block(mac, 0.62, 0.006, 0.4, mat("#a9a59a", 0.3, 0.7), 0, 0.069, 0.33, 0.003);
  const keyG = new RoundedBoxGeometry(0.092, 0.012, 0.072, 1, 0.006), macKeys = new T.InstancedMesh(keyG, mat("#23221f", 0.6), 70), m4 = new T.Matrix4();
  for (let i = 0; i < 70; i++) macKeys.setMatrixAt(i, m4.makeTranslation(((i % 14) - 6.5) * 0.112, 0.072, -0.4 + Math.floor(i / 14) * 0.098));
  mac.add(macKeys);
  const lidG = group(mac, 0, 0.06, -0.58); lidG.rotation.x = -0.28;
  block(lidG, 1.75, 1.14, 0.045, alu, 0, 0.57, 0, 0.04);
  add(lidG, new T.PlaneGeometry(1.64, 1.03), new T.MeshBasicMaterial({ toneMapped: false, map: paint(1024, 640, (g, w, h) => {
    g.fillStyle = "#1c1b19"; g.fillRect(0, 0, w, h); g.fillStyle = "#292724"; g.fillRect(16, 16, 250, 380); g.fillRect(282, 16, 726, 380); g.fillRect(16, 412, 992, 212);
    g.strokeStyle = "#45423c"; g.lineWidth = 1; for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(282 + i * 80, 16); g.lineTo(282 + i * 80, 396); g.stroke(); }
    g.strokeStyle = CREAM; g.lineWidth = 5; g.beginPath(); g.moveTo(320, 350); g.bezierCurveTo(620, 350, 560, 60, 960, 60); g.stroke();
    for (let r = 0; r < 5; r++) { g.fillStyle = "#3a3732"; g.fillRect(40, 44 + r * 66, 200, 44); g.fillStyle = r % 2 ? MID : "#cfc3a5"; g.fillRect(120 + r * 60, 432 + r * 37, 480 - r * 40, 26); }
    g.fillStyle = "#fff"; g.fillRect(560, 412, 3, 212);
  }) }), 0, 0.575, 0.026, false);
  ao(-3.35, 0.28, 2.5, 1.9);

  /* ---------- desk mat with contour lines ---------- */
  const matTex = paint(1400, 700, (g, w, h) => {
    g.fillStyle = "#1d1b18"; g.fillRect(0, 0, w, h);
    const im = g.getImageData(0, 0, w, h), f = (x, y) => noise(x / 210, y / 210, 40, 40, 4) + noise(x / 90, y / 90, 40, 40, 8) * 0.25;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = f(x, y) * 13, d = Math.abs(v - Math.round(v)), s = Math.hypot(f(x + 1, y) * 13 - v, f(x, y + 1) * 13 - v) || 0.001, heavy = Math.round(v) % 5 === 0, a = Math.max(0, 1 - d / s / (heavy ? 2.6 : 1)) * (heavy ? 0.85 : 0.32), k = (y * w + x) * 4;
      im.data[k] += a * 175; im.data[k + 1] += a * 166; im.data[k + 2] += a * 145;
    }
    g.putImageData(im, 0, 0);
  });
  cloth.normalMap.repeat.set(9, 4.5);
  const deskMat = block(scene, 4.7, 0.025, 1.45, mat("#fff", 0.95, 0, { map: matTex, normalMap: cloth.normalMap, normalScale: new T.Vector2(0.5, 0.5) }), 0.05, 0.012, 0.82, 0.012);
  { const p = deskMat.geometry.attributes.position, uv = deskMat.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4.7 + 0.5, 0.5 - p.getZ(i) / 1.45); }

  /* ---------- mechanical keyboard ---------- */
  const kb = group(scene, -0.25, 0.03, 0.86);
  block(kb, 2.5, 0.09, 0.88, dark, 0, 0.05, 0, 0.04);
  const under = add(kb, new T.PlaneGeometry(2.42, 0.82), new T.MeshBasicMaterial({ color: GLOW[0], toneMapped: false }), 0, 0.097, 0, false); under.rotation.x = -Math.PI / 2;
  const cap = new T.CylinderGeometry(0.07, 0.098, 0.085, 4, 1).rotateY(Math.PI / 4).toNonIndexed(); cap.computeVertexNormals();
  const caps = new T.InstancedMesh(cap, mat("#fff", 0.6), 17 * 5), tone = new T.Color();
  for (let i = 0; i < 85; i++) {
    const c = i % 17, r = Math.floor(i / 17);
    caps.setMatrixAt(i, m4.makeTranslation((c - 8) * 0.143, 0.15 + (4 - r) * 0.004, (r - 2) * 0.158)); caps.setColorAt(i, tone.set(i === 0 || (r === 4 && c > 13) ? "#cbb98f" : c > 12 || c === 0 || r === 0 ? "#4b4741" : "#26241f"));
  }
  caps.castShadow = true; caps.receiveShadow = true; kb.add(caps);
  ao(-0.25, 0.86, 2.95, 1.25, 0.027);
  const mouse = add(scene, new T.SphereGeometry(0.17, 32, 20).scale(0.72, 0.5, 1.15), rim(mat("#211f1c", 0.35, 0.1), "#ffe6bb", 0.4), 1.45, 0.08, 0.92); ao(1.45, 0.92, 0.45, 0.62, 0.027);
  mouse.userData.act = "";

  /* ---------- lamp: light shines through the shade, fog hangs under it ---------- */
  const LX = -4.55, LZ = -0.75, bulb = V(LX, 1.95, LZ);
  rod(scene, 0.33, 0.36, 0.06, metal, LX, 0.03, LZ); rod(scene, 0.025, 0.025, 1.9, metal, LX, 0.95, LZ);
  const shade = add(scene, new T.CylinderGeometry(0.34, 0.56, 0.72, 48, 1, true), through(mat("#e8d8b4", 0.95, 0, { side: T.DoubleSide, normalMap: cloth.normalMap, normalScale: new T.Vector2(0.6, 0.6), emissive: "#ffcf8a", emissiveIntensity: 0.24 }), bulb, "#ffc77d", 3.2), LX, 1.98, LZ, false);
  shade.userData.act = "light"; ao(LX, LZ, 1.1, 1.1);
  const lamp = new T.PointLight("#ffd9a0", 6.5, 7, 2); lamp.position.copy(bulb); scene.add(lamp);
  const coneM = fog(), cone = add(scene, new T.CylinderGeometry(0.5, 1.25, 1.62, 48, 1, true), coneM, LX, 0.82, LZ, false); cone.receiveShadow = false; cone.renderOrder = 4; moving.push(coneM);
  const motes = dust(lite ? 60 : 170, [[-6, 5], [0.2, 4.2], [-1.6, 3]]); motes.renderOrder = 4; scene.add(motes); moving.push(motes.material);

  /* ---------- candle ---------- */
  const CX = 2.05, CZ = 0.28, wick = V(CX, 0.5, CZ);
  rod(scene, 0.17, 0.17, 0.34, through(mat("#eadfc4", 0.6), wick, "#ff9d45", 1.8), CX, 0.17, CZ); rod(scene, 0.008, 0.008, 0.07, dark, CX, 0.37, CZ, 8);
  const fireM = flame(), fire = add(scene, new T.PlaneGeometry(0.26, 0.42), fireM, CX, 0.56, CZ, false); fire.renderOrder = 5; moving.push(fireM);
  const candle = new T.PointLight("#ff9a48", 1.1, 3.2, 2); candle.position.copy(wick); candle.position.y += 0.12; scene.add(candle); ao(CX, CZ, 0.62, 0.62);

  /* ---------- glass of water with caustics ---------- */
  const GX = 2.55, GZ = 0.78, glassM = rim(mat("#dfe6e4", 0.05, 0, { transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide }), "#fff3da", 0.8, 2.2);
  rod(scene, 0.17, 0.14, 0.46, glassM, GX, 0.235, GZ).castShadow = false;
  rod(scene, 0.155, 0.135, 0.3, rim(mat("#a8bab4", 0.08, 0, { transparent: true, opacity: 0.3, depthWrite: false }), "#fff3da", 0.55, 2), GX, 0.17, GZ).castShadow = false;
  const ripple = caustic(); moving.push(ripple);
  const pool = add(scene, new T.PlaneGeometry(1.15, 0.85), ripple, GX + 0.34, 0.012, GZ + 0.12, false); pool.rotation.x = -Math.PI / 2; pool.receiveShadow = false; pool.renderOrder = 3; ao(GX, GZ, 0.46, 0.46);

  /* ---------- globe ---------- */
  const globe = group(scene, 4.55, 0, 0.1), ballM = rim(mat("#fff", 0.42), "#ffe7bd", 0.4, 3);
  rod(globe, 0.3, 0.36, 0.07, dark, 0, 0.035, 0); rod(globe, 0.03, 0.03, 0.3, knob, 0, 0.2, 0);
  const arc = add(globe, new T.TorusGeometry(0.64, 0.02, 12, 60, Math.PI * 1.06), knob, 0, 0.93, 0); arc.rotation.z = -Math.PI / 2 - 0.45;
  const ball = add(globe, new T.SphereGeometry(0.57, 56, 36), ballM, 0, 0.93, 0); ball.rotation.z = -0.41;
  picture("assets/globe.jpg").then((im) => { if (im) { ballM.map = paint(1024, 512, (g) => g.drawImage(im, 0, 0)); ballM.needsUpdate = true; } });
  mark(globe, "globe"); ao(4.55, 0.1, 1.2, 1.2);

  /* ---------- small computer with toy cars, speakers, pens, plant, books ---------- */
  block(scene, 0.98, 0.42, 0.98, alu, 4.45, 0.22, -1.35, 0.09); ao(4.45, -1.35, 1.5, 1.5);
  for (const i of [0, 1]) block(scene, 0.05, 0.02, 0.01, inside, 4.2 + i * 0.12, 0.14, -0.857, 0.004);
  const car = (x, y, z, ry, color) => {
    const g = group(scene, x, y, z, ry), s = new T.Shape();
    s.moveTo(-0.42, 0.07); s.lineTo(-0.43, 0.17); s.quadraticCurveTo(-0.36, 0.2, -0.22, 0.2); s.quadraticCurveTo(-0.1, 0.315, 0.05, 0.31); s.quadraticCurveTo(0.2, 0.3, 0.29, 0.215); s.lineTo(0.42, 0.2); s.lineTo(0.43, 0.07); s.closePath();
    const body = new T.ExtrudeGeometry(s, { depth: 0.27, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 5, curveSegments: 16 }); body.translate(0, 0, -0.135);
    add(g, body, rim(mat(color, 0.24, 0.35), "#fff0d2", 0.5, 3));
    block(g, 0.33, 0.085, 0.385, mat("#0f0f0e", 0.1, 0.3), 0.04, 0.25, 0, 0.03);
    for (const a of [-0.25, 0.26]) for (const b of [-0.18, 0.18]) { const w = rod(g, 0.085, 0.085, 0.07, mat("#141311", 0.8), a, 0.085, b, 24), hub = rod(g, 0.048, 0.048, 0.074, metal, a, 0.085, b, 16); w.rotation.x = hub.rotation.x = Math.PI / 2; }
    ao(0, 0, 1.15, 0.62, 0.005, g); return mark(g, "car");
  };
  const cars = [car(1.55, 0, -0.35, 0.5, "#e6dcc3"), car(-2.2, 0, 1.2, -0.35, "#6a6458")];
  for (const x of [-5.1]) { block(scene, 0.66, 1.15, 0.7, dark, x, 0.58, -1.35, 0.05); for (const [y, r] of [[0.4, 0.22], [0.86, 0.1]]) { const c = rod(scene, r, r * 0.55, 0.06, mat(r > 0.2 ? "#6b6457" : "#4a463f", 0.5), x, y, -0.985); c.rotation.x = Math.PI / 2; } }
  rod(scene, 0.17, 0.15, 0.4, rim(mat("#d9cdb2", 0.45), "#fff", 0.2), -2.45, 0.2, -0.55); ao(-2.45, -0.55, 0.6, 0.6);
  [["#1b1a18", 0.1, 0.16], ["#cbb98f", -0.12, -0.1], ["#7d7666", 0.05, -0.2]].forEach(([c, a, b], i) => { const p = rod(scene, 0.018, 0.018, 0.62, mat(c, 0.5), -2.45 + a * 0.5, 0.42, -0.55 + i * 0.04, 10); p.rotation.z = -a * 1.6; p.rotation.x = b; });
  const mug = group(scene, -1.95, 0, 0.42); rod(mug, 0.17, 0.15, 0.38, rim(mat("#393530", 0.35), "#ffe6bb", 0.35), 0, 0.19, 0); rod(mug, 0.145, 0.145, 0.01, mat("#170e09", 0.15), 0, 0.378, 0); add(mug, new T.TorusGeometry(0.11, 0.026, 12, 30), mat("#393530", 0.35), -0.19, 0.2, 0); ao(-1.95, 0.42, 0.55, 0.55);
  block(scene, 1.1, 0.12, 0.8, new T.MeshStandardMaterial({ ...hide, color: "#6e6656" }), 3.62, 0.06, 0.95, 0.02).rotation.y = 0.2; block(scene, 0.98, 0.09, 0.72, new T.MeshStandardMaterial({ ...hide, color: "#d8ccb0" }), 3.6, 0.165, 0.95, 0.02).rotation.y = 0.05; ao(3.62, 0.95, 1.6, 1.25);
  const pot = group(scene, 2.02, 0, -1.25); rod(pot, 0.24, 0.18, 0.36, mat("#cfc4a9", 0.8), 0, 0.18, 0);
  const leaf = new T.SphereGeometry(0.5, 10, 14).scale(0.16, 1, 0.05).translate(0, 0.5, 0), leafM = through(mat("#5f6a4b", 0.6, 0, { side: T.DoubleSide }), V(-0.2, 3.2, -1.7), GLOW[0], 1.6);
  for (let i = 0; i < 13; i++) { const l = add(pot, leaf, leafM, 0, 0.32, 0); l.scale.setScalar(0.62 + (i * 37 % 10) / 22); l.rotation.set(0.2 + (i % 4) * 0.2, i * 2.4, 0, "YXZ"); } ao(2.02, -1.25, 0.8, 0.8);

  /* ---------- lights ---------- */
  const key = new T.DirectionalLight("#fff0d8", 1.15); key.position.set(-5.5, 8, 7); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.radius = 7; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6.5, bottom: -5, near: 1, far: 22 }); scene.add(key, key.target);
  const wash = new T.PointLight(GLOW[0], 21, 8, 1.7); wash.position.set(MS.x, 2.85, -1.55); scene.add(wash);
  const face = new T.PointLight("#fff4e0", 3, 5, 2); face.position.set(MS.x, 1.5, 0.9); scene.add(face);
  const task = new T.PointLight("#fff0d4", 0, 7, 1.8); task.position.set(0, 2.2, 4.4); scene.add(task);
  let blue = 0; const glowNow = new T.Color(GLOW[0]), glowTo = new T.Color();

  if (!lite) {
    const shine = new Reflector(new T.PlaneGeometry(10.9, 3.4), { shader: varnish, textureWidth: 1024, textureHeight: 512, multisample: 0, clipBias: 0.002 });
    shine.rotation.x = -Math.PI / 2; shine.position.y = 0.0035; shine.material.transparent = true; shine.material.depthWrite = false; shine.renderOrder = 2; shine.raycast = () => {}; scene.add(shine);
  }

  /* ---------- what the screens show ---------- */
  let slide = 0, reel = 0, video = null, videoTex = null, sound = false, token = 0;
  const slides = [{ kind: "hello" }, { kind: "facts" }, ...films.map((f) => ({ kind: "film", f }))];
  async function drawMain() {
    const s = slides[slide], my = slide, im = s.kind === "film" ? await picture(`assets/clients/talha-reviews/youtube/${s.f[0]}.jpg`) : null;
    if (my !== slide) return;
    mainM.map?.dispose();
    mainM.map = paint(lite ? 1280 : 1920, lite ? 720 : 1080, (g, W) => {
      g.scale(W / 1920, W / 1920);
      if (s.kind === "film") {
        g.fillStyle = "#000"; g.fillRect(0, 0, 1920, 1080); cover(g, im, 0, 0, 1920, 1080);
        const r = g.createLinearGradient(0, 700, 0, 1080); r.addColorStop(0, "rgba(20,18,16,0)"); r.addColorStop(1, "rgba(20,18,16,.94)"); g.fillStyle = r; g.fillRect(0, 700, 1920, 380);
        g.fillStyle = CREAM; g.type(54); g.fillText(s.f[1], 70, 960, 1500); g.type(40, 500, false); g.fillText(`Talha Reviews, ${s.f[2]} views`, 70, 1022);
        g.beginPath(); g.arc(1780, 960, 74, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(1758, 922); g.lineTo(1824, 960); g.lineTo(1758, 998); g.fill();
      } else if (s.kind === "facts") {
        g.fillStyle = INK; g.fillRect(0, 0, 1920, 1080); g.fillStyle = CREAM; g.type(88); g.fillText("I run Talha Reviews AI", 90, 190);
        g.type(42, 500, false); g.fillText("Topics, writing, AI avatar and editing for @talhareviews.ai", 92, 262);
        facts.forEach(([n, t], i) => { const x = 90 + (i % 3) * 600, y = 540 + Math.floor(i / 3) * 290; g.type(150); g.fillText(n, x, y); g.type(38, 500, false); g.fillText(t, x + 6, y + 58); });
      } else {
        g.fillStyle = CREAM; g.fillRect(0, 0, 1920, 1080); logo(g, 84, 70, 120, INK, CREAM);
        g.fillStyle = INK; g.type(42, 600, false); g.fillText("Kamran Visuals", 226, 146); g.type(146); g.lines("Your AI channel’s videos, made in bulk", 84, 420, 1800, 166);
        g.type(50, 500, false); g.fillText("I do the topics, scripts, AI avatar, editing and delivery.", 90, 830);
        g.fillStyle = INK; g.beginPath(); g.roundRect(88, 900, 600, 104, 14); g.fill(); g.fillStyle = CREAM; g.type(44, 700, false); g.fillText("Watch my YouTube edits", 128, 967);
        g.fillStyle = INK; g.type(44, 600, false); g.fillText("100M+ views on content I’ve edited", 750, 967);
      }
    });
    mainM.needsUpdate = true;
  }
  async function drawTall(withSound = false) {
    const r = reels[reel], my = ++token;
    sound = withSound;
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); video = null; videoTex?.dispose(); videoTex = null; }
    const im = await picture(r.cover);
    if (my !== token) return;
    tallM.map = paint(720, 1280, (g, w, h) => { g.fillStyle = "#111"; g.fillRect(0, 0, w, h); cover(g, im, 0, 0, w, h); if (r.ig) { g.fillStyle = CREAM; g.beginPath(); g.arc(w / 2, h - 170, 66, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(w / 2 - 20, h - 204); g.lineTo(w / 2 + 40, h - 170); g.lineTo(w / 2 - 20, h - 136); g.fill(); } });
    tallM.needsUpdate = true;
    if (r.ig || (calm && !withSound)) return;
    const v = Object.assign(document.createElement("video"), { muted: !withSound, loop: !withSound, playsInline: true, preload: "auto" });
    video = v;
    const url = withSound ? r.full : r.loop;
    if (withSound && !inFrame) v.src = url;
    else { if (withSound) v.play().catch(() => {}); try { v.src = URL.createObjectURL(await (await fetch(url)).blob()); } catch { return; } }
    if (my !== token) return;
    v.addEventListener("loadeddata", () => { if (my !== token) return; videoTex = new T.VideoTexture(v); videoTex.colorSpace = T.SRGBColorSpace; tallM.map = videoTex; tallM.needsUpdate = true; });
    v.addEventListener("ended", () => { if (my === token) { drawTall(); show(); } });
    v.play().catch(() => {});
  }
  drawMain(); drawTall();

  /* ---------- sticky notes ---------- */
  const NW = 0.86, noteAt = [[-3.9, 2.72], [-2.95, 2.9], [-4.15, 3.62], [-3.15, 3.8], [-5.1, 2.9], [-5.2, 3.8]];
  const papers = ["#efe3bd", "#d8ccb0", "#f6efdc", "#c8bc9f", "#e6dabb", "#efe3bd"];
  const notes = reviews.slice(0, 6).map((r, i) => {
    const geo = new T.PlaneGeometry(NW, NW, 12, 12), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const y = p.getY(k) / NW + 0.5, x = p.getX(k) / NW; p.setZ(k, Math.pow(Math.max(0, 1 - y), 2.4) * (0.13 + x * 0.09)); }
    geo.computeVertexNormals();
    const pivot = group(scene, noteAt[i][0], noteAt[i][1] + NW / 2, -2.27); pivot.rotation.z = [0.05, -0.06, -0.03, 0.07, -0.05, 0.03][i];
    const m = through(mat("#fff", 0.92, 0, { side: T.DoubleSide, map: paint(512, 512, (g) => {
      g.fillStyle = papers[i]; g.fillRect(0, 0, 512, 512); g.fillStyle = "rgba(60,45,20,.07)"; g.fillRect(0, 0, 512, 86);
      g.fillStyle = INK; g.hand(58); g.fillText(r.name, 38, 128);
      let y = 196;
      if (r.views) { g.type(92); g.fillText(r.views, 34, 226); g.hand(40); g.fillText(r.what, 38, 270); y = 338; }
      if (r.text) { const small = r.views || r.text.length > 90; g.hand(small ? 40 : 50); g.lines(r.text, 38, y, 440, small ? 42 : 54, r.views ? 4 : 7); }
      else if (r.wait) { g.hand(40); g.fillStyle = "rgba(43,42,40,.6)"; g.fillText("review goes here", 38, y); g.fillStyle = "rgba(43,42,40,.2)"; for (let k = 0; y + 44 + k * 46 < 490; k++) g.fillRect(38, y + 44 + k * 46, 436 - k * 46, 3); }
    }) }), V(MS.x, 2.85, -1.55), GLOW[0], 0.8);
    add(pivot, geo, m, 0, -NW / 2, 0.004); const pin = add(pivot, new T.SphereGeometry(0.035, 16, 12), knob, 0, -0.07, 0.04); pin.castShadow = false;
    mark(pivot, "reviews");
    return { pivot, rz: pivot.rotation.z, wig: 0 };
  });

  /* ---------- diaries ---------- */
  const BW = 0.78, BH = 1.02, BD = 0.13;
  const books = diaries.map((d, i) => {
    const tint = ["#d9cba8", "#4a453d", "#a2977e", "#2f2c27", "#c3b28a"][i % 5], fg = i % 2 ? CREAM : INK;
    const skin = rim(mat(tint, 0.62, 0, { normalMap: hide.normalMap, normalScale: new T.Vector2(0.22, 0.22) }), "#ffe9c4", 0.15), g = group(scene), root = group(g);
    const label = paint(480, 630, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = fg; c.type(58); c.lines(d.name, 58, 130, w - 90, 64, 3); c.type(29, 500, false); c.fillText(d.tag, 60, h - 60); c.fillRect(60, h - 122, 74, 5);
    });
    const page = (draw) => mat("#fff", 0.95, 0, { map: paint(760, 990, (c, w, h) => { c.fillStyle = "#f5eedb"; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(90,75,45,.16)"; c.lineWidth = 2; for (let y = 150; y < h - 30; y += 62) { c.beginPath(); c.moveTo(40, y + 12); c.lineTo(w - 40, y + 12); c.stroke(); } c.fillStyle = INK; draw(c, w, h); }) });
    const left = page((c) => { c.hand(82); c.fillText(d.name, 48, 148); c.hand(48); c.fillStyle = "#6b6350"; c.fillText(d.handle, 48, 214); c.fillStyle = INK; c.hand(54); c.lines(d.did, 48, 336, 660, 62, 8); });
    const right = page((c, w) => { c.hand(62); c.fillText("So far", 48, 148); d.stats.forEach(([n, t], k) => { const y = 296 + k * 176; c.type(n.length > 8 ? 70 : 96); c.fillText(n, 48, y, w - 90); c.hand(46); c.fillText(t, 50, y + 56, w - 90); }); });
    block(root, BW, BH, 0.024, skin, BW / 2, 0, -BD / 2, 0.012); block(root, 0.03, BH, BD, skin, 0.004, 0, 0, 0.012);
    const paper = add(root, new T.BoxGeometry(BW - 0.05, BH - 0.06, BD - 0.03), [ivory, ivory, ivory, ivory, right, ivory], BW / 2 - 0.005, 0, 0);
    const lid = group(root, 0, 0, BD / 2); block(lid, BW, BH, 0.024, skin, BW / 2, 0, 0, 0.012);
    const front = new T.Mesh(new T.PlaneGeometry(BW, BH), mat("#fff", 0.6, 0, { map: label, transparent: true })); front.position.set(BW / 2, 0, 0.0135); lid.add(front);
    const inner = new T.Mesh(new T.PlaneGeometry(BW - 0.05, BH - 0.06), left); inner.position.set(BW / 2, 0, -0.0135); inner.rotation.y = Math.PI; lid.add(inner);
    paper.castShadow = false; mark(g, `diary:${i}`);
    return { d, g, root, lid, k: 0, open: 0, up: 0, x: ((i % 3) - 1) * 0.86 + (i > 2 ? 0.43 : 0), z: i > 2 ? 0.98 : -0.1 };
  });

  /* ---------- plan packs ---------- */
  const PW = 1.08, PH = 1.52, PD = 0.4, CUT = 1.06, TK = 0.024;
  const packs = Object.entries(plans).map(([id, set], n) => {
    const [bg, fg, spot] = n === 0 ? [CREAM, INK, MID] : [INK, CREAM, "#a89a78"];
    const art = paint(864, 1216, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = spot; g.globalAlpha = n === 0 ? 0.4 : 1; g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.36); g.lineTo(w, h * 0.5); g.lineTo(0, h * 0.76); g.fill(); g.globalAlpha = 1;
      logo(g, 60, 70, 190, INK, CREAM); g.fillStyle = fg; g.type(104); g.fillText(set.pack, 62, h - 170, w - 120); g.type(48, 500, false); g.fillText("3 plan cards inside", 66, h - 90);
    });
    const part = (a, b) => { const c = art.clone(); c.repeat.set(1, b - a); c.offset.set(0, a); c.needsUpdate = true; return c; };
    const skin = rim(mat(bg, 0.45), "#ffe9c4", 0.2), cutAt = CUT / PH, faced = (map) => [skin, skin, skin, skin, mat("#fff", 0.5, 0, { map }), skin];
    const root = group(scene), side = (p, w, h, d, m, x, y, z) => add(p, new T.BoxGeometry(w, h, d), m, x, y, z);
    side(root, PW, CUT, TK, faced(part(0, cutAt)), 0, CUT / 2, PD / 2 - TK / 2); side(root, PW, CUT, TK, skin, 0, CUT / 2, -PD / 2 + TK / 2);
    for (const s of [-1, 1]) side(root, TK, CUT, PD - TK * 2, skin, s * (PW / 2 - TK / 2), CUT / 2, 0);
    side(root, PW - TK, TK, PD - TK, skin, 0, TK / 2, 0); side(root, PW - 0.08, 0.2, 0.012, ivory, 0, CUT + 0.06, PD / 2 - TK - 0.012);
    const lid = group(root, 0, CUT, -PD / 2), LH = PH - CUT;
    side(lid, PW, LH, TK, faced(part(cutAt, 1)), 0, LH / 2, PD - TK / 2); side(lid, PW, LH, TK, skin, 0, LH / 2, TK / 2);
    for (const s of [-1, 1]) side(lid, TK, LH, PD - TK * 2, skin, s * (PW / 2 - TK / 2), LH / 2, PD / 2);
    side(lid, PW, TK, PD, skin, 0, LH - TK / 2, PD / 2); mark(root, `pack:${id}`);
    const cards = set.cards.map((c, i) => {
      const [cb, cf] = i === 1 ? [INK, CREAM] : ["#F9F3E4", INK];
      const map = paint(800, 1160, (g, w, h) => {
        g.fillStyle = cb; g.fillRect(0, 0, w, h); g.fillStyle = MID; g.fillRect(0, 0, w, 26); g.fillStyle = cf; g.type(76); g.fillText(c.name, 56, 142, w - 250); g.type(150); g.fillText(c.price, 50, 318, w - 100); g.type(38, 600, false); g.fillText(`a month, ${c.per}`, 56, 384, w - 112);
        c.items.forEach((t, j) => { const y = 482 + j * 100; g.globalAlpha = 0.25; g.fillRect(56, y - 58, w - 112, 2); g.globalAlpha = 1; g.type(42, 500, false); g.fillText(t, 56, y + 6, w - 112); }); logo(g, w - 166, 56, 112, cf, cb);
      });
      const edge = new T.MeshBasicMaterial({ color: "#c9bea3" }), mesh = new T.Mesh(new T.BoxGeometry(0.94, 1.363, 0.014), [edge, edge, edge, edge, new T.MeshBasicMaterial({ map, toneMapped: false }), edge]);
      mesh.userData.act = `card:${i}`; mesh.renderOrder = 7; scene.add(mesh);
      return { mesh, t: 0, pos: V(0, 0, 0), scale: 1, tilt: 0 };
    });
    return { id, set, root, lid, cards, k: 0, open: 0, up: 0, drop: null, x: n === 0 ? -0.78 : 0.78 };
  });
  const veil = new T.Mesh(new T.PlaneGeometry(60, 40), new T.MeshBasicMaterial({ color: "#12110f", transparent: true, opacity: 0, depthWrite: false })); veil.position.set(0, 1, 3.6); veil.renderOrder = 6; veil.raycast = () => {}; scene.add(veil);

  /* ---------- where we are ---------- */
  let stage = "home", pack = null, sel = -1, page = null, lidGo = false, fan = false, openGo = false, run = 0, shown = false, hover = "", busy = 0;
  const say = $("#say"), tell = $("#tell"), keys = $("#keys"), back = $("#back"), sides = $("#sides"), tube = $("#tube");
  const later = (ms, fn) => { const id = run; setTimeout(() => { if (id === run) { fn(); busy = performance.now(); } }, calm ? 0 : ms); };
  const button = (label, act, hot) => { const b = document.createElement("button"); b.type = "button"; b.className = `btn${hot ? " hot" : ""}`; b.dataset.act = act; b.textContent = label; return b; };
  function show() {
    const names = pack ? pack.set.cards.map((c) => c.name) : [], s = slides[slide], r = reels[reel];
    const view = {
      home: ["", "", [["Watch my work", "reels", 1], ["YouTube edits", "films"], ["Client diaries", "diaries"], ...(notes.length ? [["Reviews", "reviews"]] : []), ["Plans", "plans"]], ""],
      screen: ["", "", s.kind === "film" ? [["Play this video", "play", 1]] : [["See YouTube edits", "films", 1]], "Back to the studio"],
      reels: ["", `${r.who}: ${r.title}`, r.ig ? [["Play this reel", "sound", 1]] : [[sound ? "Stop" : "Play with sound", "sound", 1]], "Back to the studio"],
      reviews: ["What clients say", "", [], "Back to the studio"],
      diaries: ["Pick a client diary", "", books.map((b, i) => [b.d.name, `diary:${i}`]), "Close the drawer"],
      diary: ["", "", page && reels.some((x) => x.slug === page.d.slug) ? [["Watch their reels", "theirs", 1]] : [], "Put the diary back"],
      plans: ["Pick a pack", "", packs.map((p) => [p.set.pack, `pack:${p.id}`]), "Close the drawer"],
      pack: [pack?.set.note, "", names.map((n, i) => [n, `card:${i}`]), "Put the pack back"],
      card: [sel >= 0 ? `${names[sel]}, good choice` : "", "", [[`Book ${names[sel]}`, "book", 1]], "See the other cards"],
    }[stage];
    const had = keys.contains(document.activeElement) || document.activeElement === back;
    say.textContent = view[0] || ""; tell.textContent = view[1] || ""; keys.replaceChildren(...view[2].map((b) => button(...b)));
    back.hidden = !view[3]; back.textContent = view[3]; sides.hidden = stage !== "screen" && stage !== "reels"; box.dataset.at = stage;
    if (had) keys.querySelector("button")?.focus({ preventScroll: true });
    busy = performance.now();
  }
  const stopTube = () => { tube.replaceChildren(); tube.hidden = true; };
  const turn = (d) => {
    if (stage === "screen") { stopTube(); slide = (slide + d + slides.length) % slides.length; drawMain(); picture(slides[(slide + d + slides.length) % slides.length].f ? `assets/clients/talha-reviews/youtube/${slides[(slide + d + slides.length) % slides.length].f[0]}.jpg` : "assets/globe.jpg"); }
    if (stage === "reels") { reel = (reel + d + reels.length) % reels.length; drawTall(); }
    show();
  };
  function go(name) {
    const [what, arg] = name.split(":");
    if (what === "light") { blue = 1 - blue; return; }
    if (what === "globe") { spin = 9; return; }
    if (what === "car") { zoom = 1; return; }
    if (what === "play") {
      const f = slides[slide].f;
      if (!f) return go("films");
      if (inFrame) { const a = Object.assign(document.createElement("a"), { href: `https://www.youtube.com/watch?v=${f[0]}`, target: "_blank", rel: "noopener" }); a.click(); return; }
      const i = Object.assign(document.createElement("iframe"), { src: `https://www.youtube.com/embed/${f[0]}?autoplay=1&rel=0`, title: f[1], allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerPolicy: "strict-origin-when-cross-origin" });
      tube.replaceChildren(i); tube.hidden = false; return;
    }
    if (what === "sound") { const r = reels[reel]; if (r.ig) playReel(r.ig, r.title); else { drawTall(!sound); } show(); return; }
    if (what === "book") { if (sel >= 0) book(pack.set.cards[sel].name); return; }
    if (what === "theirs") { const i = reels.findIndex((x) => x.slug === page.d.slug); run++; openGo = false; page = null; reel = i; stage = "reels"; drawTall(); show(); return; }
    if (what === "screen") { if (stage === "screen") return go(slides[slide].kind === "facts" ? "films" : "play"); if (stage !== "home") return; stage = "screen"; }
    else if (what === "films") { if (slides[slide].kind !== "film") { slide = 2; drawMain(); } stage = "screen"; }
    else if (what === "reels") { if (stage === "reels") return go("sound"); if (stage !== "home") return; stage = "reels"; }
    else if (what === "reviews" || what === "diaries" || what === "plans") { if (stage !== "home") return; stage = what; }
    else if (what === "diary") { if (stage === "home") stage = "diaries"; else if (stage === "diaries") { run++; stage = "diary"; page = books[+arg]; openGo = false; later(750, () => { openGo = true; }); } else return; }
    else if (what === "pack") { if (stage === "home") stage = "plans"; else if (stage === "plans") { run++; stage = "pack"; pack = packs.find((p) => p.id === arg); sel = -1; lidGo = fan = false; later(850, () => { lidGo = true; }); later(1400, () => { fan = true; }); } else return; }
    else if (what === "card") { if (stage !== "pack" && stage !== "card") return; run++; lidGo = fan = true; sel = +arg; stage = "card"; }
    else if (what === "back") {
      run++; stopTube();
      if (sound) drawTall();
      if (stage === "card") { stage = "pack"; sel = -1; }
      else if (stage === "pack") { stage = "plans"; fan = false; later(550, () => { lidGo = false; }); later(950, () => { pack = null; }); }
      else if (stage === "diary") { stage = "diaries"; openGo = false; later(450, () => { page = null; }); }
      else stage = "home";
    }
    show();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) go(b.dataset.act); });
  back.addEventListener("click", () => go("back"));
  $("#left").addEventListener("click", () => turn(-1)); $("#right").addEventListener("click", () => turn(1));
  box.addEventListener("keydown", (e) => { if (e.key === "Escape" && stage !== "home") go("back"); if (!sides.hidden && e.key === "ArrowLeft") turn(-1); if (!sides.hidden && e.key === "ArrowRight") turn(1); });

  /* ---------- pointer ---------- */
  const ray = new T.Raycaster(), at = new T.Vector2(9, 9), drift = V(0, 0, 0);
  let spin = 0, zoom = 0, startX = null;
  const targets = { home: () => scene.children, screen: () => [main], reels: () => [tall], diaries: () => books.map((b) => b.g), plans: () => packs.map((p) => p.root), pack: () => pack ? pack.cards.map((c) => c.mesh) : [], card: () => pack ? pack.cards.map((c) => c.mesh) : [], reviews: () => notes.map((n) => n.pivot), diary: () => [] };
  const pickAt = (e) => {
    const r = canvas.getBoundingClientRect(); at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(at, cam);
    return ray.intersectObjects(targets[stage](), true).find((h) => !h.object.isPoints && h.object.renderOrder !== 1 && h.object.renderOrder !== 4 && h.object.renderOrder !== 5)?.object.userData.act || "";
  };
  canvas.addEventListener("pointermove", (e) => {
    const was = hover; hover = pickAt(e); canvas.style.cursor = hover ? "pointer" : "";
    if (was !== hover) busy = performance.now();
    if (hover === "reviews") notes.forEach((n) => { if (was !== "reviews") n.wig = 1; });
  });
  canvas.addEventListener("pointerleave", () => { hover = ""; at.set(0, 0); });
  canvas.addEventListener("pointerdown", (e) => { startX = e.clientX; });
  canvas.addEventListener("click", (e) => {
    const dx = startX === null ? 0 : e.clientX - startX; startX = null;
    if (Math.abs(dx) > 40 && !sides.hidden) return turn(dx < 0 ? 1 : -1);
    const a = pickAt(e); if (a) go(a === `card:${sel}` && stage === "card" ? "book" : a);
  });

  /* ---------- camera ---------- */
  const eye = V(0, 0, 0), look = V(0, 0, 0), wantEye = V(0, 0, 0), wantLook = V(0, 0, 0), SHOW = V(0, 1.3, 4.9);
  let aspect = 1;
  const frame = () => {
    const s = aspect < 1;
    const [c, d, w, h] = {
      home: [V(s ? -0.25 : -0.1, s ? 1.05 : 1.4, 0), V(0, 0.16, 1), s ? 4.9 : 10.4, s ? 6.6 : 6.1],
      screen: [V(MS.x, MS.y - (s ? 0.1 : 0.32), MS.z), V(0, 0, 1), s ? 4.55 : 4.9, s ? 4.4 : 3.6],
      reels: [V(TS.x, TS.y - 0.42, TS.z), V(Math.sin(TR), 0.02, Math.cos(TR)), s ? 1.9 : 3, 3.75],
      reviews: [V(-3.5, 3.12, -2.2), V(0.12, 0.02, 1), s ? 2.7 : 4, s ? 4.2 : 3],
      diaries: [V(-3.55, -0.5, 2.55), V(0, 1.55, 1), s ? 3.1 : 4.4, 3.4],
      plans: [V(0, -0.5, 2.6), V(0, 1.5, 1), s ? 3.9 : 4.8, 3.4],
      diary: [SHOW, V(0, 0, 1), s ? 2.1 : 3, s ? 3.2 : 2.3],
    }[stage] || [SHOW, V(0, 0.02, 1), s ? 2.5 : 4.2, s ? 4 : 3.5];
    const tan = Math.tan(cam.fov * Math.PI / 360);
    wantLook.copy(c); wantEye.copy(d).normalize().multiplyScalar(Math.max(h / 2 / tan, w / 2 / (tan * aspect))).add(c);
  };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; gl.setSize(w, h, false); aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); busy = performance.now(); };
  new ResizeObserver(size).observe(box); size(); frame(); look.copy(wantLook); eye.copy(wantEye); if (!calm) { eye.z += 3.4; eye.y += 1.4; }

  /* ---------- motion ---------- */
  const damp = (a, b, rate, dt) => calm ? b : a + (b - a) * (1 - Math.exp(-rate * dt)), ease = (x) => x * x * (3 - 2 * x);
  const flat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), up = new T.Quaternion(), A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), qb = new T.Quaternion(), eu = new T.Euler();
  let pullP = 0, pullD = 0;
  function move(dt, now) {
    const t = now / 1000, s = aspect < 1;
    frame();
    for (const k of ["x", "y", "z"]) { eye[k] = damp(eye[k], wantEye[k], 2.9, dt); look[k] = damp(look[k], wantLook[k], 2.9, dt); }
    const sway = Math.abs(at.x) > 1 || calm || stage === "screen" ? 0 : stage === "home" ? 1 : 0.4;
    drift.x = damp(drift.x, at.x * 0.42 * sway, 2.6, dt); drift.y = damp(drift.y, at.y * 0.2 * sway, 2.6, dt);
    cam.position.copy(eye).add(drift); if (!calm && stage === "home") cam.position.x += Math.sin(t * 0.28) * 0.09;
    cam.lookAt(look);

    const showing = ["pack", "card", "diary"].includes(stage);
    pullP = damp(pullP, ["plans", "pack", "card"].includes(stage) ? 1.95 : stage === "home" && hover === "plans" ? 0.16 : 0, 4, dt); planTray.position.z = pullP;
    pullD = damp(pullD, ["diaries", "diary"].includes(stage) ? 2.1 : stage === "home" && hover === "diaries" ? 0.16 : 0, 4, dt); diaryTray.position.z = pullD;
    veil.material.opacity = damp(veil.material.opacity, showing ? 0.74 : 0, 3.5, dt); veil.visible = veil.material.opacity > 0.01;

    task.intensity = damp(task.intensity, stage === "plans" || stage === "diaries" ? 13 : stage === "diary" ? 5 : 0, 4, dt); task.position.x = stage === "diaries" ? -3.2 : 0;
    for (const b of books) {
      const mine = b === page; b.k = damp(b.k, mine && stage === "diary" ? 1 : 0, 3.4, dt); b.open = damp(b.open, mine && openGo ? 1 : 0, 3.6, dt); b.up = damp(b.up, stage === "diaries" && hover === `diary:${books.indexOf(b)}` ? 0.14 : 0, 8, dt);
      const k = ease(Math.min(1, b.k)), o = ease(Math.min(1, b.open));
      b.g.visible = pullD > 0.02 || b.k > 0.01;
      A.set(-3.55 + b.x, -0.9 + b.up, b.z + pullD); C.copy(SHOW); C.y += 0.02 + (calm ? 0 : Math.sin(t * 1.1) * 0.012);
      b.g.position.lerpVectors(A, C, k); b.g.position.y += Math.sin(k * Math.PI) * 0.6;
      b.g.quaternion.slerpQuaternions(flat, up, k); if (b.up > 0.02 && !calm) b.g.rotateZ(Math.sin(now / 80) * 0.012);
      b.g.scale.setScalar(1 + k * 0.24);
      b.root.position.x = -BW / 2 * (1 - o); b.lid.rotation.y = -o * 3.08;
    }
    for (const p of packs) {
      const mine = p === pack; p.k = damp(p.k, mine ? 1 : 0, 3.6, dt); p.open = damp(p.open, mine && lidGo ? 1 : 0, 5, dt); p.up = damp(p.up, stage === "plans" && hover === `pack:${p.id}` ? 0.12 : 0, 8, dt);
      const k = ease(Math.min(1, p.k)); p.root.visible = pullP > 0.02 || p.k > 0.01;
      A.set(p.x, -0.95 + PD / 2 + p.up, 1.12 + pullP); B.copy(SHOW).add(C.set(0, fan && mine ? (s ? -2.05 : -1.95) : -0.76, -0.2)); p.drop = p.drop ? p.drop.lerp(B, calm ? 1 : 1 - Math.exp(-4 * dt)) : B.clone();
      p.root.position.lerpVectors(A, p.drop, k); p.root.position.y += Math.sin(k * Math.PI) * 0.7; p.root.quaternion.slerpQuaternions(flat, up, k); if (p.up > 0.02 && !calm) p.root.rotateZ(Math.sin(now / 80) * 0.012);
      p.lid.rotation.x = -p.open * 2.15; p.root.updateMatrixWorld();
      p.cards.forEach((c, i) => {
        const goal = mine && fan ? 1 : 0; c.t = damp(c.t, goal, goal ? 3.4 - i * 0.35 : 6, dt); c.mesh.visible = p.root.visible && (p.open > 0.02 || c.t > 0.01);
        const zin = (i - 1) * 0.06; A.set(0, 0.72, zin); p.root.localToWorld(A); B.set(0, 1.85, zin); p.root.localToWorld(B);
        const o = i - 1, gap = s ? 0.56 : 1.24; let goalS, tilt;
        if (sel === i) { C.set(0, s ? 0.3 : 0.16, 0.75); goalS = s ? 1.32 : 1.22; tilt = 0; }
        else if (sel >= 0) { const q = o === 0 ? (sel === 0 ? 1 : -1) : o; C.set(q * (s ? 0.95 : 1.62), 0.12, -0.35 - Math.abs(o) * 0.05); goalS = 0.92; tilt = -q * 0.1; }
        else { C.set(o * gap, 0.2 - Math.abs(o) * (s ? 0.09 : 0.05) + (hover === `card:${i}` ? 0.1 : 0), s ? -Math.abs(o) * 0.1 : 0); goalS = s ? 1.12 : 1.14; tilt = -o * (s ? 0.13 : 0.045); }
        c.pos.lerp(C, calm ? 1 : 1 - Math.exp(-6 * dt)); c.scale = damp(c.scale, goalS, 6, dt); c.tilt = damp(c.tilt, tilt, 6, dt);
        C.copy(SHOW).add(c.pos); if (!calm) C.y += Math.sin(t * 0.9 + i * 1.7) * 0.014;
        const fly = ease(Math.max(0, (c.t - 0.45) / 0.55)); A.lerp(B, ease(Math.min(1, c.t / 0.45))); c.mesh.position.lerpVectors(A, C, fly);
        qb.setFromEuler(eu.set(-drift.y * 0.4, drift.x * 0.3 + Math.sin(fly * Math.PI) * 0.9, c.tilt)); c.mesh.quaternion.slerpQuaternions(p.root.quaternion, qb, fly);
        if (!calm && hover === `card:${i}`) c.mesh.rotateZ(Math.sin(now / 80) * 0.018); c.mesh.scale.setScalar(1 + (c.scale - 1) * fly);
      });
    }
    // the living bits
    if (!calm) {
      moving.forEach((m) => { m.uniforms.t.value = t; });
      fire.quaternion.copy(cam.quaternion); candle.intensity = 1.1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 23.7) * 0.07;
      spin = damp(spin, 0.14, 0.8, dt); ball.rotation.y += spin * dt;
      zoom *= Math.exp(-0.9 * dt); cars.forEach((c, i) => { const g = c; g.userData.x ??= g.position.x; g.userData.z ??= g.position.z; const d = Math.sin(zoom * Math.PI) * 0.35 * (i ? 1 : -1); g.position.x = g.userData.x + Math.cos(g.rotation.y) * d; g.position.z = g.userData.z - Math.sin(g.rotation.y) * d; }); if (zoom > 0.02) busy = now;
      notes.forEach((n, i) => { n.wig *= Math.exp(-1.6 * dt); n.pivot.rotation.z = n.rz + Math.sin(t * 1.2 + i * 1.9) * 0.012 + Math.sin(t * 13 + i) * 0.07 * n.wig; });
    } else fire.quaternion.copy(cam.quaternion);
    glowNow.lerp(glowTo.set(GLOW[blue]), calm ? 1 : 1 - Math.exp(-4 * dt)); wash.color.copy(glowNow); barM.color.copy(glowNow); under.material.color.copy(glowNow).multiplyScalar(0.8);
    // the YouTube player sits exactly on the big screen
    if (!tube.hidden) {
      cam.updateMatrixWorld(); A.set(-MW / 2, MH / 2, 0.056).add(MS).project(cam); B.set(MW / 2, -MH / 2, 0.056).add(MS).project(cam);
      const w = box.clientWidth, h = box.clientHeight; Object.assign(tube.style, { left: `${(A.x + 1) / 2 * w}px`, top: `${(1 - A.y) / 2 * h}px`, width: `${(B.x - A.x) / 2 * w}px`, height: `${(A.y - B.y) / 2 * h}px` });
    }
  }

  /* ---------- loop, only while on screen ---------- */
  let last = 0, id = 0, warm = 0;
  const tick = (now) => {
    id = requestAnimationFrame(tick);
    move(Math.min(0.05, (now - last) / 1000 || 0.016), now); last = now;
    if (warm++ < 3 || now - busy < 2600) gl.shadowMap.needsUpdate = true;
    gl.render(scene, cam);
    if (warm === 2) box.classList.add("ready");
  };
  new IntersectionObserver(([e]) => {
    shown = e.isIntersecting; cancelAnimationFrame(id);
    if (shown) { last = performance.now(); busy = last; id = requestAnimationFrame(tick); if (!calm) video?.play().catch(() => {}); } else video?.pause();
  }).observe(box);
  show();
  return { go: (name) => { if (stage !== "home") { run++; stopTube(); pack = page = null; sel = -1; lidGo = fan = openGo = false; stage = "home"; } go(name); } };
}
