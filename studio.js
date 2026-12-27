// The studio that opens the site: two screens, client diaries, plan packs and a wall of reviews.
import * as T from "three";
import { RoundedBoxGeometry } from "./assets/vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";
import { GLTFLoader } from "./assets/vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./assets/vendor/meshopt_decoder.module.js";
import { Reflector } from "./assets/vendor/Reflector.js";
import { looks, noise, rim, through, flame, caustic, fog, dust, varnish } from "./surfaces.js";

const INK = "#2B2A28", CREAM = "#EFE7D3", MID = "#8b8475", GLOW = ["#ffe2ae", "#4aa8ff"];
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new T.Vector3(x, y, z);

export async function startStudio({ plans, films, reels, diaries, reviews, own, progress, calm, inFrame, book, playReel }) {
  await Promise.all(["700 60px Archivo", "500 30px Archivo", "700 40px Caveat"].map((f) => document.fonts.load(f)));
  const canvas = $("#stage"), box = $("#studio"), lite = innerWidth < 760 || navigator.hardwareConcurrency < 4;
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.5 : 1.8));
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  gl.transmissionResolutionScale = lite ? 0.45 : 0.7;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25;
  const scene = new T.Scene();
  scene.background = new T.Color("#1a1815");
  scene.fog = new T.Fog("#1a1815", 16, 34);
  scene.environment = new T.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.24;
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
  // Scanned walnut, plaster, leather and linen (Poly Haven, CC0). The painted noise stays as a fallback.
  const scan = async (name, repeat, painted) => {
    try {
      const [map, normalMap, roughnessMap] = await Promise.all(["color", "normal", "rough"].map(async (k) => {
        const im = await createImageBitmap(await (await fetch(`assets/room/${name}-${k}.jpg`)).blob(), { imageOrientation: "flipY" });
        const t = new T.Texture(im); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 12; if (k === "color") t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
      }));
      return { map, normalMap, roughnessMap, roughness: 1 };
    } catch { return painted(); }
  };
  const again = (x, repeat) => Object.fromEntries(Object.entries(x).map(([k, v]) => { if (!v.isTexture) return [k, v]; const t = v.clone(); t.repeat.set(...repeat); t.needsUpdate = true; return [k, t]; }));
  const [wood, plaster, hide, cloth] = await Promise.all([scan("walnut", [2.4, 0.8], () => looks.wood(256)), scan("plaster", [6.4, 2.8], () => looks.plaster(256)), scan("leather", [0.62, 0.8], () => looks.leather(256)), scan("linen", [1, 1], () => looks.cloth(256))]);
  // Light from a real room, so metal, glass and varnish have something true to reflect
  try {
    const im = await createImageBitmap(await (await fetch("assets/room/light.jpg")).blob()), c = document.createElement("canvas"); c.width = 512; c.height = 256;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, 512, 256); const px = g.getImageData(0, 0, 512, 256).data, f = new Float32Array(512 * 256 * 4);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) { const a = ((255 - y) * 512 + x) * 4, b = (y * 512 + x) * 4, v = [0, 1, 2].map((k) => (2 ** (px[a + k] / 255 * 8) - 1) / 4), l = v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15; for (let k = 0; k < 3; k++) f[b + k] = l * [1.06, 0.99, 0.88][k] * 0.65 + v[k] * 0.35; f[b + 3] = 1; }
    const t = new T.DataTexture(f, 512, 256, T.RGBAFormat, T.FloatType); t.mapping = T.EquirectangularReflectionMapping; t.needsUpdate = true;
    scene.environment = new T.PMREMGenerator(gl).fromEquirectangular(t).texture; scene.environmentIntensity = 0.42;
  } catch { /* the plain studio light stays */ }
  const cabinet = again(wood, [0.62, 0.2]);
  const topM = new T.MeshStandardMaterial({ ...wood, color: "#cdbfae" }), dark = rim(mat("#191816", 0.42, 0.25), "#ffe2b0", 0.12), metal = mat("#a9a69d", 0.32, 0.85), frontM = new T.MeshStandardMaterial({ ...cabinet, color: "#6f6257" }), knob = mat("#c9b78e", 0.3, 0.8), ivory = mat("#e9e1cd", 0.55), inside = mat("#2a2723", 0.95);

  /* ---------- room ---------- */
  add(scene, new T.PlaneGeometry(34, 15), new T.MeshStandardMaterial({ ...plaster, color: "#a29a8b", normalScale: new T.Vector2(1.3, 1.3) }), 0, 3.4, -2.3, false);
  const floor = add(scene, new T.PlaneGeometry(34, 18), mat("#23201c", 0.85), 0, -3.2, 5, false); floor.rotation.x = -Math.PI / 2;
  const deskTop = block(scene, 11, 0.18, 3.5, topM, 0, -0.09, 0, 0.05);
  for (const s of [-1, 1]) { block(scene, 11, 0.18, 3.5, topM, s * 11.004, -0.09, 0, 0.05); for (let n = 0; n < 2; n++) for (let k = 0; k < 3; k++) { block(scene, 2.84, 0.88, 0.1, frontM, s * (6.62 + n * 3.07), -0.66 - k * 0.95, 1.62, 0.03); block(scene, 0.9, 0.06, 0.08, knob, s * (6.62 + n * 3.07), -0.45 - k * 0.95, 1.7, 0.03); } }
  const wallShade = new T.Mesh(new T.PlaneGeometry(34, 1.3), new T.MeshBasicMaterial({ map: paint(8, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "rgba(8,6,4,0)"); r.addColorStop(1, "rgba(8,6,4,.38)"); g.fillStyle = r; g.fillRect(0, 0, 8, 128); }), transparent: true, depthWrite: false }));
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
  const mac = group(scene, -3.3, 0, 0.32, 0.42), alu = mat("#bdb9ae", 0.34, 0.8);
  block(mac, 1.75, 0.055, 1.18, alu, 0, 0.04, 0, 0.05); block(mac, 0.62, 0.006, 0.4, mat("#a9a59a", 0.3, 0.7), 0, 0.069, 0.33, 0.003);
  const keyG = new RoundedBoxGeometry(0.092, 0.012, 0.072, 1, 0.006), macKeys = new T.InstancedMesh(keyG, mat("#23221f", 0.6), 70), m4 = new T.Matrix4();
  for (let i = 0; i < 70; i++) macKeys.setMatrixAt(i, m4.makeTranslation(((i % 14) - 6.5) * 0.112, 0.072, -0.4 + Math.floor(i / 14) * 0.098));
  mac.add(macKeys);
  const lidG = group(mac, 0, 0.06, -0.58); lidG.rotation.x = -0.28;
  block(lidG, 1.75, 1.14, 0.045, alu, 0, 0.57, 0, 0.04);
  const macM = new T.MeshBasicMaterial({ toneMapped: false }), macFace = add(lidG, new T.PlaneGeometry(1.64, 1.025), macM, 0, 0.575, 0.026, false);
  mac.scale.setScalar(1.16); mark(mac, "mac");
  ao(-3.3, 0.32, 2.8, 2.1);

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
  const weave = again(cloth, [9, 3]), shadeCloth = again(cloth, [5, 1.4]);
  const deskMat = block(scene, 4.7, 0.025, 1.45, mat("#fff", 0.95, 0, { map: matTex, normalMap: weave.normalMap, normalScale: new T.Vector2(0.9, 0.9) }), 0.05, 0.012, 0.82, 0.012);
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
  const LX = -4.75, LZ = -0.85, bulb = V(LX, 1.95, LZ);
  rod(scene, 0.33, 0.36, 0.06, metal, LX, 0.03, LZ); rod(scene, 0.025, 0.025, 1.9, metal, LX, 0.95, LZ);
  const shade = add(scene, new T.CylinderGeometry(0.34, 0.56, 0.72, 48, 1, true), through(mat("#e8d8b4", 0.95, 0, { side: T.DoubleSide, map: shadeCloth.map, normalMap: shadeCloth.normalMap, emissive: "#ffcf8a", emissiveIntensity: 0.24 }), bulb, "#ffc77d", 3.2), LX, 1.98, LZ, false);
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
  const globe = group(scene, 4.72, 0, 0.55), ballM = rim(mat("#fff", 0.42), "#ffe7bd", 0.4, 3);
  rod(globe, 0.3, 0.36, 0.07, dark, 0, 0.035, 0); rod(globe, 0.03, 0.03, 0.3, knob, 0, 0.2, 0);
  const arc = add(globe, new T.TorusGeometry(0.64, 0.02, 12, 60, Math.PI * 1.06), knob, 0, 0.93, 0); arc.rotation.z = -Math.PI / 2 - 0.45;
  const ball = add(globe, new T.SphereGeometry(0.57, 56, 36), ballM, 0, 0.93, 0); ball.rotation.z = -0.41;
  picture("assets/globe.jpg").then((im) => { if (im) { ballM.map = paint(1024, 512, (g) => g.drawImage(im, 0, 0)); ballM.needsUpdate = true; } });
  ball.rotation.order = "ZXY"; mark(globe, "globe"); ao(4.72, 0.55, 0.9, 0.9); globe.scale.setScalar(0.68);

  /* ---------- small computer with toy cars, speakers, pens, plant, books ---------- */
  block(scene, 0.98, 0.42, 0.98, alu, 5.15, 0.22, -0.85, 0.09); ao(5.15, -0.85, 1.5, 1.5);
  for (const i of [0, 1]) block(scene, 0.05, 0.02, 0.01, inside, 4.9 + i * 0.12, 0.14, -0.358, 0.004);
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
  // speakers: drag a knob to change the volume, the little lights show the level
  let volume = 0.7;
  const speakers = [[-5.1, -1.3, 0.22], [4.2, -1.02, -0.2]].map(([x, z, ry]) => {
    const g = group(scene, x, 0, z, ry), ring = mat("#8b8475", 0.35, 0.6), cones = [];
    block(g, 0.74, 1.16, 0.7, topM, 0, 0.58, 0, 0.04); block(g, 0.68, 1.1, 0.03, dark, 0, 0.58, 0.355, 0.03);
    for (const [y, q] of [[0.52, 0.235], [0.93, 0.11]]) {
      const lip = add(g, new T.TorusGeometry(q, 0.022, 14, 48), ring, 0, y, 0.375), c = add(g, new T.SphereGeometry(q * 1.25, 36, 18, 0, Math.PI * 2, 0, 0.92), mat("#2a2723", 0.75, 0, { side: T.DoubleSide }), 0, y, 0.52 - q * 0.1), cap2 = add(g, new T.SphereGeometry(q * 0.36, 24, 16), mat("#4d473e", 0.45), 0, y, 0.33);
      c.rotation.x = -Math.PI / 2; c.position.z = 0.36 + q * 0.75; c.scale.y = -0.6; lip.castShadow = false; cones.push(cap2);
    }
    const knobG = group(g, 0, 0.17, 0.38), cap = rod(knobG, 0.075, 0.082, 0.07, knob, 0, 0, 0.02, 40); cap.rotation.x = Math.PI / 2; block(knobG, 0.012, 0.05, 0.01, dark, 0, 0.042, 0.058, 0.003);
    const leds = Array.from({ length: 11 }, (_, k) => { const a = Math.PI * 1.25 - k * Math.PI * 0.15; return add(g, new T.SphereGeometry(0.011, 10, 8), new T.MeshBasicMaterial({ color: "#3a352d", toneMapped: false }), Math.cos(a) * 0.125, 0.17 + Math.sin(a) * 0.125, 0.378, false); });
    mark(g, "vol"); ao(x, z, 1.15, 1.15);
    return { knobG, leds, cones };
  });
  const slider = $("#volume"), volBox = $("#vol");
  const setVolume = (v) => {
    volume = Math.min(1, Math.max(0, v));
    speakers.forEach((o) => { o.knobG.rotation.z = Math.PI * 0.75 - volume * Math.PI * 1.5; o.leds.forEach((l, k) => l.material.color.set(k / 10 <= volume + 0.01 && volume > 0.01 ? "#fff0c9" : "#3a352d")); });
    if (video) { video.volume = volume; if (sound) video.muted = volume < 0.01; }
    tube.firstChild?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [Math.round(volume * 100)] }), "https://www.youtube.com");
    slider.value = Math.round(volume * 100); volBox.querySelector("b").textContent = `${slider.value}%`;
  };
  slider.addEventListener("input", () => setVolume(slider.value / 100));
  rod(scene, 0.17, 0.15, 0.4, rim(mat("#d9cdb2", 0.45), "#fff", 0.2), -2.45, 0.2, -0.55); ao(-2.45, -0.55, 0.6, 0.6);
  [["#1b1a18", 0.1, 0.16], ["#cbb98f", -0.12, -0.1], ["#7d7666", 0.05, -0.2]].forEach(([c, a, b], i) => { const p = rod(scene, 0.018, 0.018, 0.62, mat(c, 0.5), -2.45 + a * 0.5, 0.42, -0.55 + i * 0.04, 10); p.rotation.z = -a * 1.6; p.rotation.x = b; });
  const mug = group(scene, -1.95, 0, 0.42); rod(mug, 0.17, 0.15, 0.38, rim(mat("#393530", 0.35), "#ffe6bb", 0.35), 0, 0.19, 0); rod(mug, 0.145, 0.145, 0.01, mat("#170e09", 0.15), 0, 0.378, 0); add(mug, new T.TorusGeometry(0.11, 0.026, 12, 30), mat("#393530", 0.35), -0.19, 0.2, 0); ao(-1.95, 0.42, 0.55, 0.55);
  const plank = group(scene, 3.75, 3.32, -1.98); block(plank, 2.5, 0.09, 0.6, topM, 0, 0, 0, 0.02);
  for (const s of [-1, 1]) block(plank, 0.05, 0.3, 0.42, dark, s * 0.95, -0.17, -0.05, 0.01);
  const under2 = add(plank, new T.BoxGeometry(2.2, 0.015, 0.03), barM, 0, -0.052, 0.2, false); under2.userData.act = "light";
  car(4.75, 3.37, -1.9, 0.5, "#cbbb96");
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const model = async (name, x, y, z, height, ry = 0) => {
    try {
      const { scene: o } = await gltf.parseAsync(await (await fetch(`assets/room/${name}.glb`)).arrayBuffer(), "");
      const b = new T.Box3().setFromObject(o), k = height / (b.max.y - b.min.y); o.scale.setScalar(k); o.position.set(x, y - b.min.y * k, z); o.rotation.y = ry;
      o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.raycast = () => {}; if (m.material.map) m.material.map.anisotropy = 8; } }); scene.add(o); busy = performance.now(); return o;
    } catch (e) { console.warn("Room model skipped:", name, e); }
  };
  model("plant", 2.02, 0, -1.2, 1.35, 0.6); ao(2.02, -1.2, 0.9, 0.9);
  model("books", 3.3, 3.365, -1.98, 0.62, Math.PI); model("vase-brass", 4.28, 3.365, -1.98, 0.62, 0.4);
  // headphones resting on the left speaker
  const phones = group(scene, -5.1, 1.16, -1.3, 0.3), band = add(phones, new T.TorusGeometry(0.27, 0.026, 12, 40, Math.PI), dark, 0, 0.16, 0); band.scale.y = 1.15;
  for (const s of [-1, 1]) { const c = rod(phones, 0.13, 0.13, 0.09, dark, s * 0.27, 0.15, 0); c.rotation.z = Math.PI / 2; const p = rod(phones, 0.115, 0.115, 0.06, new T.MeshStandardMaterial({ ...hide, color: "#5b5248" }), s * 0.21, 0.15, 0); p.rotation.z = Math.PI / 2; }

  /* ---------- lights ---------- */
  const key = new T.DirectionalLight("#fff0d8", 1.15); key.position.set(-5.5, 8, 7); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.radius = 7; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6.5, bottom: -5, near: 1, far: 22 }); scene.add(key, key.target);
  const wash = new T.PointLight(GLOW[0], 15, 8, 1.7); wash.position.set(MS.x, 2.85, -1.55); scene.add(wash);
  const face = new T.PointLight("#fff4e0", 4, 5.5, 2); face.position.set(MS.x, 1.5, 0.9); scene.add(face);
  scene.add(new T.HemisphereLight("#ffe9c6", "#6b4f35", 0.5));
  const tallLight = new T.PointLight("#fff4e0", 1.6, 3.6, 2); tallLight.position.set(TS.x + Math.sin(TR) * 0.8, TS.y, TS.z + 0.95); scene.add(tallLight);
  const faceTo = new T.Color("#fff4e0"), tallTo = new T.Color("#fff4e0"), speck = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const lightFrom = (im, to) => { if (!im) return; speck.drawImage(im, 0, 0, 1, 1); const [r, g, b] = speck.getImageData(0, 0, 1, 1).data; to.setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace); const top = Math.max(to.r, to.g, to.b, 0.02); to.multiplyScalar(1 / top).lerp(new T.Color("#fff4e0"), 0.35); };
  const task = new T.PointLight("#fff0d4", 0, 7, 1.8); task.position.set(0, 2.2, 4.4); scene.add(task);
  if (!lite) {
    const moon = new T.SpotLight("#e9efff", 95, 24, 0.3, 0.25, 1.7); moon.position.set(-8.5, 6.4, 6.5); moon.target.position.set(-1.6, 2.6, -2.3); moon.castShadow = true; moon.shadow.mapSize.setScalar(1024); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03;
    moon.map = paint(256, 256, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256); g.filter = "blur(2px)"; g.fillStyle = "#fff"; for (let y = 14; y < 246; y += 23) { g.fillRect(16, y, 104, 13); g.fillRect(136, y, 104, 13); } }); scene.add(moon, moon.target);
  }
  let blue = 0; const glowNow = new T.Color(GLOW[0]), glowTo = new T.Color();

  let shine = null;
  if (!lite) {
    shine = new Reflector(new T.PlaneGeometry(32.8, 3.4), { shader: varnish, textureWidth: 1024, textureHeight: 512, multisample: 0, clipBias: 0.002 });
    shine.rotation.x = -Math.PI / 2; shine.position.y = 0.0035; shine.material.transparent = true; shine.material.depthWrite = false; shine.renderOrder = 2; shine.raycast = () => {}; scene.add(shine);
  }

  /* ---------- what the screens show ---------- */
  let macAt2 = performance.now(), slide = 0, reel = 0, video = null, videoTex = null, sound = false, token = 0;
  const slides = films.map((f) => ({ kind: "film", f }));
  async function drawMain() {
    const s = slides[slide], my = slide, im = s.kind === "film" ? await picture(`assets/clients/talha-reviews/youtube/${s.f[0]}.jpg`) : null;
    if (my !== slide) return;
    lightFrom(im, faceTo);
    mainM.map?.dispose();
    mainM.map = paint(lite ? 1280 : 1920, lite ? 720 : 1080, (g, W) => {
      g.scale(W / 1920, W / 1920);
      if (s.kind === "film") {
        g.fillStyle = "#000"; g.fillRect(0, 0, 1920, 1080); cover(g, im, 0, 0, 1920, 1080);
        const r = g.createLinearGradient(0, 700, 0, 1080); r.addColorStop(0, "rgba(20,18,16,0)"); r.addColorStop(1, "rgba(20,18,16,.94)"); g.fillStyle = r; g.fillRect(0, 700, 1920, 380);
        g.fillStyle = CREAM; g.type(54); g.fillText(s.f[1], 70, 960, 1500); g.type(40, 500, false); g.fillText(`Talha Reviews, ${s.f[2]} views`, 70, 1022);
        g.beginPath(); g.arc(1780, 960, 74, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(1758, 922); g.lineTo(1824, 960); g.lineTo(1758, 998); g.fill();
      }
    });
    mainM.needsUpdate = true;
  }
  // The laptop: one calm screen with the overall progress
  let macT = calm ? 1 : 0;
  const macC = document.createElement("canvas"); macC.width = lite ? 1120 : 1600; macC.height = macC.width / 1.6;
  const mg = macC.getContext("2d"), macTex = new T.CanvasTexture(macC); macTex.colorSpace = T.SRGBColorSpace; macTex.anisotropy = 8; macM.map = macTex;
  mg.type = (size, weight = 700, wide = true) => { mg.font = `${weight} ${size}px Archivo, Arial, sans-serif`; if ("fontStretch" in mg) mg.fontStretch = wide ? "expanded" : "normal"; };
  const months = [], total = progress.curve.reduce((a, c) => a + c[1], 0);
  { let sum = 0; const t0 = +new Date(progress.curve[0][0]), t1 = +new Date(progress.curve.at(-1)[0]); progress.curve.forEach(([d, v]) => { sum += v; months.push([(+new Date(d) - t0) / (t1 - t0), sum / total]); }); }
  const countTo = (n, p) => { const m = String(n).match(/^([\d.]+)([MK+]*)$/); if (!m || p >= 1) return n; return (parseFloat(m[1]) * p).toFixed((m[1].split(".")[1] || "").length) + m[2]; };
  function drawMac(p) {
    const g = mg, e = 1 - (1 - p) ** 3, W = 1600, H = 1000; g.setTransform(macC.width / W, 0, 0, macC.width / W, 0, 0);
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#38342d"); bg.addColorStop(0.5, "#262320"); bg.addColorStop(1, "#191715"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const halo = g.createRadialGradient(1180, 700, 20, 1180, 700, 760); halo.addColorStop(0, "rgba(239,219,170,.24)"); halo.addColorStop(1, "rgba(239,219,170,0)"); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    // the curve fills the lower half, edge to edge
    const X = (u) => u * W, Y = (v) => 905 - v * 430, upTo = e, pts = months.filter((q) => q[0] <= upTo + 0.001);
    if (pts.length > 1) {
      const line = () => { g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1])); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], mx = (X(a[0]) + X(b[0])) / 2; g.bezierCurveTo(mx, Y(a[1]), mx, Y(b[1]), X(b[0]), Y(b[1])); } };
      const end = pts.at(-1), fill = g.createLinearGradient(0, 420, 0, H); fill.addColorStop(0, "rgba(243,230,196,.5)"); fill.addColorStop(1, "rgba(243,230,196,0)");
      line(); g.lineTo(X(end[0]), H); g.lineTo(0, H); g.closePath(); g.fillStyle = fill; g.fill();
      line(); g.strokeStyle = "#FBF1D8"; g.lineWidth = 7; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(255,236,190,.8)"; g.shadowBlur = 26; g.stroke(); g.shadowBlur = 0;
      if (p < 1) { g.fillStyle = "#fff"; g.beginPath(); g.arc(X(end[0]), Y(end[1]), 13, 0, 7); g.fill(); }
    }
    g.fillStyle = "#FBF4E2"; g.type(214); g.fillText(countTo(progress.big[0], e), 84, 290); g.type(44, 500, false); g.fillStyle = "rgba(251,244,226,.72)"; g.fillText(progress.big[1], 96, 362);
    // three small glass tiles
    progress.small.forEach(([n, l], k) => {
      const y = 84 + k * 138, x = 1130; g.save(); g.globalAlpha = Math.min(1, Math.max(0, p * 3 - k * 0.5)); g.beginPath(); g.roundRect(x, y, 386, 116, 30); const gl2 = g.createLinearGradient(x, y, x + 386, y + 116); gl2.addColorStop(0, "rgba(255,250,235,.24)"); gl2.addColorStop(1, "rgba(255,250,235,.07)"); g.fillStyle = gl2; g.fill(); g.strokeStyle = "rgba(255,250,235,.4)"; g.lineWidth = 2; g.stroke();
      g.fillStyle = "#FBF4E2"; g.type(48); g.fillText(n, x + 30, y + 74); g.textAlign = "right"; g.type(29, 500, false); g.fillStyle = "rgba(251,244,226,.75)"; g.fillText(l, x + 358, y + 71); g.textAlign = "left"; g.restore();
    });
    g.fillStyle = "rgba(251,244,226,.72)"; g.type(30, 500, false); g.fillText("July", 40, 966); g.textAlign = "center"; g.fillText("Talha Reviews AI, reel views", W / 2, 966); g.textAlign = "right"; g.fillText("December", W - 40, 966); g.textAlign = "left";
    macTex.needsUpdate = true;
  }
  drawMac(macT);
  async function drawTall(withSound = false) {
    const r = reels[reel], my = ++token;
    sound = withSound;
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); video = null; videoTex?.dispose(); videoTex = null; }
    const im = await picture(r.cover);
    if (my !== token) return;
    lightFrom(im, tallTo);
    tallM.map = paint(720, 1280, (g, w, h) => { g.fillStyle = "#111"; g.fillRect(0, 0, w, h); cover(g, im, 0, 0, w, h); if (r.ig) { g.fillStyle = CREAM; g.beginPath(); g.arc(w / 2, h - 170, 66, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(w / 2 - 20, h - 204); g.lineTo(w / 2 + 40, h - 170); g.lineTo(w / 2 - 20, h - 136); g.fill(); } });
    tallM.needsUpdate = true;
    if (r.ig || (calm && !withSound)) return;
    const v = Object.assign(document.createElement("video"), { muted: !withSound, loop: !withSound, playsInline: true, preload: "auto" });
    video = v;
    const url = withSound ? r.full : r.loop;
    if (withSound && !inFrame) v.src = url;
    else { if (withSound) v.play().catch(() => {}); try { v.src = URL.createObjectURL(await (await fetch(url)).blob()); } catch { return; } }
    if (my !== token) return;
    const first = (fn) => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(fn) : v.addEventListener("playing", fn, { once: true });
    first(() => { if (my !== token) return; videoTex = new T.VideoTexture(v); videoTex.colorSpace = T.SRGBColorSpace; tallM.map = videoTex; tallM.needsUpdate = true; });
    v.volume = volume; v.addEventListener("ended", () => { if (my === token) { drawTall(); show(); } });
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
      if (r.text) { const small = r.text.length > 90; g.hand(small ? 42 : 52); g.lines(r.text, 38, 200, 440, small ? 44 : 56, 7); }
      else if (r.wait) { g.hand(44); g.fillStyle = "rgba(43,42,40,.6)"; g.fillText("review goes here", 38, 202); g.fillStyle = "rgba(43,42,40,.2)"; for (let k = 0; k < 4; k++) g.fillRect(38, 256 + k * 54, 436 - k * 46, 3); }
    }) }), V(MS.x, 2.85, -1.55), GLOW[0], 0.8);
    add(pivot, geo, m, 0, -NW / 2, 0.004); const pin = add(pivot, new T.SphereGeometry(0.035, 16, 12), knob, 0, -0.07, 0.04); pin.castShadow = false;
    mark(pivot, "reviews");
    return { pivot, rz: pivot.rotation.z, wig: 0 };
  });

  /* ---------- diaries: stitched leather, foil, brass corners, a strap, a ribbon and taped photos ---------- */
  const BW = 0.78, BH = 1.02, BD = 0.15;
  const brass = mat("#c4ab74", 0.28, 0.9), edgeM = mat("#fff", 0.9, 0, { map: paint(16, 128, (g) => { g.fillStyle = "#efe5cb"; g.fillRect(0, 0, 16, 128); for (let y = 0; y < 128; y += 4) { g.fillStyle = y % 12 ? "rgba(120,98,58,.24)" : "rgba(120,98,58,.45)"; g.fillRect(0, y, 16, 1.6); } }) });
  const edgeV = mat("#fff", 0.9, 0, { map: paint(128, 16, (g) => { g.fillStyle = "#efe5cb"; g.fillRect(0, 0, 128, 16); for (let x = 0; x < 128; x += 4) { g.fillStyle = x % 12 ? "rgba(120,98,58,.24)" : "rgba(120,98,58,.45)"; g.fillRect(x, 0, 1.6, 16); } }) });
  const cornerS = new T.Shape(); cornerS.moveTo(0, 0); cornerS.lineTo(-0.13, 0); cornerS.quadraticCurveTo(-0.05, -0.05, 0, -0.13); cornerS.closePath();
  const cornerG = new T.ExtrudeGeometry(cornerS, { depth: 0.032, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 }); cornerG.translate(0.004, 0.004, -0.016);
  const tape = (c, x, y, a) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = "rgba(214,196,150,.78)"; c.fillRect(-62, -17, 124, 34); c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(-62, -17, 124, 9); c.restore(); };
  const photo = (c, im, x, y, w, h, a) => { c.save(); c.translate(x, y); c.rotate(a); c.shadowColor = "rgba(50,35,10,.35)"; c.shadowBlur = 18; c.shadowOffsetY = 7; c.fillStyle = "#fffdf6"; c.fillRect(-w / 2 - 14, -h / 2 - 14, w + 28, h + 46); c.shadowColor = "transparent"; cover(c, im, -w / 2, -h / 2, w, h); c.restore(); tape(c, x + Math.sin(a) * h / 2, y - h / 2 - 10, a + 0.08); };
  const sheet = (c, w, h) => {
    c.fillStyle = "#f4ead3"; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 420; k++) { c.fillStyle = `rgba(120,95,50,${Math.random() * 0.05})`; c.fillRect(Math.random() * w, Math.random() * h, Math.random() * 26, 1.4); }
    c.fillStyle = "rgba(96,80,48,.17)"; for (let y = 176; y < h - 40; y += 58) c.fillRect(44, y, w - 88, 2);
    const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.75); v.addColorStop(0, "rgba(120,90,40,0)"); v.addColorStop(1, "rgba(120,90,40,.2)"); c.fillStyle = v; c.fillRect(0, 0, w, h);
  };
  const tick2 = (c, x, y) => { c.strokeStyle = "#5c523c"; c.lineWidth = 4; c.strokeRect(x, y - 27, 30, 30); c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(x + 5, y - 14); c.lineTo(x + 14, y - 3); c.lineTo(x + 36, y - 35); c.stroke(); };
  const books = diaries.map((d, i) => {
    const tint = ["#ffe9b8", "#8d8377", "#e2cfa6", "#6b645c", "#f3dba6"][i % 5], light = i % 2 === 1, foil = light ? "#d9c48c" : "#3a3020";
    const skin = rim(mat(tint, 0.55, 0, { map: hide.map, normalMap: hide.normalMap, normalScale: new T.Vector2(0.9, 0.9), roughnessMap: hide.roughnessMap }), "#ffe9c4", 0.18), g = group(scene), root = group(g);
    const faceM = mat("#fff", 0.5, 0, { transparent: true }), left = mat("#fff", 0.95), right = mat("#fff", 0.95);
    Promise.all([picture(d.face), ...d.shots.map(picture)]).then(([who, ...shots]) => {
      faceM.map = paint(780, 1020, (c, w, h) => {
        c.strokeStyle = foil; c.globalAlpha = 0.8; c.lineWidth = 5; c.beginPath(); c.roundRect(64, 40, w - 104, h - 80, 26); c.stroke(); c.lineWidth = 2; c.beginPath(); c.roundRect(78, 54, w - 132, h - 108, 18); c.stroke();
        c.setLineDash([15, 11]); c.strokeStyle = light ? "rgba(240,225,185,.6)" : "rgba(60,44,20,.55)"; c.lineWidth = 4; c.beginPath(); c.roundRect(48, 22, w - 70, h - 44, 34); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
        c.save(); c.shadowColor = "rgba(20,12,0,.5)"; c.shadowBlur = 14; c.shadowOffsetY = 4; c.fillStyle = "#f3e9d0"; c.beginPath(); c.roundRect(122, 470, w - 220, 318, 14); c.fill(); c.restore(); c.strokeStyle = "rgba(90,70,30,.5)"; c.lineWidth = 3; c.strokeRect(138, 486, w - 252, 286);
        c.save(); c.beginPath(); c.arc(w / 2 + 12, 290, 122, 0, 7); c.clip(); cover(c, who, w / 2 - 110, 168, 244, 244); c.restore(); c.strokeStyle = foil; c.lineWidth = 9; c.beginPath(); c.arc(w / 2 + 12, 290, 126, 0, 7); c.stroke();
        c.fillStyle = INK; c.textAlign = "center"; c.type(d.name.length > 13 ? 50 : 60); c.lines(d.name, w / 2 + 12, d.name.length > 13 ? 566 : 590, w - 280, 60, 2); c.hand(46); c.fillStyle = "#6b5c38"; c.fillText(d.tag, w / 2 + 12, 722, w - 280);
        c.fillStyle = foil; c.type(30, 600, false); c.fillText("Client diary", w / 2 + 12, h - 118);
      }); faceM.needsUpdate = true;
      left.map = paint(1000, 1310, (c, w, h) => {
        sheet(c, w, h); photo(c, who, 236, 262, 262, 262, -0.06);
        c.fillStyle = INK; c.hand(104); c.lines(d.name, 440, 210, 520, 92, 2); c.hand(56); c.fillStyle = "#7a6a45"; c.fillText(d.handle, 444, 390, 510); if (d.since) c.fillText(`since ${d.since}`, 444, 448, 510);
        c.fillStyle = INK; c.hand(62); const y = c.lines(d.did, 70, 570, 860, 68, 4) + 48; c.hand(72); c.fillText("What I do", 70, y); c.fillRect(70, y + 14, 226, 5); c.hand(62);
        d.jobs.forEach((t, k) => { const q = y + 100 + k * 84; tick2(c, 76, q); c.fillStyle = INK; c.fillText(t, 140, q); });
      }); left.needsUpdate = true;
      right.map = paint(1000, 1310, (c, w, h) => {
        sheet(c, w, h); c.fillStyle = INK; c.hand(84); c.fillText("So far", 70, 142); c.fillRect(70, 158, 180, 5);
        d.stats.forEach(([n, t], k) => { const x = 74 + (k % 2) * 450, y = 300 + Math.floor(k / 2) * 208; c.fillStyle = INK; c.type(104); c.fillText(n, x, y, 420); c.hand(54); c.fillStyle = "#6b5c38"; c.fillText(t, x + 3, y + 60, 420); });
        const n = shots.length, big = d.stats.length < 3, sw = big ? 262 : 232, sh = sw * 16 / 9, y0 = h - sh / 2 - (big ? 160 : 118); shots.forEach((im, k) => photo(c, im, w / 2 + (k - (n - 1) / 2) * (sw + 50), y0 + (k % 2 ? 18 : -6), sw, sh, [-0.05, 0.035, -0.025][k]));
      }); right.needsUpdate = true;
    });
    block(root, BW, BH, 0.026, skin, BW / 2, 0, -BD / 2, 0.012); block(root, 0.036, BH, BD + 0.02, skin, 0.002, 0, 0, 0.016);
    for (const y of [-0.36, -0.13, 0.13, 0.36]) block(root, 0.05, 0.032, BD + 0.034, skin, -0.004, y, 0, 0.012);
    const paper = add(root, new T.BoxGeometry(BW - 0.05, BH - 0.06, BD - 0.034), [edgeV, ivory, edgeM, edgeM, right, ivory], BW / 2 - 0.005, 0, 0); paper.castShadow = false;
    const lid = group(root, 0, 0, BD / 2); block(lid, BW, BH, 0.026, skin, BW / 2, 0, 0, 0.012);
    const front = new T.Mesh(new T.PlaneGeometry(BW, BH), faceM); front.position.set(BW / 2, 0, 0.0142); lid.add(front);
    const inner = new T.Mesh(new T.PlaneGeometry(BW - 0.05, BH - 0.06), left); inner.position.set(BW / 2, 0, -0.0142); inner.rotation.y = Math.PI; lid.add(inner);
    for (const q of [1, -1]) { const m = add(lid, cornerG, brass, BW, q * BH / 2, 0); m.scale.y = q; }
    const strap = block(lid, 0.034, BH + 0.012, 0.012, dark, BW - 0.14, 0, 0.018, 0.005); block(lid, 0.075, 0.1, 0.02, brass, BW - 0.14, -0.02, 0.022, 0.008); strap.receiveShadow = true;
    const rib = add(root, new T.PlaneGeometry(0.045, 0.26, 1, 6), mat(light ? "#cbb67c" : "#4a3f2c", 0.7, 0, { side: T.DoubleSide }), BW * 0.62, -BH / 2 - 0.09, 0.02); { const p = rib.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getY(k) + 0.13) * 11) * 0.018); }
    mark(g, `diary:${i}`);
    return { d, g, root, lid, k: 0, open: 0, up: 0, x: ((i % 3) - 1) * 0.86 + (i > 2 ? 0.43 : 0), z: i > 2 ? 0.98 : -0.12 };
  });

  /* ---------- plan packs ---------- */
  const PW = 1.08, PH = 1.52, PD = 0.4, CUT = 1.06, TK = 0.024;
  // Liquid glass: thick, clear, bends the room behind it and catches a bright edge
  const liquid = (color, roughness) => rim(new T.MeshPhysicalMaterial({ color, roughness, metalness: 0, transmission: 1, thickness: 0.32, ior: 1.36, dispersion: lite ? 0 : 1.6, attenuationColor: new T.Color(color), attenuationDistance: 4, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7, specularIntensity: 1 }), "#fff3d8", 0.75, 2.6);
  const packs = Object.entries(plans).map(([id, set], n) => {
    const glass = liquid(n === 0 ? "#fffaf0" : "#b9b0a0", n === 0 ? 0.04 : 0.09), fg = CREAM;
    const root = group(scene), LH = PH - CUT;
    block(root, PW, CUT - 0.012, PD, glass, 0, CUT / 2, 0, 0.085);
    const lid = group(root, 0, CUT, -PD / 2); block(lid, PW, LH, PD, glass, 0, LH / 2, PD / 2, 0.085);
    root.traverse((o) => { o.castShadow = o.isMesh; });
    const print = (parent, w, h, y, z, draw) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: paint(864, Math.round(864 * h / w), draw) })); o.position.set(0, y, z); o.renderOrder = 8; parent.add(o); };
    print(root, PW, CUT, CUT / 2, PD / 2 + 0.004, (g, w, h) => { const d = g.createLinearGradient(0, h * 0.35, 0, h); d.addColorStop(0, "rgba(22,19,15,0)"); d.addColorStop(1, "rgba(22,19,15,.62)"); g.fillStyle = d; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 60); g.fill(); g.fillStyle = fg; g.type(104); g.fillText(set.pack, 70, h - 170, w - 140); g.type(46, 500, false); g.fillText("3 plan cards inside", 74, h - 92); });
    print(lid, PW, LH, LH / 2, PD + 0.004, (g) => { logo(g, 62, 66, 176, INK, CREAM); });
    mark(root, `pack:${id}`);
    const cards = set.cards.map((c, i) => {
      const glass = liquid(i === 1 ? "#fff8e8" : "#d6cdb9", 0.14), cf = "#FFF9EA";
      const mesh = new T.Mesh(new RoundedBoxGeometry(0.98, 1.4, 0.075, 5, 0.036), glass);
      const text = new T.Mesh(new T.PlaneGeometry(0.98, 1.4), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: paint(840, 1200, (g, w, h) => {
        const d = g.createLinearGradient(0, 0, w * 0.5, h); d.addColorStop(0, `rgba(26,23,19,${i === 1 ? 0.42 : 0.6})`); d.addColorStop(1, `rgba(26,23,19,${i === 1 ? 0.66 : 0.78})`);
        g.fillStyle = d; g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 52); g.fill();
        const e = g.createLinearGradient(0, 0, w, h); e.addColorStop(0, "rgba(255,250,235,.95)"); e.addColorStop(0.35, "rgba(255,250,235,.12)"); e.addColorStop(0.7, "rgba(255,250,235,.08)"); e.addColorStop(1, "rgba(255,250,235,.7)");
        g.strokeStyle = e; g.lineWidth = 4; g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 52); g.stroke();
        g.fillStyle = cf; g.type(76); g.fillText(c.name, 66, 152, w - 270); g.type(148); g.fillText(c.price, 60, 328, w - 120); g.type(38, 600, false); g.fillText(`a month, ${c.per}`, 66, 394, w - 132);
        c.items.forEach((t, j) => { const y = 494 + j * 100; g.globalAlpha = 0.28; g.fillRect(66, y - 58, w - 132, 2); g.globalAlpha = 1; g.type(42, 500, false); g.fillText(t, 66, y + 6, w - 132); }); logo(g, w - 184, 62, 112, INK, CREAM);
      }) })); text.position.z = 0.0395; text.renderOrder = 8; mesh.add(text);
      mark(mesh, `card:${i}`); mesh.renderOrder = 7; scene.add(mesh);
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
      home: ["Video editing\nfor AI channels", "", [["YouTube", "screen", 1], ["Reels", "reels"], ["Progress", "mac"], ["Client diaries", "diaries"], ...(notes.length ? [[own ? "Notes" : "Reviews", "reviews"]] : []), ["Plans", "plans"]], ""],
      screen: ["", "", [[inFrame ? "Play this video" : "Play with sound", "play", 1]], "Back to the studio"],
      mac: ["", "", [["See the plans", "toplans", 1]], "Back to the studio"],
      reels: ["", `${r.who}: ${r.title}`, r.ig ? [["Play this reel", "sound", 1]] : [[sound ? "Stop" : "Play with sound", "sound", 1]], "Back to the studio"],
      reviews: [own ? "My notes on clients" : "What clients say", "", [], "Back to the studio"],
      diaries: ["Pick a client diary", "", books.map((b, i) => [b.d.name, `diary:${i}`]), "Close the drawer"],
      diary: ["", "", page && reels.some((x) => x.slug === page.d.slug) ? [["Watch their reels", "theirs", 1]] : [], "Put the diary back"],
      plans: ["Pick a pack", "", packs.map((p) => [p.set.pack, `pack:${p.id}`]), "Close the drawer"],
      pack: [pack?.set.note, "", names.map((n, i) => [n, `card:${i}`]), "Put the pack back"],
      card: [sel >= 0 ? `${names[sel]}, good choice` : "", "", [[`Book ${names[sel]}`, "book", 1]], "See the other cards"],
    }[stage];
    const had = keys.contains(document.activeElement) || document.activeElement === back;
    say.textContent = view[0] || ""; tell.textContent = view[1] || ""; keys.replaceChildren(...view[2].map((b) => button(...b)));
    back.hidden = !view[3]; back.textContent = view[3]; sides.hidden = !["screen", "reels"].includes(stage); volBox.hidden = !((stage === "reels" && !r.ig) || (stage === "screen" && !inFrame)); box.dataset.at = stage;
    if (had) keys.querySelector("button")?.focus({ preventScroll: true });
    busy = performance.now();
  }
  const stopTube = () => { tube.replaceChildren(); tube.hidden = true; };
  const filmPic = (i) => `assets/clients/talha-reviews/youtube/${slides[i].f[0]}.jpg`;
  const playTube = (muted) => {
    const f = slides[slide].f;
    const i = Object.assign(document.createElement("iframe"), { src: `https://www.youtube.com/embed/${f[0]}?autoplay=1&mute=${muted ? 1 : 0}&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`, title: f[1], allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", referrerPolicy: "strict-origin-when-cross-origin" });
    tube.replaceChildren(i); tube.hidden = false; tube.classList.toggle("quiet", muted); i.addEventListener("load", () => { if (!muted) for (const t of [300, 1200, 2500]) setTimeout(() => setVolume(volume), t); });
  };
  // On the real site the film starts silently once the camera has settled on the big screen
  const preview = () => { if (!inFrame && !calm) { run++; later(1300, () => { if (stage === "screen") playTube(true); }); } };
  const turn = (d) => {
    if (stage === "screen") { stopTube(); slide = (slide + d + slides.length) % slides.length; drawMain(); picture(filmPic((slide + d + slides.length) % slides.length)); preview(); }
    if (stage === "reels") { reel = (reel + d + reels.length) % reels.length; drawTall(); }
    show();
  };
  function go(name) {
    const [what, arg] = name.split(":");
    if (what === "light") { blue = 1 - blue; document.documentElement.dataset.light = blue ? "cool" : "warm"; return; }
    if (what === "globe" || what === "vol") return;
    if (what === "car") { zoom = 1; return; }
    if (what === "play") {
      const f = slides[slide].f;
      if (inFrame) { const a = Object.assign(document.createElement("a"), { href: `https://www.youtube.com/watch?v=${f[0]}`, target: "_blank", rel: "noopener" }); a.click(); return; }
      run++; playTube(false); return;
    }
    if (what === "toplans") { stage = "plans"; show(); return; }
    if (what === "sound") { const r = reels[reel]; if (r.ig) playReel(r.ig, r.title); else { drawTall(!sound); } show(); return; }
    if (what === "book") { if (sel >= 0) book(pack.set.cards[sel].name); return; }
    if (what === "theirs") { const i = reels.findIndex((x) => x.slug === page.d.slug); run++; openGo = false; page = null; reel = i; stage = "reels"; drawTall(); show(); return; }
    if (what === "screen") { if (stage === "screen") return go("play"); if (stage !== "home") return; stage = "screen"; preview(); }
    else if (what === "mac") { if (stage !== "home") return; stage = "mac"; if (!calm) macT = 0; }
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
  const targets = { home: () => scene.children, screen: () => [main], mac: () => [mac], reels: () => [tall, ...scene.children.filter((o) => o.isGroup && o !== main)], diaries: () => books.map((b) => b.g), plans: () => packs.map((p) => p.root), pack: () => pack ? pack.cards.map((c) => c.mesh) : [], card: () => pack ? pack.cards.map((c) => c.mesh) : [], reviews: () => notes.map((n) => n.pivot), diary: () => [] };
  const pickAt = (e) => {
    const r = canvas.getBoundingClientRect(); at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(at, cam);
    return ray.intersectObjects(targets[stage](), true).find((h) => !h.object.isPoints && h.object.renderOrder !== 1 && h.object.renderOrder !== 4 && h.object.renderOrder !== 5)?.object.userData.act || "";
  };
  let grab = null, tip = 0, twist = null;
  canvas.addEventListener("pointermove", (e) => {
    if (twist) { setVolume(volume + (e.clientX - twist.x - e.clientY + twist.y) * 0.006); twist = { x: e.clientX, y: e.clientY }; return; }
    if (grab) { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; ball.rotation.y += dx * 0.011; tip = Math.max(-0.7, Math.min(0.7, tip + dy * 0.006)); spin = dx * 0.5; grab = { x: e.clientX, y: e.clientY }; return; }
    const was = hover; hover = pickAt(e); canvas.style.cursor = hover === "globe" ? "grab" : hover === "vol" ? "ew-resize" : hover ? "pointer" : "";
    if (was !== hover) busy = performance.now();
    if (hover === "reviews") notes.forEach((n) => { if (was !== "reviews") n.wig = 1; });
  });
  canvas.addEventListener("pointerleave", () => { hover = ""; at.set(0, 0); });
  canvas.addEventListener("pointerdown", (e) => { startX = e.clientX; const on = pickAt(e); if (on === "vol") { twist = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } if (on === "globe") { grab = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; } });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { grab = twist = null; canvas.style.cursor = ""; });
  canvas.addEventListener("click", (e) => {
    const dx = startX === null ? 0 : e.clientX - startX; startX = null;
    if (Math.abs(dx) > 40 && !sides.hidden) return turn(dx < 0 ? 1 : -1);
    const a = pickAt(e); if (a) go(a === `card:${sel}` && stage === "card" ? "book" : a);
  });

  /* ---------- camera ---------- */
  const eye = V(0, 0, 0), look = V(0, 0, 0), wantEye = V(0, 0, 0), wantLook = V(0, 0, 0), SHOW = V(0, 1.3, 4.9);
  let aspect = 1;
  scene.updateMatrixWorld(true);
  const macTo = macFace.getWorldDirection(V(0, 0, 0)), macAt = macFace.getWorldPosition(V(0, 0, 0)); macAt.y -= 0.12;
  const frame = () => {
    const s = aspect < 1;
    const [c, d, w, h] = {
      home: [V(s ? -0.25 : -0.1, s ? 1.35 : 1.78, 0), V(0, 0.12, 1), s ? 4.9 : 10.6, s ? 6.6 : 6.8],
      screen: [V(MS.x, MS.y - (s ? 0.1 : 0.2), MS.z), V(0, 0, 1), s ? 4.55 : 4.9, s ? 4.4 : 4],
      mac: [macAt, macTo, s ? 2.05 : 2.6, s ? 2.6 : 2.15],
      reels: [V(TS.x + (s ? 0 : 0.42), TS.y - 0.58, TS.z), V(Math.sin(TR) * 0.55, 0.03, Math.cos(TR)), s ? 1.9 : 3.6, 4.5],
      reviews: [V(-3.5, 3.4, -2.2), V(0.12, 0.02, 1), s ? 2.7 : 4, s ? 4.2 : 3],
      diaries: [V(-3.55, -0.5, 2.55), V(0, 1.55, 1), s ? 3.1 : 4.4, 3.4],
      plans: [V(0, -0.5, 2.6), V(0, 1.5, 1), s ? 3.9 : 4.8, 3.4],
      diary: [SHOW, V(0, 0, 1), s ? 2.06 : 2.7, s ? 3.1 : 2.12],
    }[stage] || [SHOW, V(0, 0.02, 1), s ? 2.5 : 4.2, s ? 4 : 3.5];
    const tan = Math.tan(cam.fov * Math.PI / 360);
    wantLook.copy(c); wantEye.copy(d).normalize().multiplyScalar(Math.max(h / 2 / tan, w / 2 / (tan * aspect))).add(c);
  };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; gl.setSize(w, h, false); aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix(); busy = performance.now(); };
  new ResizeObserver(size).observe(box); size(); frame(); look.copy(wantLook); eye.copy(wantEye); if (!calm) { eye.z += 3.4; eye.y += 1.4; }

  /* ---------- motion ---------- */
  const damp = (a, b, rate, dt) => calm ? b : a + (b - a) * (1 - Math.exp(-rate * dt)), ease = (x) => x * x * (3 - 2 * x);
  const flat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), up = new T.Quaternion(), A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), qb = new T.Quaternion(), eu = new T.Euler();
  let pullP = 0, pullD = 0, shownAt = performance.now();
  function move(dt, now) {
    const t = now / 1000, s = aspect < 1;
    frame();
    for (const k of ["x", "y", "z"]) { eye[k] = damp(eye[k], wantEye[k], 2.9, dt); look[k] = damp(look[k], wantLook[k], 2.9, dt); }
    const sway = Math.abs(at.x) > 1 || calm || stage === "screen" || stage === "mac" ? 0 : stage === "home" ? 1 : 0.4;
    drift.x = damp(drift.x, at.x * 0.13 * sway, 2, dt); drift.y = damp(drift.y, at.y * 0.06 * sway, 2, dt);
    cam.position.copy(eye).add(drift); if (!calm && stage === "home") cam.position.x += Math.sin(t * 0.25) * 0.04;
    cam.lookAt(look);

    const showing = ["pack", "card", "diary"].includes(stage);
    pullP = damp(pullP, ["plans", "pack", "card"].includes(stage) ? 1.95 : stage === "home" && hover === "plans" ? 0.07 : 0, 4, dt); planTray.position.z = pullP;
    pullD = damp(pullD, ["diaries", "diary"].includes(stage) ? 2.1 : stage === "home" && hover === "diaries" ? 0.07 : 0, 4, dt); diaryTray.position.z = pullD;
    veil.material.opacity = damp(veil.material.opacity, showing ? 0.74 : 0, 3.5, dt); veil.visible = veil.material.opacity > 0.01;

    task.intensity = damp(task.intensity, stage === "plans" || stage === "diaries" ? 13 : stage === "diary" ? 5 : 0, 4, dt); task.position.x = stage === "diaries" ? -3.2 : 0;
    for (const b of books) {
      const mine = b === page; b.k = damp(b.k, mine && stage === "diary" ? 1 : 0, 3.4, dt); b.open = damp(b.open, mine && openGo ? 1 : 0, 3.6, dt); b.up = damp(b.up, stage === "diaries" && hover === `diary:${books.indexOf(b)}` ? 0.06 : 0, 7, dt);
      const k = ease(Math.min(1, b.k)), o = ease(Math.min(1, b.open));
      b.g.visible = pullD > 0.02 || b.k > 0.01;
      A.set(-3.55 + b.x, -0.9 + b.up, b.z + pullD); C.copy(SHOW); C.y += 0.02 + (calm ? 0 : Math.sin(t * 1.1) * 0.012);
      b.g.position.lerpVectors(A, C, k); b.g.position.y += Math.sin(k * Math.PI) * 0.6;
      b.g.quaternion.slerpQuaternions(flat, up, k);
      b.g.scale.setScalar(1 + k * 0.24);
      b.root.position.x = -BW / 2 * (1 - o); b.lid.rotation.y = -o * 3.08;
    }
    for (const p of packs) {
      const mine = p === pack; p.k = damp(p.k, mine ? 1 : 0, 3.6, dt); p.open = damp(p.open, mine && lidGo ? 1 : 0, 5, dt); p.up = damp(p.up, stage === "plans" && hover === `pack:${p.id}` ? 0.06 : 0, 7, dt);
      const k = ease(Math.min(1, p.k)); p.root.visible = pullP > 0.02 || p.k > 0.01;
      A.set(p.x, -0.95 + PD / 2 + p.up, 1.12 + pullP); B.copy(SHOW).add(C.set(0, fan && mine ? (s ? -2.05 : -1.95) : -0.76, -0.2)); p.drop = p.drop ? p.drop.lerp(B, calm ? 1 : 1 - Math.exp(-4 * dt)) : B.clone();
      p.root.position.lerpVectors(A, p.drop, k); p.root.position.y += Math.sin(k * Math.PI) * 0.7; p.root.quaternion.slerpQuaternions(flat, up, k);
      p.lid.rotation.x = -p.open * 2.15; p.root.updateMatrixWorld();
      p.cards.forEach((c, i) => {
        const goal = mine && fan ? 1 : 0; c.t = damp(c.t, goal, goal ? 3.4 - i * 0.35 : 6, dt); c.mesh.material.transmission = goal || c.t > 0.02 ? Math.min(1, c.t * 1.6) : 0; c.mesh.visible = p.root.visible && (p.k > 0.004 || c.t > 0.01 || stage === "plans");
        const zin = (1 - i) * 0.1; A.set((i - 1) * 0.07, 0.62 + (i - 1) * 0.05, zin); p.root.localToWorld(A); B.set(0, 1.85, zin); p.root.localToWorld(B);
        const o = i - 1, gap = s ? 0.56 : 1.24; let goalS, tilt;
        if (sel === i) { C.set(0, s ? 0.3 : 0.16, 0.75); goalS = s ? 1.32 : 1.22; tilt = 0; }
        else if (sel >= 0) { const q = o === 0 ? (sel === 0 ? 1 : -1) : o; C.set(q * (s ? 0.95 : 1.62), 0.12, -0.35 - Math.abs(o) * 0.05); goalS = 0.92; tilt = -q * 0.1; }
        else { C.set(o * gap, 0.2 - Math.abs(o) * (s ? 0.09 : 0.05) + (hover === `card:${i}` ? 0.045 : 0), s ? -Math.abs(o) * 0.1 : 0); goalS = s ? 1.12 : 1.14; tilt = -o * (s ? 0.13 : 0.045); }
        c.pos.lerp(C, calm ? 1 : 1 - Math.exp(-6 * dt)); c.scale = damp(c.scale, goalS, 6, dt); c.tilt = damp(c.tilt, tilt, 6, dt);
        C.copy(SHOW).add(c.pos); if (!calm) C.y += Math.sin(t * 0.9 + i * 1.7) * 0.014;
        const fly = ease(Math.max(0, (c.t - 0.45) / 0.55)); A.lerp(B, ease(Math.min(1, c.t / 0.45))); c.mesh.position.lerpVectors(A, C, fly);
        qb.setFromEuler(eu.set(-at.y * 0.035 * (Math.abs(at.y) > 1 || calm ? 0 : 1), (Math.abs(at.x) > 1 || calm ? 0 : at.x * 0.06) + Math.sin(fly * Math.PI) * 0.9, c.tilt)); c.mesh.quaternion.slerpQuaternions(p.root.quaternion, qb, fly);
        c.mesh.scale.setScalar(0.7 + (c.scale - 0.7) * fly);
      });
    }
    if (shine) shine.visible = ["home", "screen", "reels", "mac"].includes(stage);
    if (!calm && stage === "home" && now - shownAt > 5200) { shownAt = now; slide = (slide + 1) % slides.length; drawMain(); picture(filmPic((slide + 1) % slides.length)); }
    if (!calm && macT < 1) { macT = Math.min(1, macT + dt / 2.2); drawMac(macT); }
    if (!calm) speakers.forEach((o) => o.cones.forEach((c, k) => { c.scale.z = 1 + (sound || (!tube.hidden && !tube.classList.contains("quiet")) ? Math.sin(t * (k ? 61 : 37)) * 0.16 * volume : 0); }));
    // the living bits
    if (!calm) {
      moving.forEach((m) => { m.uniforms.t.value = t; });
      fire.quaternion.copy(cam.quaternion); candle.intensity = 1.1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 23.7) * 0.07;
      if (!grab) { spin = damp(spin, 0.12, 1.1, dt); ball.rotation.y += spin * dt; } ball.rotation.x = damp(ball.rotation.x, tip, 9, dt);
      zoom *= Math.exp(-0.9 * dt); cars.forEach((c, i) => { const g = c; g.userData.x ??= g.position.x; g.userData.z ??= g.position.z; const d = Math.sin(zoom * Math.PI) * 0.35 * (i ? 1 : -1); g.position.x = g.userData.x + Math.cos(g.rotation.y) * d; g.position.z = g.userData.z - Math.sin(g.rotation.y) * d; }); if (zoom > 0.02) busy = now;
      notes.forEach((n, i) => { n.wig *= Math.exp(-1.6 * dt); n.pivot.rotation.z = n.rz + Math.sin(t * 0.9 + i * 1.9) * 0.006; });
    } else fire.quaternion.copy(cam.quaternion);
    glowNow.lerp(glowTo.set(GLOW[blue]), calm ? 1 : 1 - Math.exp(-4 * dt)); wash.color.copy(glowNow); face.color.lerp(faceTo, calm ? 1 : 1 - Math.exp(-2.5 * dt)); tallLight.color.lerp(tallTo, calm ? 1 : 1 - Math.exp(-2.5 * dt)); barM.color.copy(glowNow); under.material.color.copy(glowNow).multiplyScalar(0.8);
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
  setVolume(volume); show();
  return { go: (name) => { if (stage !== "home") { run++; stopTube(); pack = page = null; sel = -1; lidGo = fan = openGo = false; stage = "home"; } go(name); } };
}
