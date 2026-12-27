// The studio that opens the site: two screens, client diaries, plan packs and a wall of reviews.
import * as T from "three";
import { RoundedBoxGeometry } from "./assets/vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";
import { GLTFLoader } from "./assets/vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./assets/vendor/meshopt_decoder.module.js";
import { Reflector } from "./assets/vendor/Reflector.js";
import { makeMascot } from "./mascot.js";
import { dashboard } from "./dashboard.js";
import { looks, noise, rim, through, flame, fog, dust, varnish } from "./surfaces.js";

const INK = "#2B2A28", CREAM = "#EFE7D3", MID = "#8b8475", GLOW = ["#ffe2ae", "#4aa8ff"];
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new T.Vector3(x, y, z);

export async function startStudio({ plans, films, reels, diaries, reviews, own, progress, calm, inFrame, book, playReel }) {
  await Promise.all(["700 60px Archivo", "500 30px Archivo", "700 40px Caveat"].map((f) => document.fonts.load(f)));
  const canvas = $("#stage"), box = $("#studio"), touch = matchMedia("(pointer: coarse)").matches, lite = touch || innerWidth < 760 || navigator.hardwareConcurrency < 4;
  let stage = "home", busy = 0, built = () => {}; const ended = new Promise((r) => { built = r; });
  // phones get a breath between jobs while the room is built, so the page never freezes
  const breathe = () => lite && !calm ? new Promise((r) => setTimeout(r, 12)) : null;
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const sharp = () => Math.min(devicePixelRatio, lite ? 1.5 : 1.8, Math.sqrt((lite ? 0.8e6 : 2.9e6) / Math.max(1, box.clientWidth * box.clientHeight)));
  let slower = 1, ratio = sharp();
  gl.setPixelRatio(ratio);
  canvas.addEventListener("webglcontextlost", () => { box.classList.remove("ready"); box.classList.add("plain"); });
  gl.debug.checkShaderErrors = false; // asking for the log after every shader makes the browser wait
  gl.shadowMap.enabled = true; gl.shadowMap.type = lite ? T.PCFShadowMap : T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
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
  // Joins parts that never move and share a material into one mesh, so the graphics card gets far fewer orders per frame.
  // The original parts stay on layer 2: not drawn, but still what a click lands on.
  const inv = new T.Matrix4();
  const likeness = (m) => { if (Object.hasOwn(m, "onBeforeCompile") || Object.values(m).some((v) => v?.isTexture) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m.uuid; return [m.color.getHex(), m.roughness, m.metalness, m.side, m.emissive.getHex(), m.emissiveIntensity, m.envMapIntensity, m.vertexColors, m.flatShading].join(); };
  const bake = (home, roots, keep = []) => {
    home.updateWorldMatrix(true, true); inv.copy(home.matrixWorld).invert();
    const sets = new Map();
    const visit = (o) => {
      if (keep.includes(o) || !o.visible) return;
      if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && (o.material === aoM || (o.material.isMeshStandardMaterial && !o.material.transparent && !o.material.transmission))) {
        const g = o.geometry.attributes, k = [likeness(o.material), o.castShadow, o.receiveShadow, o.renderOrder, !!g.uv, g.color?.itemSize || 0].join("|");
        if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o);
      }
      o.children.forEach(visit);
    };
    roots.forEach((r) => { r.updateWorldMatrix(true, true); visit(r); });
    for (const list of sets.values()) {
      if (list.length < 2) continue;
      const names = ["position", "normal", ...(list[0].geometry.attributes.uv ? ["uv"] : []), ...(list[0].geometry.attributes.color ? ["color"] : [])];
      let n = 0, c = 0; for (const o of list) { n += o.geometry.attributes.position.count; c += o.geometry.index?.count ?? o.geometry.attributes.position.count; }
      const out = new T.BufferGeometry(), index = new Uint32Array(c), p = new T.Vector3(), nm = new T.Matrix3(), rel = new T.Matrix4(); let v0 = 0, i0 = 0;
      for (const a of names) out.setAttribute(a, new T.BufferAttribute(new Float32Array(n * list[0].geometry.attributes[a].itemSize), list[0].geometry.attributes[a].itemSize));
      for (const o of list) {
        const g = o.geometry, at = g.attributes, cnt = at.position.count; rel.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(rel);
        for (let k = 0; k < cnt; k++) {
          p.fromBufferAttribute(at.position, k).applyMatrix4(rel); out.attributes.position.setXYZ(v0 + k, p.x, p.y, p.z);
          p.fromBufferAttribute(at.normal, k).applyMatrix3(nm).normalize(); out.attributes.normal.setXYZ(v0 + k, p.x, p.y, p.z);
          for (const a of names.slice(2)) for (let j = 0; j < at[a].itemSize; j++) out.attributes[a].setComponent(v0 + k, j, at[a].getComponent(k, j));
        }
        const ix = g.index, m = ix ? ix.count : cnt; for (let k = 0; k < m; k++) index[i0 + k] = v0 + (ix ? ix.getX(k) : k);
        v0 += cnt; i0 += m; o.layers.set(2);
      }
      out.setIndex(new T.BufferAttribute(index, 1));
      const j = new T.Mesh(out, list[0].material); j.castShadow = list[0].castShadow; j.receiveShadow = list[0].receiveShadow; j.renderOrder = list[0].renderOrder; j.raycast = () => {}; home.add(j);
    }
  };
  const mark = (o, act) => { o.traverse((c) => { c.userData.act = act; }); return o; };
  const paint = (w, h, draw) => {
    const c = document.createElement("canvas"), q = lite && w > 256 ? 0.7 : 1; c.width = Math.round(w * q); c.height = Math.round(h * q);
    const g = c.getContext("2d"); if (q < 1) g.scale(c.width / w, c.height / h);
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
  const picture = (url) => { if (!pics.has(url)) pics.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).then((b) => createImageBitmap(b)).then((im) => { setTimeout(() => { busy = performance.now(); }, 60); return im; }).catch(() => null)); return pics.get(url); };
  const cover = (g, im, x, y, w, h) => { if (!im) return; const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); };
  // Ambient occlusion: a soft dark patch where things meet
  const soft = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, "rgba(8,6,4,.85)"); r.addColorStop(0.55, "rgba(8,6,4,.38)"); r.addColorStop(1, "rgba(8,6,4,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const aoM = new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, toneMapped: false });
  const ao = (x, z, w, d, y = 0.004, parent = scene) => { const o = new T.Mesh(new T.PlaneGeometry(w, d), aoM); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.renderOrder = 1; parent.add(o); return o; };

  /* ---------- surfaces ---------- */
  // Scanned walnut, plaster, leather and linen (Poly Haven, CC0). The painted noise stays as a fallback.
  const scan = async (name, repeat, painted) => {
    try {
      const light = lite && ["walnut", "plaster"].includes(name); // the big plain surfaces: on a phone the fine grain cannot be seen
      const [map, normalMap, roughnessMap] = await Promise.all((light ? ["color"] : ["color", "normal", "rough"]).map(async (k) => {
        const im = await createImageBitmap(await (await fetch(`assets/room/${name}-${k}.jpg`)).blob(), { imageOrientation: "flipY", ...(lite ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: "high" } : {}) });
        const t = new T.Texture(im); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 12; if (k === "color") t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
      }));
      return light ? { map, roughness: name === "walnut" ? 0.58 : 0.92 } : { map, normalMap, roughnessMap, roughness: 1 };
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
  add(scene, new T.PlaneGeometry(34, 15), new T.MeshStandardMaterial({ ...plaster, color: "#4a443b", normalScale: new T.Vector2(1.3, 1.3) }), 0, 3.4, -2.3, false);
  {
    const slatM = again(wood, [0.08, 2.2]), n = lite ? 118 : 160, pitch = lite ? 0.2 : 0.17, slats = new T.InstancedMesh(new RoundedBoxGeometry(0.112, 8.4, 0.075, 2, 0.012), new T.MeshStandardMaterial({ ...slatM, color: "#a48d74" }), n), m = new T.Matrix4(), c = new T.Color();
    for (let k = 0; k < n; k++) { slats.setMatrixAt(k, m.makeTranslation((k - (n - 1) / 2) * pitch, 3.9, -2.262)); slats.setColorAt(k, c.setScalar(0.82 + ((k * 37) % 11) / 11 * 0.34)); }
    slats.receiveShadow = true; slats.castShadow = !lite; slats.raycast = () => {}; scene.add(slats);
  }
  const floor = add(scene, new T.PlaneGeometry(34, 18), mat("#23201c", 0.85), 0, -3.2, 5, false); floor.rotation.x = -Math.PI / 2;
  const deskTop = block(scene, 11, 0.18, 3.5, topM, 0, -0.09, 0, 0.05);
  for (const s of [-1, 1]) { block(scene, 11, 0.18, 3.5, topM, s * 11.004, -0.09, 0, 0.05); for (let n = 0; n < 2; n++) for (let k = 0; k < 3; k++) { block(scene, 2.84, 0.88, 0.1, frontM, s * (6.62 + n * 3.07), -0.66 - k * 0.95, 1.62, 0.03); block(scene, 0.9, 0.06, 0.08, knob, s * (6.62 + n * 3.07), -0.45 - k * 0.95, 1.7, 0.03); } }
  const wallShade = new T.Mesh(new T.PlaneGeometry(34, 1.3), new T.MeshBasicMaterial({ map: paint(8, 128, (g) => { const r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, "rgba(8,6,4,0)"); r.addColorStop(1, "rgba(8,6,4,.38)"); g.fillStyle = r; g.fillRect(0, 0, 8, 128); }), transparent: true, depthWrite: false }));
  wallShade.position.set(0, 0.62, -2.2); scene.add(wallShade);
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
  const lidG = group(mac, 0, 0.06, -0.66); lidG.rotation.x = -0.3486;
  block(lidG, 1.75, 1.14, 0.045, alu, 0, 0.57, 0, 0.04);
  const macM = new T.MeshBasicMaterial({ toneMapped: false }), macFace = add(mac, new T.PlaneGeometry(1.696, 1.098), macM, 0, 0.6335, -0.8315, false); macFace.rotation.x = -0.3486;
  mac.scale.setScalar(1.16); mark(mac, "mac");
  ao(-3.3, 0.32, 2.8, 2.1);

  /* ---------- desk mat with contour lines ---------- */
  const MX = lite ? 700 : 1400, MZ = MX / 2, matC = document.createElement("canvas"); matC.width = MX; matC.height = MZ; {
    const g = matC.getContext("2d"), z = 1400 / MX; g.fillStyle = "#1d1b18"; g.fillRect(0, 0, MX, MZ);
    const im = g.getImageData(0, 0, MX, MZ), H = new Float32Array((MX + 1) * (MZ + 1)), row = MX + 1;
    for (let y = 0; y <= MZ; y++) { if (lite && y % 60 === 59) await breathe(); for (let x = 0; x <= MX; x++) H[y * row + x] = (noise(x * z / 210, y * z / 210, 40, 40, 4) + noise(x * z / 90, y * z / 90, 40, 40, 8) * 0.25) * 13; }
    for (let y = 0; y < MZ; y++) for (let x = 0; x < MX; x++) {
      const v = H[y * row + x], d = Math.abs(v - Math.round(v)), s = Math.hypot(H[y * row + x + 1] - v, H[(y + 1) * row + x] - v) || 0.001, heavy = Math.round(v) % 5 === 0, a = Math.max(0, 1 - d / s / ((heavy ? 2.6 : 1) / Math.sqrt(z))) * (heavy ? 0.85 : 0.32), k = (y * MX + x) * 4;
      im.data[k] += a * 175; im.data[k + 1] += a * 166; im.data[k + 2] += a * 145;
    }
    g.putImageData(im, 0, 0);
  }
  const matTex = new T.CanvasTexture(matC); matTex.colorSpace = T.SRGBColorSpace; matTex.anisotropy = 8;
  const weave = again(cloth, [9, 3]), shadeCloth = again(cloth, [5, 1.4]);
  const deskMat = block(scene, 4.7, 0.025, 1.45, mat("#fff", 0.95, 0, { map: matTex, normalMap: weave.normalMap, normalScale: new T.Vector2(1.5, 1.5) }), 0.05, 0.012, 0.82, 0.012);
  { const p = deskMat.geometry.attributes.position, uv = deskMat.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4.7 + 0.5, 0.5 - p.getZ(i) / 1.45); }

  await breathe();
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
  // mouse: a shaped shell with split buttons, a ribbed wheel, side buttons and feet
  const mouse = group(scene, 1.47, 0.028, 0.92, -0.08); {
    const shell = new T.SphereGeometry(1, 64, 40), p = shell.attributes.position;
    for (let k = 0; k < p.count; k++) {
      let x = p.getX(k), y = p.getY(k), z = p.getZ(k); const sq = (v, e) => Math.sign(v) * Math.abs(v) ** e;
      x = sq(x, 0.82) * 0.15 * (1 - 0.13 * Math.exp(-((z - 0.05) ** 2) * 9)); y = y < 0 ? y * 0.02 : sq(y, 0.86) * 0.118 * (1 - 0.3 * Math.max(0, -z) ** 2 - 0.05 * z); z = sq(z, 0.86) * 0.25;
      p.setXYZ(k, x, y + 0.022, z);
    }
    shell.computeVertexNormals(); add(mouse, shell, rim(mat("#24211e", 0.42, 0.05), "#ffe6bb", 0.28));
    const top = (z) => { const u = Math.min(0.999, Math.abs(z / 0.25) ** (1 / 0.86)), s = Math.sign(z); return Math.sqrt(1 - u * u) ** 0.86 * 0.118 * (1 - 0.3 * Math.max(0, -u * s) ** 2 - 0.05 * u * s) + 0.0235; };
    const seam = (pts) => add(mouse, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.0022, 6), mat("#0b0a09", 0.9), 0, 0, 0, false);
    seam(Array.from({ length: 12 }, (_, k) => { const z = -0.235 + k * 0.021; return V(0, top(z), z); }));
    const wheel = rod(mouse, 0.031, 0.031, 0.022, mat("#4c463d", 0.7), 0, top(-0.13) - 0.008, -0.13, 28); wheel.rotation.z = Math.PI / 2;
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; const b = block(mouse, 0.02, 0.003, 0.004, dark, 0, top(-0.13) - 0.008 + Math.sin(a) * 0.0315, -0.13 + Math.cos(a) * 0.0315, 0.001); b.rotation.x = -a; b.castShadow = false; }
    for (const z of [-0.025, 0.045]) block(mouse, 0.012, 0.022, 0.058, mat("#3b362f", 0.5), -0.131, 0.072, z, 0.005);
    ao(1.47, 0.92, 0.46, 0.66, 0.027);
  }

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
  const candle = new T.PointLight("#ff9a48", 1.1, 3.2, 2); candle.position.copy(wick); candle.position.y += 0.12; if (!lite) scene.add(candle); ao(CX, CZ, 0.62, 0.62);

  /* ---------- globe ---------- */
  const globe = group(scene, 4.72, 0, 0.55), ballM = rim(mat("#fff", 0.42), "#ffe7bd", 0.4, 3);
  rod(globe, 0.3, 0.36, 0.07, dark, 0, 0.035, 0); rod(globe, 0.03, 0.03, 0.3, knob, 0, 0.2, 0);
  const arc = add(globe, new T.TorusGeometry(0.64, 0.02, 12, 60, Math.PI * 1.06), knob, 0, 0.93, 0); arc.rotation.z = -Math.PI / 2 - 0.45;
  const ball = add(globe, new T.SphereGeometry(0.57, 56, 36), ballM, 0, 0.93, 0); ball.rotation.z = -0.41;
  picture("assets/globe.jpg").then((im) => { if (im) { ballM.map = paint(1024, 512, (g) => g.drawImage(im, 0, 0)); ballM.needsUpdate = true; } });
  ball.rotation.order = "ZXY"; mark(globe, "globe"); ao(4.72, 0.55, 0.9, 0.9); globe.scale.setScalar(0.68);

  await breathe();
  /* ---------- small computer with toy cars, speakers, pens, plant, books ---------- */
  block(scene, 0.98, 0.42, 0.98, alu, 5.15, 0.22, -0.85, 0.09); ao(5.15, -0.85, 1.5, 1.5);
  for (const i of [0, 1]) block(scene, 0.05, 0.02, 0.01, inside, 4.9 + i * 0.12, 0.14, -0.358, 0.004);
  const brassy = () => mat("#c4ab74", 0.28, 0.9), matte = mat("#1c1a18", 0.62, 0.1), grip = new T.MeshStandardMaterial({ ...again(hide, [1.6, 1.6]), color: "#2a2724" }), black = mat("#0c0b0a", 0.35, 0.3), steel = mat("#b9b3a6", 0.28, 0.92);
  const ribs = (parent, rad, len, count, m, x, y, z) => { const o = new T.InstancedMesh(new T.BoxGeometry(0.006, 0.005, len), m, count), d = new T.Object3D(); for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2; d.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0); d.rotation.z = a; d.updateMatrix(); o.setMatrixAt(k, d.matrix); } o.position.set(x, y, z); o.raycast = () => {}; parent.add(o); return o; };
  const lensRod = (g, a, b, l, m, z, seg = 56) => { const o = rod(g, a, b, l, m, 0.03, 0.215, z, seg); o.rotation.x = Math.PI / 2; return o; };
  // mirrorless camera, click it and the flash goes off
  const camera = group(scene, -2.0, 0, 1.02, -0.5); {
    const g = camera; block(g, 0.66, 0.4, 0.2, grip, 0, 0.215, 0, 0.045); block(g, 0.67, 0.075, 0.205, matte, 0, 0.408, 0, 0.03); block(g, 0.67, 0.045, 0.205, matte, 0, 0.026, 0, 0.018);
    block(g, 0.15, 0.36, 0.13, grip, -0.27, 0.205, 0.1, 0.055);
    const hump = add(g, new T.CylinderGeometry(0.095, 0.17, 0.115, 4, 1).rotateY(Math.PI / 4), matte, 0.03, 0.49, -0.005); hump.scale.z = 0.95; block(g, 0.1, 0.012, 0.09, steel, 0.03, 0.552, 0, 0.003);
    for (const [x, q, h] of [[0.24, 0.058, 0.045], [-0.17, 0.045, 0.04]]) { rod(g, q, q, h, matte, x, 0.462, 0, 40); const rr = ribs(g, q, h, 34, black, x, 0.462, 0); rr.rotation.x = Math.PI / 2; rod(g, q * 0.8, q * 0.8, 0.004, steel, x, 0.462 + h / 2 + 0.002, 0, 32); }
    rod(g, 0.026, 0.03, 0.03, steel, -0.275, 0.452, 0.075, 24); rod(g, 0.012, 0.012, 0.008, mat("#a5402f", 0.4), 0.16, 0.45, 0.06, 16);
    lensRod(g, 0.178, 0.178, 0.02, steel, 0.11); lensRod(g, 0.165, 0.17, 0.07, matte, 0.15); lensRod(g, 0.172, 0.172, 0.09, black, 0.23); ribs(g, 0.172, 0.08, 60, matte, 0.03, 0.215, 0.23); lensRod(g, 0.166, 0.17, 0.05, matte, 0.3); lensRod(g, 0.174, 0.174, 0.075, black, 0.36); ribs(g, 0.174, 0.062, 72, matte, 0.03, 0.215, 0.36); lensRod(g, 0.17, 0.174, 0.05, matte, 0.42);
    add(g, new T.TorusGeometry(0.169, 0.004, 10, 64), mat("#c9a35e", 0.3, 0.9), 0.03, 0.215, 0.402); const inner = add(g, new T.CircleGeometry(0.15, 48), mat("#050505", 0.6), 0.03, 0.215, 0.4456, false);
    const front = add(g, new T.SphereGeometry(0.2, 48, 16, 0, Math.PI * 2, 0, 0.82), new T.MeshPhysicalMaterial({ color: "#1b1626", roughness: 0.02, metalness: 0.1, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 420], envMapIntensity: 2.6 }), 0.03, 0.215, 0.31, false); front.rotation.x = Math.PI / 2; inner.visible = false;
    for (const s of [-1, 1]) add(g, new T.TorusGeometry(0.02, 0.005, 8, 20), steel, s * 0.345, 0.38, 0);
    const strapC = new T.CatmullRomCurve3([V(0.345, 0.36, 0), V(0.5, 0.16, -0.05), V(0.52, 0.012, 0.1), V(0.36, 0.012, 0.3), V(0.52, 0.012, 0.46), V(0.72, 0.012, 0.36)]), strapG = new T.TubeGeometry(strapC, 60, 0.02, 6); strapG.scale(1, 1, 1); add(g, strapG, mat("#3b3329", 0.8));
    ao(0, 0.1, 1.05, 0.95, 0.005, g); mark(g, "camera");
  }
  // phone on a charging stand, showing the latest reel. Click it to open the reels.
  const phone = group(scene, 2.78, 0, 0.74, -0.2); {
    // it lies on a slim charging pad, so nothing stands in front of the monitor
    rod(phone, 0.25, 0.26, 0.022, steel, 0, 0.012, 0, 56); rod(phone, 0.225, 0.225, 0.004, mat("#3a342c", 0.85), 0, 0.025, 0, 48);
    const p = group(phone, 0, 0.056, 0); p.rotation.x = -Math.PI / 2 + 0.045;
    const ph = (w, h, q) => { const s = new T.Shape(); s.moveTo(-w / 2 + q, -h / 2); s.lineTo(w / 2 - q, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + q); s.lineTo(w / 2, h / 2 - q); s.quadraticCurveTo(w / 2, h / 2, w / 2 - q, h / 2); s.lineTo(-w / 2 + q, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - q); s.lineTo(-w / 2, -h / 2 + q); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + q, -h / 2); return s; };
    const shell = new T.ExtrudeGeometry(ph(0.4, 0.84, 0.062), { depth: 0.026, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 4, curveSegments: 14 }); shell.translate(0, 0, -0.02); add(p, shell, mat("#a79f90", 0.3, 0.9));
    const glassF = new T.ShapeGeometry(ph(0.402, 0.842, 0.06), 14), glassP = add(p, glassF, mat("#050505", 0.12), 0, 0, 0.0136, false);
    for (const [s, y, h] of [[1, 0.16, 0.12], [-1, 0.2, 0.07], [-1, 0.1, 0.07], [-1, 0.28, 0.035]]) block(p, 0.008, h, 0.012, steel, s * 0.209, y, -0.004, 0.003);
    ao(0, 0, 0.72, 1.12, 0.004, phone); mark(phone, "");
  }
  // rugged drives with a cable, a control pad with lit keys, notebook and pen, earbuds
  { const g = group(scene, 1.72, 0, -0.62, 0.2); [["#2c2925", 0], ["#6d6557", 0.1]].forEach(([c, y], k) => { block(g, 0.5, 0.088, 0.34, mat(c, 0.5, 0.35), k * 0.02, y + 0.046, -k * 0.015, 0.022); block(g, 0.52, 0.03, 0.36, mat("#8a6f3c", 0.75), k * 0.02, y + 0.046, -k * 0.015, 0.014); }); add(g, new T.SphereGeometry(0.007, 8, 6), new T.MeshBasicMaterial({ color: "#ffe2ae", toneMapped: false }), 0.2, 0.155, 0.168, false); add(g, new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.23, 0.15, -0.05), V(-0.42, 0.1, -0.02), V(-0.5, 0.014, 0.16), V(-0.3, 0.014, 0.34), V(-0.62, 0.014, 0.28), V(-0.9, 0.014, -0.1)]), 60, 0.011, 8), mat("#a99970", 0.9)); ao(0, 0, 0.8, 0.62, 0.005, g); }
  const pad = group(scene, 0.92, 0, -0.06, -0.12); { block(pad, 0.5, 0.07, 0.36, matte, 0, 0.05, 0, 0.03).rotation.x = 0.16; const cs = ["#ffe2ae", "#fbf4e2", "#c9a35e", "#8d8377", "#fbf4e2", "#c98a4c", "#8d8377", "#ffe2ae"]; for (let k = 0; k < 8; k++) { const x = (k % 4 - 1.5) * 0.108, z = (k < 4 ? -0.062 : 0.052), y = 0.092 - z * 0.16; block(pad, 0.09, 0.02, 0.09, black, x, y, z, 0.012).rotation.x = 0.16; const q = add(pad, new T.PlaneGeometry(0.068, 0.068), new T.MeshBasicMaterial({ toneMapped: false, color: "#d9cdb2", map: paint(64, 64, (g) => { g.fillStyle = "#191613"; g.fillRect(0, 0, 64, 64); g.fillStyle = cs[k]; if (k % 3 === 0) { g.beginPath(); g.moveTo(22, 16); g.lineTo(48, 32); g.lineTo(22, 48); g.fill(); } else if (k % 3 === 1) { g.fillRect(16, 18, 32, 8); g.fillRect(16, 30, 22, 8); g.fillRect(16, 42, 28, 6); } else { g.beginPath(); g.arc(32, 32, 15, 0, 7); g.fill(); } }) }), x, y + 0.0112, z, false); q.rotation.x = -Math.PI / 2 + 0.16; } ao(0, 0, 0.75, 0.58, 0.002, pad); }
  { const g = group(scene, 3.55, 0, 0.72, -0.3); block(g, 0.72, 0.03, 0.98, grip, 0, 0.018, 0, 0.012); block(g, 0.69, 0.05, 0.95, ivory, 0.004, 0.056, 0, 0.006); block(g, 0.72, 0.016, 0.98, new T.MeshStandardMaterial({ ...again(hide, [1, 1.3]), color: "#8a6a45" }), 0, 0.09, 0, 0.008); block(g, 0.024, 0.02, 0.99, dark, 0.27, 0.091, 0, 0.003);
    const pen = group(g, -0.06, 0.12, 0.05, 0.5); for (const [a, b, l, m, z] of [[0.019, 0.019, 0.42, black, 0], [0.02, 0.02, 0.02, brassy(), 0.06], [0.019, 0.006, 0.09, steel, 0.255], [0.019, 0.015, 0.05, steel, -0.235]]) { const o = rod(pen, a, b, l, m, 0, 0, z, 24); o.rotation.x = -Math.PI / 2; } block(pen, 0.008, 0.008, 0.16, steel, 0, 0.024, -0.14, 0.002); ao(0, 0, 1.0, 1.28, 0.004, g); }
  { const g = group(scene, 2.18, 0, 0.92, 0.35); block(g, 0.3, 0.115, 0.24, mat("#ece5d5", 0.22), 0, 0.06, 0, 0.055); add(g, new T.BoxGeometry(0.302, 0.0025, 0.242), mat("#a89f8c", 0.8), 0, 0.082, 0, false).visible = false; add(g, new T.SphereGeometry(0.005, 8, 6), new T.MeshBasicMaterial({ color: "#d9b36a" }), 0, 0.055, 0.1215, false); ao(0, 0, 0.46, 0.4, 0.004, g); }
  // speakers: drag a knob to change the volume, the little lights show the level
  let volume = 0.7;
  const speakers = [[-5.1, -1.3, 0.22], [4.2, -1.02, -0.2]].map(([x, z, ry]) => {
    const g = group(scene, x, 0, z, ry), ring = mat("#57524a", 0.38, 0.7), rubber = mat("#171614", 0.62), paper = mat("#38342e", 0.88, 0, { side: T.DoubleSide }), screw = mat("#a59f92", 0.3, 0.9), cones = [];
    block(g, 0.76, 1.18, 0.7, topM, 0, 0.62, 0, 0.045); block(g, 0.69, 1.11, 0.03, mat("#211f1c", 0.62), 0, 0.62, 0.352, 0.02);
    for (const a of [-0.27, 0.27]) for (const b of [-0.25, 0.25]) rod(g, 0.05, 0.042, 0.035, rubber, a, 0.018, b, 20);
    const lathe = (pts, m, y, z) => { const o = add(g, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 64), m, 0, y, z); o.rotation.x = Math.PI / 2; return o; };
    // woofer: cast ring, screws, rubber roll, ribbed cone, dust cap
    const wy = 0.56, wz = 0.368;
    lathe([[0.232, 0], [0.236, 0.012], [0.25, 0.02], [0.272, 0.018], [0.284, 0.004], [0.284, -0.01]], ring, wy, wz);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.39, s = rod(g, 0.0095, 0.0095, 0.008, screw, Math.cos(a) * 0.262, wy + Math.sin(a) * 0.262, wz + 0.02, 14); s.rotation.x = Math.PI / 2; block(g, 0.012, 0.0025, 0.002, dark, Math.cos(a) * 0.262, wy + Math.sin(a) * 0.262, wz + 0.0245, 0.0005).rotation.z = a * 3; }
    add(g, new T.TorusGeometry(0.212, 0.022, 18, 72), rubber, 0, wy, wz - 0.002);
    lathe(Array.from({ length: 22 }, (_, k) => { const u = k / 21; return [0.196 - u * 0.12, -0.004 - u * 0.075 - Math.sin(u * 40) * 0.0012]; }), paper, wy, wz);
    const cap1 = add(g, new T.SphereGeometry(0.1, 40, 16, 0, Math.PI * 2, 0, 0.86), mat("#2a2722", 0.36, 0.1), 0, wy, wz - 0.142); cap1.rotation.x = Math.PI / 2; cones.push(cap1);
    // tweeter: waveguide, dome, phase ring
    const ty = 0.98;
    lathe([[0.034, -0.034], [0.05, -0.028], [0.075, -0.012], [0.1, 0.004], [0.128, 0.012], [0.138, 0.008], [0.14, -0.006]], mat("#1c1a18", 0.34, 0.2, { side: T.DoubleSide }), ty, wz);
    const dome = add(g, new T.SphereGeometry(0.034, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat("#cbb98f", 0.3, 0.75), 0, ty, wz - 0.034); dome.rotation.x = Math.PI / 2; cones.push(dome);
    add(g, new T.TorusGeometry(0.139, 0.004, 10, 64), ring, 0, ty, wz + 0.006);
    // bass port slot and power light
    block(g, 0.4, 0.045, 0.02, mat("#060605", 1), 0, 0.112, 0.362, 0.02); block(g, 0.44, 0.012, 0.02, ring, 0, 0.144, 0.366, 0.004);
    add(g, new T.SphereGeometry(0.008, 10, 8), new T.MeshBasicMaterial({ color: "#ffe2ae", toneMapped: false }), 0.29, 1.12, 0.37, false);
    const knobG = group(g, 0, 0.24, 0.38), cap = rod(knobG, 0.05, 0.055, 0.05, knob, 0, 0, 0.02, 40); cap.rotation.x = Math.PI / 2; block(knobG, 0.009, 0.034, 0.008, dark, 0, 0.028, 0.044, 0.003);
    const leds = Array.from({ length: 11 }, (_, k) => { const a = Math.PI * 1.25 - k * Math.PI * 0.15; return add(g, new T.SphereGeometry(0.007, 10, 8), new T.MeshBasicMaterial({ color: "#3a352d", toneMapped: false }), Math.cos(a) * 0.08, 0.24 + Math.sin(a) * 0.08, 0.374, false); });
    mark(g, "vol"); ao(x, z, 1.15, 1.15);
    return { g, knobG, leds, cones };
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
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const model = async (name, x, y, z, height, ry = 0) => {
    try {
      const file = await (await fetch(`assets/room/${name}.glb`)).arrayBuffer(); await ended; const { scene: o } = await gltf.parseAsync(file, ""); await shrink(o); if (lite) await gl.compileAsync(o, cam, scene);
      const b = new T.Box3().setFromObject(o), k = height / (b.max.y - b.min.y); o.scale.setScalar(k); o.position.set(x, y - b.min.y * k, z); o.rotation.y = ry;
      o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.raycast = () => {}; if (m.material.map) m.material.map.anisotropy = 8; } }); scene.add(o); busy = performance.now(); return o;
    } catch (e) { console.warn("Room model skipped:", name, e); }
  };
  // phones get smaller pictures on the models, they fill a thumb's width at most
  const shrink = async (o) => { if (!lite) return; const all = new Set(); o.traverse((m) => m.isMesh && Object.values(m.material).forEach((v) => { if (v?.isTexture && v.image?.width > 512) all.add(v); })); for (const t of all) { t.image = await createImageBitmap(t.image, { resizeWidth: 512, resizeHeight: 512, resizeQuality: "high" }); t.needsUpdate = true; } };
  // laptop, keyboard and cars replace the simple ones the moment they arrive
  const swap = async (name, fit) => {
    try {
      const file = await (await fetch(`assets/room/${name}.glb`)).arrayBuffer(); await ended; const { scene: o } = await gltf.parseAsync(file, ""); await shrink(o); if (lite) await gl.compileAsync(o, cam, scene);
      o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.raycast = () => {}; if (m.material.map) m.material.map.anisotropy = 8; } });
      fit(o); busy = performance.now();
    } catch (e) { console.warn("Room model skipped:", name, e); }
  };
  swap("laptop", (o) => {
    o.scale.setScalar(0.04932); o.position.y = 1.0657 * 0.04932; o.traverse((m) => { if (m.name === "Screen") m.visible = false; });
    mac.children.forEach((c) => { if (c !== macFace) c.visible = false; }); mac.add(o); bake(o, [o]);
  });
  swap("keyboard", (o) => {
    const k = 2.55 / 3.2404; o.scale.setScalar(k); o.position.set(-0.1133 * k, -0.1597 * k, -1.1541 * k);
    o.traverse((m) => { if (m.isMesh) m.material = /cap/i.test(m.name) ? rim(new T.MeshStandardMaterial({ map: m.material.map, vertexColors: m.material.vertexColors, color: m.material.map ? "#fff" : "#4a453c", roughness: 0.62 }), "#ffe6bb", 0.12) : mat("#1b1917", 0.55, 0.15); });
    kb.children.forEach((c) => { c.visible = false; }); kb.add(o);
  });
  if (!lite) swap("headphones", (o) => {
    const k = 0.72 / 2.454; o.scale.setScalar(k); o.position.set(0, -0.1648 * k, -0.53 * k);
    o.traverse((m) => { if (m.isMesh) m.material = /cushion/i.test(m.material.name) ? mat("#4b4238", 0.85) : /glow/i.test(m.material.name) ? new T.MeshBasicMaterial({ color: "#ffe2ae", toneMapped: false }) : /connector/i.test(m.material.name) ? steel : mat("#24211e", 0.42, 0.25); });
    phones.children.forEach((c) => { c.visible = false; }); phones.add(o); bake(o, [o]);
  });
  // shelf: books, a brass vase and the plant, clear of the screens
  setTimeout(() => { model("books", 3.3, 3.365, -1.98, 0.62, Math.PI); model("vase-brass", 4.16, 3.365, -1.98, 0.58, 0.4); model("plant", 4.66, 3.365, -1.94, 0.78, 0.6); }, lite && !calm ? 1800 : 0);
  // headphones resting on the left speaker
  const phones = group(scene, -5.1, 1.21, -1.3, 0.3), band = add(phones, new T.TorusGeometry(0.27, 0.026, 12, 40, Math.PI), dark, 0, 0.16, 0); band.scale.y = 1.15;
  for (const s of [-1, 1]) { const c = rod(phones, 0.13, 0.13, 0.09, dark, s * 0.27, 0.15, 0); c.rotation.z = Math.PI / 2; const p = rod(phones, 0.115, 0.115, 0.06, new T.MeshStandardMaterial({ ...hide, color: "#5b5248" }), s * 0.21, 0.15, 0); p.rotation.z = Math.PI / 2; }

  /* ---------- wall lights and a clock that tells the real time ---------- */
  const hexes = []; {
    const s = 0.27, dx = s * Math.sqrt(3) + 0.035, dy = s * 1.5 + 0.03, at = [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [2.5, 1], [3.5, 1]];
    at.forEach(([a, b], k) => { const x = -1.55 + a * dx, y = 3.62 + b * dy, h = add(scene, new T.CylinderGeometry(s, s, 0.05, 6), mat("#2a2622", 0.6), x, y, -2.19); h.rotation.x = Math.PI / 2; const f = add(scene, new T.CircleGeometry(s * 0.9, 6, Math.PI / 6), new T.MeshBasicMaterial({ toneMapped: false, map: paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64), v = [1, 0.62, 0.9, 0.5, 0.8, 1, 0.58][k]; r.addColorStop(0, `rgba(255,255,255,${v})`); r.addColorStop(1, `rgba(150,140,120,${v})`); g.fillStyle = "#1c1813"; g.fillRect(0, 0, 128, 128); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }) }), x, y, -2.162, false); hexes.push(f.material); mark(f, "light"); mark(h, "light"); });
  }
  const clock = group(scene, 1.78, 3.86, -2.16), hands = []; {
    const rimT = add(clock, new T.TorusGeometry(0.4, 0.028, 16, 80), brassy(), 0, 0, 0.02); rimT.castShadow = true;
    add(clock, new T.CircleGeometry(0.4, 64), mat("#fff", 0.7, 0, { map: paint(512, 512, (g) => { g.fillStyle = "#efe6d0"; g.fillRect(0, 0, 512, 512); g.translate(256, 256); for (let k = 0; k < 60; k++) { g.save(); g.rotate(k * Math.PI / 30); g.fillStyle = INK; g.fillRect(k % 5 ? -1.5 : -5, -232, k % 5 ? 3 : 10, k % 5 ? 14 : 38); g.restore(); } logo(g, -22, -128, 44, INK, "#efe6d0"); }) }), 0, 0, 0.012, false);
    for (const [l, w, m, z] of [[0.21, 0.022, dark, 0.024], [0.31, 0.015, dark, 0.03], [0.34, 0.006, mat("#a5402f", 0.5), 0.036]]) { const h = group(clock, 0, 0, z); block(h, w, l, 0.006, m, 0, l / 2 - 0.04, 0, 0.002); hands.push(h); } const nub = rod(clock, 0.02, 0.02, 0.012, brassy(), 0, 0, 0.044, 24); nub.rotation.x = Math.PI / 2;
  }
  const setClock = () => { const d = new Date(), s = d.getSeconds(), m = d.getMinutes() + s / 60, h = d.getHours() % 12 + m / 60; hands[0].rotation.z = -h * Math.PI / 6; hands[1].rotation.z = -m * Math.PI / 30; hands[2].rotation.z = -s * Math.PI / 30; }; setClock();

  await breathe();
  /* ---------- lights ---------- */
  const key = new T.DirectionalLight("#fff0d8", 1.15); key.position.set(-5.5, 8, 7); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.radius = 7; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6.5, bottom: -5, near: 1, far: 22 }); scene.add(key, key.target);
  const wash = new T.PointLight(GLOW[0], 15, 8, 1.7); wash.position.set(MS.x, 2.85, -1.55); scene.add(wash);
  const face = new T.PointLight("#fff4e0", 4, 5.5, 2); face.position.set(MS.x, 1.5, 0.9); if (!lite) scene.add(face);
  scene.add(new T.HemisphereLight("#ffe9c6", "#6b4f35", lite ? 0.95 : 0.5));
  const tallLight = new T.PointLight("#fff4e0", 1.6, 3.6, 2); tallLight.position.set(TS.x + Math.sin(TR) * 0.8, TS.y, TS.z + 0.95); if (!lite) scene.add(tallLight);
  const faceTo = new T.Color("#fff4e0"), tallTo = new T.Color("#fff4e0"), speck = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const lightFrom = (im, to) => { if (!im) return; speck.drawImage(im, 0, 0, 1, 1); const [r, g, b] = speck.getImageData(0, 0, 1, 1).data; to.setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace); const top = Math.max(to.r, to.g, to.b, 0.02); to.multiplyScalar(1 / top).lerp(new T.Color("#fff4e0"), 0.35); };
  const spare = new T.PointLight("#fff0d4", 0, 7, 1.8); spare.position.set(0, 2.2, 4.4); scene.add(spare); let glowIn = 0, taskIn = 0;
  if (!lite) {
    const moon = new T.SpotLight("#fff0dc", 80, 24, 0.3, 0.25, 1.7); moon.position.set(-8.5, 6.4, 6.5); moon.target.position.set(-1.6, 2.6, -2.3); moon.castShadow = true; moon.shadow.mapSize.setScalar(1024); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03;
    moon.map = paint(256, 256, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256); g.filter = "blur(2px)"; g.fillStyle = "#fff"; for (let y = 14; y < 246; y += 23) { g.fillRect(16, y, 104, 13); g.fillRect(136, y, 104, 13); } }); scene.add(moon, moon.target);
  }
  let blue = 0; const glowNow = new T.Color(GLOW[0]), glowTo = new T.Color();

  let shine = null;
  if (!lite) {
    shine = new Reflector(new T.PlaneGeometry(32.8, 3.4), { shader: varnish, textureWidth: 1024, textureHeight: 512, multisample: 0, clipBias: 0.002 });
    shine.rotation.x = -Math.PI / 2; shine.position.y = 0.0035; shine.material.transparent = true; shine.material.depthWrite = false; shine.renderOrder = 2; shine.raycast = () => {}; scene.add(shine);
    const mirror = shine.onBeforeRender; let turnN = 0; shine.onBeforeRender = (...a) => { if (turnN++ % 2 === 0) mirror.apply(shine, a); };
  }

  await breathe();
  /* ---------- what the screens show ---------- */
  let slide = 0, reel = 0, video = null, videoTex = null, sound = false, token = 0;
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
  // The laptop: a working dashboard. Tabs, hover figures and rows that play the video they name.
  const macC = document.createElement("canvas"); macC.width = lite ? 1200 : 1920; macC.height = Math.round(macC.width / 1.545);
  const macTex = new T.CanvasTexture(macC); macTex.colorSpace = T.SRGBColorSpace; macTex.anisotropy = 12; macM.map = macTex; macM.transparent = true; macFace.renderOrder = 4.5;
  const dash = dashboard({
    canvas: macC, narrow: box.clientWidth < box.clientHeight * 0.9, talha: progress.talha, ai: progress.ai, top: progress.top, films,
    changed: () => { macTex.needsUpdate = true; }, onReel: (id, title) => playReel(id, title),
    onFilm: (n) => { slide = n; stage = "screen"; drawMain(); preview(); show(); },
  });
  dash.still = calm; dash.onTab = () => show(); dash.draw();
  async function drawTall(withSound = false) {
    const r = reels[reel], my = ++token;
    sound = withSound;
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); video = null; videoTex?.dispose(); videoTex = null; }
    const im = await picture(r.cover);
    if (my !== token) return;
    lightFrom(im, tallTo);
    tallM.map = paint(720, 1280, (g, w, h) => { g.fillStyle = "#111"; g.fillRect(0, 0, w, h); cover(g, im, 0, 0, w, h); if (r.ig) { g.fillStyle = CREAM; g.beginPath(); g.arc(w / 2, h - 170, 66, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(w / 2 - 20, h - 204); g.lineTo(w / 2 + 40, h - 170); g.lineTo(w / 2 - 20, h - 136); g.fill(); } });
    tallM.needsUpdate = true;
    if (r.ig || ((calm || (lite && stage !== "reels")) && !withSound)) return;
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

  await breathe();
  /* ---------- sticky notes ---------- */
  { // pinboard
    const X = -4.0, Y = 3.72, BWd = 2.75, BHt = 2.35; block(scene, BWd + 0.12, BHt + 0.12, 0.05, topM, X, Y, -2.2, 0.02); add(scene, new T.PlaneGeometry(BWd, BHt), new T.MeshStandardMaterial({ ...again(cloth, [3, 2.6]), color: "#a08f72" }), X, Y, -2.172, false);
    const film = add(scene, new T.PlaneGeometry(0.2, 1.05), mat("#fff", 0.35, 0, { side: T.DoubleSide, map: paint(128, 672, (g) => { g.fillStyle = "#14120f"; g.fillRect(0, 0, 128, 672); for (let y = 8; y < 672; y += 28) { g.fillStyle = "#e9dfc6"; g.beginPath(); g.roundRect(8, y, 12, 16, 3); g.roundRect(108, y, 12, 16, 3); g.fill(); } }) }), -2.82, 4.12, -2.155); film.rotation.z = 0.05;
    Promise.all(["DhF4wAONkXY", "linkedin", "instagram", "visa"].map((n) => picture(`assets/loops/talhareviews-ai-${n}.jpg`))).then((ims) => { const g = film.material.map.image.getContext("2d"); ims.forEach((im, k) => { g.save(); g.beginPath(); g.roundRect(27, 14 + k * 166, 74, 148, 6); g.clip(); cover(g, im, 27, 14 + k * 166, 74, 148); g.restore(); }); film.material.map.needsUpdate = true; });
    for (const y of [4.6]) add(scene, new T.SphereGeometry(0.03, 14, 10), knob, -2.8, y, -2.13);
  }
  const NW = 0.86, noteAt = [[-4.55, 2.68], [-3.5, 2.72], [-4.72, 3.72], [-3.66, 3.76], [-5.1, 2.9], [-5.2, 3.8]];
  const papers = ["#efe3bd", "#d8ccb0", "#f6efdc", "#c8bc9f", "#e6dabb", "#efe3bd"];
  const notes = reviews.slice(0, 6).map((r, i) => {
    const geo = new T.PlaneGeometry(NW, NW, 12, 12), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const y = p.getY(k) / NW + 0.5, x = p.getX(k) / NW; p.setZ(k, Math.pow(Math.max(0, 1 - y), 2.4) * (0.13 + x * 0.09)); }
    geo.computeVertexNormals();
    const pivot = group(scene, noteAt[i][0], noteAt[i][1] + NW / 2, -2.165); pivot.rotation.z = [0.05, -0.06, -0.03, 0.07, -0.05, 0.03][i];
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
      faceM.map = paint(lite ? 780 : 1170, lite ? 1020 : 1530, (c, W2) => { const w = 780, h = 1020; c.scale(W2 / w, W2 / w);
        c.strokeStyle = foil; c.globalAlpha = 0.8; c.lineWidth = 5; c.beginPath(); c.roundRect(64, 40, w - 104, h - 80, 26); c.stroke(); c.lineWidth = 2; c.beginPath(); c.roundRect(78, 54, w - 132, h - 108, 18); c.stroke();
        for (const [x, y, sx, sy] of [[96, 72, 1, 1], [w - 58, 72, -1, 1], [96, h - 72, 1, -1], [w - 58, h - 72, -1, -1]]) { c.save(); c.translate(x, y); c.scale(sx, sy); c.lineWidth = 3; c.beginPath(); c.moveTo(0, 74); c.bezierCurveTo(4, 24, 24, 4, 74, 0); c.moveTo(14, 58); c.bezierCurveTo(44, 54, 54, 44, 58, 14); c.moveTo(26, 26); c.arc(22, 22, 7, 0, 7); c.stroke(); c.restore(); }
        c.globalAlpha = 0.5; c.lineWidth = 2; for (const y of [452, 806]) { c.beginPath(); c.moveTo(150, y); c.lineTo(w - 126, y); c.stroke(); } c.globalAlpha = 1;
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
    // the page block: gilded, slightly uneven sections instead of one box
    const gilt = mat("#d8c492", 0.42, 0.55); for (let k = 0; k < 5; k++) { const o = 0.002 + ((k * 7) % 5) * 0.0016; block(root, 0.006, BH - 0.066 - o * 2, 0.0185, gilt, BW - 0.034 - o, 0, -0.0465 + k * 0.0232, 0.002).castShadow = false; for (const q of [1, -1]) block(root, BW - 0.066, 0.006, 0.0185, k % 2 ? gilt : ivory, BW / 2 - 0.006, q * (BH / 2 - 0.031 - o), -0.0465 + k * 0.0232, 0.002).castShadow = false; }
    ["#cbb67c", "#efe5cb", "#8d8377"].forEach((c, k) => { block(root, 0.05, 0.1, 0.004, mat(c, 0.8), BW - 0.008, 0.24 - k * 0.15, -0.02 + k * 0.018, 0.0015); });
    for (const q of [1, -1]) { const h = rod(root, 0.013, 0.013, BD - 0.04, mat(light ? "#cbb67c" : "#6b5c38", 0.8), 0.028, q * (BH / 2 - 0.022), 0, 12); h.rotation.x = Math.PI / 2; }
    const lid = group(root, 0, 0, BD / 2); block(lid, BW, BH, 0.026, skin, BW / 2, 0, 0, 0.012);
    // real thread around the cover, a framed portrait under glass and a raised label
    { const path = [], a = 0.052, x0 = a + 0.012, x1 = BW - a, y1 = BH / 2 - a, gap = 0.0285; for (let x = x0; x <= x1; x += gap) path.push([x, y1, 0], [x, -y1, 0]); for (let y = -y1 + gap / 2; y <= y1; y += gap) path.push([x0, y, 1], [x1, y, 1]);
      const st = new T.InstancedMesh(new T.CapsuleGeometry(0.0026, 0.0135, 3, 6), mat(light ? "#e4d3a0" : "#5b482a", 0.75), path.length), o = new T.Object3D(); path.forEach(([x, y, v], k) => { o.position.set(x, y, 0.0148); o.rotation.z = v ? 0.12 : Math.PI / 2 + 0.12; o.updateMatrix(); st.setMatrixAt(k, o.matrix); }); lid.add(st); }
    { const f = add(lid, new T.TorusGeometry(0.127, 0.0085, 14, 72), brass, 0.402, 0.22, 0.0165); f.scale.z = 1.3; const f2 = add(lid, new T.TorusGeometry(0.143, 0.0028, 8, 72), brass, 0.402, 0.22, 0.0155); f2.castShadow = false; const lens = add(lid, new T.SphereGeometry(0.122, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshPhysicalMaterial({ color: "#fff", roughness: 0.03, transparent: true, opacity: 0.13, clearcoat: 1, envMapIntensity: 2.2, depthWrite: false }), 0.402, 0.22, 0.015, false); lens.rotation.x = Math.PI / 2; lens.scale.y = 0.2; lens.renderOrder = 3; }
    for (const [w, h, x, y] of [[0.572, 0.0085, 0.402, 0.042], [0.572, 0.0085, 0.402, -0.28], [0.0085, 0.33, 0.118, -0.119], [0.0085, 0.33, 0.686, -0.119]]) block(lid, w, h, 0.011, brass, x, y, 0.0165, 0.003);
    for (const [x, y] of [[0.118, 0.042], [0.686, 0.042], [0.118, -0.28], [0.686, -0.28]]) add(lid, new T.SphereGeometry(0.0095, 14, 10), brass, x, y, 0.021);
    for (const q of [1, -1]) for (const [x, y] of [[BW - 0.028, BH / 2 - 0.028], [BW - 0.086, BH / 2 - 0.016], [BW - 0.016, BH / 2 - 0.086]]) add(lid, new T.SphereGeometry(0.0075, 12, 8), knob, x, y * q, 0.021);
    const front = new T.Mesh(new T.PlaneGeometry(BW, BH), faceM); front.position.set(BW / 2, 0, 0.0142); lid.add(front);
    const inner = new T.Mesh(new T.PlaneGeometry(BW - 0.05, BH - 0.06), left); inner.position.set(BW / 2, 0, -0.0142); inner.rotation.y = Math.PI; lid.add(inner);
    for (const q of [1, -1]) { const m = add(lid, cornerG, brass, BW, q * BH / 2, 0); m.scale.y = q; }
    // strap with a buckle, a pin and punched holes
    const SX = BW - 0.052, strapM = mat(light ? "#2b2620" : "#33291c", 0.6, 0, { map: hide.map, normalMap: hide.normalMap }), strap = block(lid, 0.05, BH + 0.014, 0.012, strapM, SX, 0, 0.025, 0.005); strap.receiveShadow = true;
    for (const [w, h, x, y] of [[0.086, 0.012, 0, 0.044], [0.086, 0.012, 0, -0.044], [0.012, 0.1, -0.037, 0], [0.012, 0.1, 0.037, 0]]) block(lid, w, h, 0.014, brass, SX + x, -0.36 + y, 0.036, 0.004);
    const pin = rod(lid, 0.004, 0.004, 0.094, brass, SX, -0.36, 0.043, 10); pin.rotation.z = 0; for (let k = 0; k < 4; k++) { const e = add(lid, new T.TorusGeometry(0.0062, 0.0022, 8, 18), brass, SX, -0.26 + k * 0.052, 0.032); e.castShadow = false; }
    const rib = add(root, new T.PlaneGeometry(0.045, 0.26, 1, 6), mat(light ? "#cbb67c" : "#4a3f2c", 0.7, 0, { side: T.DoubleSide }), BW * 0.62, -BH / 2 - 0.09, 0.02); { const r2 = add(root, rib.geometry.clone().scale(0.7, 0.8, 1), mat("#cbb67c", 0.6, 0.1, { side: T.DoubleSide }), BW * 0.5, -BH / 2 - 0.07, -0.01); r2.rotation.z = 0.08; const p = rib.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getY(k) + 0.13) * 11) * 0.018); }
    mark(g, `diary:${i}`);
    return { d, g, root, lid, k: 0, open: 0, up: 0, x: ((i % 3) - 1) * 0.86 + (i > 2 ? 0.43 : 0), z: i > 2 ? 0.98 : -0.12 };
  });

  await breathe();
  /* ---------- plan packs ---------- */
  // Two bottles. Pull the cork and three rolled pages rise out of the neck and open into sheets of liquid glass.
  const PD = 0.68, NECK = 1.56, SW = 0.98, SH = 1.4, TURN = Math.PI * 2.7;
  // bends a flat sheet into a scroll: roll 1 is a tight scroll, 0 is flat
  const curl = (geo, roll) => {
    const p = geo.attributes.position, f = geo.userData.flat ??= p.array.slice(), a = TURN * roll, R = SW / Math.max(a, 1e-4), c = (SW / TURN) * roll;
    for (let k = 0; k < p.count; k++) { const x = f[k * 3], z = f[k * 3 + 2]; if (a < 0.01) { p.setXYZ(k, x, f[k * 3 + 1], z); continue; } const q = x / R, r = R * (1 + 0.035 * q * roll) - z; p.setXYZ(k, r * Math.sin(q), f[k * 3 + 1], R - r * Math.cos(q) - c); }
    p.needsUpdate = true; geo.computeVertexNormals();
  };  // Liquid glass: thick, clear, bends the room behind it and catches a bright edge
  const liquid = (color, roughness) => lite ? rim(new T.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.92, envMapIntensity: 1.2 }), "#fff3d8", 0.75, 2.6) : rim(new T.MeshPhysicalMaterial({ color, roughness, metalness: 0, transmission: 1, thickness: 0.32, ior: 1.36, dispersion: lite ? 0 : 1.6, attenuationColor: new T.Color(color), attenuationDistance: 4, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7, specularIntensity: 1 }), "#fff3d8", 0.75, 2.6);
  const packs = Object.entries(plans).map(([id, set], n) => {
    const root = group(scene), v2 = (a) => a.map(([x, y]) => new T.Vector2(x, y));
    const glass = liquid(n === 0 ? "#fff6e2" : "#a9ad92", 0.03); glass.side = T.DoubleSide; glass.thickness = 0.12; glass.attenuationDistance = n === 0 ? 3 : 1.1; const plainG = new T.MeshStandardMaterial({ color: n === 0 ? "#fff0d2" : "#a9ad92", roughness: 0.06, metalness: 0.1, transparent: true, opacity: lite ? 0.78 : 0.34, envMapIntensity: lite ? 1.6 : 2.4, depthWrite: lite });
    const body = add(root, new T.LatheGeometry(new T.SplineCurve(v2([[0.001, 0.075], [0.12, 0.06], [0.22, 0.02], [0.29, 0.002], [0.33, 0.03], [0.336, 0.1], [0.336, 0.4], [0.336, 0.7], [0.334, 0.84], [0.312, 0.95], [0.25, 1.05], [0.18, 1.13], [0.142, 1.21], [0.134, 1.3], [0.134, 1.44]])).getPoints(80), 72), glass); body.renderOrder = 5.5;
    const collar = add(root, new T.LatheGeometry(v2([[0.134, 1.43], [0.156, 1.436], [0.162, 1.452], [0.16, 1.5], [0.152, 1.514], [0.146, 1.545], [0.136, 1.556], [0.122, 1.552], [0.119, 1.52], [0.119, 1.42]]), 64), glass); collar.renderOrder = 5.5; body.material = collar.material = plainG;
    // cork with its grain, a twine and a wax seal around the neck
    const grain = paint(256, 128, (g) => { g.fillStyle = "#c9a673"; g.fillRect(0, 0, 256, 128); for (let k = 0; k < 420; k++) { g.fillStyle = ["rgba(92,60,28,.5)", "rgba(236,208,160,.5)", "rgba(60,36,14,.55)"][k % 3]; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 128, 1 + Math.random() * 4, 0.7 + Math.random() * 1.6, Math.random() * 3, 0, 7); g.fill(); } });
    const lid = group(root, 0, NECK, 0), corkM = mat("#fff", 0.92, 0, { map: grain, bumpMap: grain, bumpScale: 1.5 }); rod(lid, 0.124, 0.112, 0.26, corkM, 0, -0.03, 0, 40); add(lid, new T.TorusGeometry(0.119, 0.006, 10, 40), corkM, 0, 0.097, 0).rotation.x = Math.PI / 2;
    const twine = mat("#b99f6c", 0.95); for (let k = 0; k < 4; k++) { const o = add(root, new T.TorusGeometry(0.139, 0.0075, 8, 48), twine, 0, 1.285 + k * 0.0135, 0); o.rotation.x = Math.PI / 2 + (k - 1.5) * 0.02; }
    for (const s of [-1, 1]) { const l = add(root, new T.TubeGeometry(new T.CatmullRomCurve3([V(0.01 * s, 1.3, 0.146), V(0.06 * s, 1.24, 0.19), V(0.05 * s, 1.13, 0.235), V(0.085 * s, 1.03, 0.3)]), 24, 0.0062, 8), twine); l.castShadow = false; }
    const wax = add(root, new T.CylinderGeometry(0.062, 0.07, 0.022, 28), mat(n === 0 ? "#6e2f26" : "#3d3a35", 0.34, 0.05), 0, 1.3, 0.158); wax.rotation.x = Math.PI / 2; { const p = wax.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + Math.sin(a * 5 + 1) * 0.06 + Math.sin(a * 9) * 0.035; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } wax.geometry.computeVertexNormals(); }
    const sealed = new T.Mesh(new T.PlaneGeometry(0.075, 0.075), new T.MeshBasicMaterial({ transparent: true, opacity: 0.8, map: paint(96, 96, (g) => { g.fillStyle = "rgba(255,226,190,.75)"; g.type(64, 800); g.textAlign = "center"; g.fillText("K", 48, 71); }) })); sealed.position.set(0, 1.3, 0.1695); root.add(sealed);
    // paper label wrapped around the body
    const label = add(root, new T.CylinderGeometry(0.3395, 0.3395, 0.5, 48, 1, true, -1.18, 2.36), mat("#fff", 0.86, 0, { side: T.DoubleSide, map: paint(1024, 640, (g, w, h) => {
      g.fillStyle = "#f1e6cc"; g.fillRect(0, 0, w, h); for (let k = 0; k < 700; k++) { g.fillStyle = `rgba(120,92,46,${Math.random() * 0.07})`; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 34, 1.6); }
      g.strokeStyle = "#8a6f3c"; g.lineWidth = 6; g.strokeRect(26, 26, w - 52, h - 52); g.lineWidth = 2; g.strokeRect(42, 42, w - 84, h - 84);
      for (const [x, y] of [[42, 42], [w - 42, 42], [42, h - 42], [w - 42, h - 42]]) { g.fillStyle = "#f1e6cc"; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); g.beginPath(); g.arc(x, y, 30, 0, 7); g.stroke(); g.fillStyle = "#8a6f3c"; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
      logo(g, w / 2 - 52, 84, 104, INK, "#f1e6cc"); g.textAlign = "center"; g.fillStyle = INK; g.type(108, 800); g.fillText(set.pack, w / 2, 316, w - 170); g.fillStyle = "#8a6f3c"; g.fillRect(w / 2 - 150, 350, 300, 3); g.fillStyle = "#4b412e"; g.hand(78); g.fillText(set.note, w / 2, 434, w - 170); g.type(44, 600, false); g.fillText("3 plans rolled inside", w / 2, 528);
    }) }), 0, 0.5, 0); label.renderOrder = 5.5;
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    mark(root, `pack:${id}`);
    const cards = set.cards.map((c, i) => {
      const glass = liquid(lite ? "#2f2a23" : i === 1 ? "#fff8e8" : "#d6cdb9", 0.14), cf = "#FFF9EA";
      const mesh = new T.Mesh(new T.BoxGeometry(SW, SH, 0.026, 56, 1, 1), glass);
      const text = new T.Mesh(new T.PlaneGeometry(SW, SH, 56, 1).translate(0, 0, 0.0145), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide, map: paint(840, 1200, (g, w, h) => {
        const d = g.createLinearGradient(0, 0, w * 0.5, h); d.addColorStop(0, `rgba(26,23,19,${i === 1 ? 0.42 : 0.6})`); d.addColorStop(1, `rgba(26,23,19,${i === 1 ? 0.66 : 0.78})`);
        g.fillStyle = d; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 14); g.fill();
        const e = g.createLinearGradient(0, 0, w, h); e.addColorStop(0, "rgba(255,250,235,.95)"); e.addColorStop(0.35, "rgba(255,250,235,.12)"); e.addColorStop(0.7, "rgba(255,250,235,.08)"); e.addColorStop(1, "rgba(255,250,235,.7)");
        g.strokeStyle = e; g.lineWidth = 4; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 12); g.stroke(); g.globalAlpha = 0.35; g.lineWidth = 2; g.strokeRect(28, 28, w - 56, h - 56); g.globalAlpha = 1;
        g.fillStyle = cf; g.type(76); g.fillText(c.name, 66, 152, w - 270); g.type(148); g.fillText(c.price, 60, 328, w - 120); g.type(38, 600, false); g.fillText(`a month, ${c.per}`, 66, 394, w - 132);
        c.items.forEach((t, j) => { const y = 494 + j * 100; g.globalAlpha = 0.28; g.fillRect(66, y - 58, w - 132, 2); g.globalAlpha = 1; g.type(42, 500, false); g.fillText(t, 66, y + 6, w - 132); }); logo(g, w - 184, 62, 112, INK, CREAM);
      }) })); text.renderOrder = 8; mesh.geometry.computeBoundingSphere(); text.geometry.computeBoundingSphere(); mesh.add(text);
      mark(mesh, `card:${i}`); mesh.renderOrder = 7; scene.add(mesh);
      return { mesh, text, roll: -1, t: 0, pos: V(0, 0, 0), scale: 1, tilt: 0 };
    });
    return { id, set, root, lid, cards, glass, plainG, body, collar, k: 0, open: 0, up: 0, drop: null, x: n === 0 ? -0.78 : 0.78 };
  });
  const veil = new T.Mesh(new T.PlaneGeometry(60, 40), new T.MeshBasicMaterial({ color: "#12110f", transparent: true, opacity: 0, depthWrite: false })); veil.position.set(0, 1, 3.6); veil.renderOrder = 6; veil.raycast = () => {}; scene.add(veil);

  await breathe();
  /* ---------- the mascot ---------- */
  let peekP = 0, peekD = 0, buzz = 0, typed = 0;
  const pal = makeMascot({ scene, lite, calm, badge: paint(96, 96, (g) => { g.fillStyle = INK; g.type(70, 800); g.textAlign = "center"; g.fillText("K", 48, 74); }), act: (what) => {
    if (what === "open:plans") peekP = 1; if (what === "close:plans") peekP = 0; if (what === "open:diaries") peekD = 1; if (what === "close:diaries") peekD = 0;
    if (what === "camera") zoom = 1; if (what === "globe") spin = 7; if (what === "phone") buzz = 1; if (what === "keys") typed = 1;
  } });
  const nudge = $("#nudge"); let nudged = "";

  await breathe();
  /* ---------- where we are ---------- */
  let pack = null, sel = -1, page = null, lidGo = false, fan = false, openGo = false, run = 0, shown = false, hover = "";
  const say = $("#say"), tell = $("#tell"), keys = $("#keys"), back = $("#back"), sides = $("#sides"), tube = $("#tube");
  const later = (ms, fn) => { const id = run; setTimeout(() => { if (id === run) { fn(); busy = performance.now(); } }, calm ? 0 : ms); };
  const button = (label, act, hot) => { const b = document.createElement("button"); b.type = "button"; b.className = `btn${hot ? " hot" : ""}`; b.dataset.act = act; b.textContent = label; return b; };
  function show() {
    const names = pack ? pack.set.cards.map((c) => c.name) : [], s = slides[slide], r = reels[reel];
    const view = {
      home: ["", touch && box.clientWidth < box.clientHeight ? "Swipe to look around" : "", [["YouTube", "screen", 1], ["Reels", "reels"], ["Progress", "mac"], ["Client diaries", "diaries"], ...(notes.length ? [[own ? "Notes" : "Reviews", "reviews"]] : []), ["Plans", "plans"]], ""],
      screen: ["", "", [[inFrame ? "Play this video" : "Play with sound", "play", 1]], "Back to the studio"],
      mac: ["", "", [["Overview", "tab:overview"], ["Reels", "tab:reels"], ["YouTube", "tab:youtube"]].map((b) => [...b, b[1] === `tab:${dash.tab}`]), "Back to the studio"],
      reels: ["", `${r.who}: ${r.title}`, r.ig ? [["Play this reel", "sound", 1]] : [[sound ? "Stop" : "Play with sound", "sound", 1]], "Back to the studio"],
      reviews: [own ? "My notes on clients" : "What clients say", "", [], "Back to the studio"],
      diaries: ["Pick a client diary", "", books.map((b, i) => [b.d.name, `diary:${i}`]), "Close the drawer"],
      diary: ["", "", page && reels.some((x) => x.slug === page.d.slug) ? [["Watch their reels", "theirs", 1]] : [], "Put the diary back"],
      plans: ["Pick a bottle", "", packs.map((p) => [p.set.pack, `pack:${p.id}`]), "Close the drawer"],
      pack: [pack?.set.note, "", names.map((n, i) => [n, `card:${i}`]), "Put the bottle back"],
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
    if (!["light", "globe", "vol", "pal", "camera"].includes(name)) peekP = peekD = 0;
    const [what, arg] = name.split(":");
    if (what === "light") { blue = 1 - blue; document.documentElement.dataset.light = blue ? "cool" : "warm"; return; }
    if (what === "globe" || what === "vol") return;
    if (what === "pal") { if (pal.carrying) return go(pal.carrying); pal.giggle(); return; }
    if (what === "camera") { zoom = 1; return; }
    if (what === "play") {
      const f = slides[slide].f;
      if (inFrame) { const a = Object.assign(document.createElement("a"), { href: `https://www.youtube.com/watch?v=${f[0]}`, target: "_blank", rel: "noopener" }); a.click(); return; }
      run++; playTube(false); return;
    }
    if (what === "tab") { dash.open(arg); return; }
    if (what === "sound") { const r = reels[reel]; if (r.ig) playReel(r.ig, r.title); else { drawTall(!sound); } show(); return; }
    if (what === "book") { if (sel >= 0) book(pack.set.cards[sel].name); return; }
    if (what === "theirs") { const i = reels.findIndex((x) => x.slug === page.d.slug); run++; openGo = false; page = null; reel = i; stage = "reels"; drawTall(); show(); return; }
    if (what === "screen") { if (stage === "screen") return go("play"); if (stage !== "home") return; stage = "screen"; preview(); }
    else if (what === "mac") { if (stage !== "home") return; stage = "mac"; dash.play(); }
    else if (what === "reels") { if (stage === "reels") return go("sound"); if (stage !== "home") return; stage = "reels"; if (lite) drawTall(); }
    else if (what === "reviews" || what === "diaries" || what === "plans") { if (stage !== "home") return; stage = what; }
    else if (what === "diary") { if (stage === "home") stage = "diaries"; else if (stage === "diaries") { run++; pack = null; sel = -1; lidGo = fan = false; stage = "diary"; page = books[+arg]; openGo = false; later(750, () => { openGo = true; }); } else return; }
    else if (what === "pack") { if (stage === "home") stage = "plans"; else if (stage === "plans") { run++; page = null; stage = "pack"; pack = packs.find((p) => p.id === arg); sel = -1; lidGo = fan = false; later(850, () => { lidGo = true; }); later(1400, () => { fan = true; }); } else return; }
    else if (what === "card") { if (stage !== "pack" && stage !== "card") return; run++; lidGo = fan = true; sel = +arg; stage = "card"; }
    else if (what === "back") {
      run++; stopTube();
      if (sound) drawTall();
      if (stage === "card") { stage = "pack"; sel = -1; }
      else if (stage === "pack") { stage = "plans"; fan = false; later(550, () => { lidGo = false; }); later(950, () => { pack = null; }); }
      else if (stage === "diary") { stage = "diaries"; openGo = false; later(450, () => { page = null; }); }
      else { const was = stage; stage = "home"; if (lite && was === "reels") drawTall(); pack = page = null; sel = -1; lidGo = fan = openGo = false; }
    }
    show();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) go(b.dataset.act); });
  back.addEventListener("click", () => go("back"));
  $("#left").addEventListener("click", () => turn(-1)); $("#right").addEventListener("click", () => turn(1));
  box.addEventListener("keydown", (e) => { if (e.key === "Escape" && stage !== "home") go("back"); if (!sides.hidden && e.key === "ArrowLeft") turn(-1); if (!sides.hidden && e.key === "ArrowRight") turn(1); });

  /* ---------- pointer ---------- */
  const ray = new T.Raycaster(), at = new T.Vector2(9, 9), drift = V(0, 0, 0);
  ray.layers.enable(1); ray.layers.enable(2);
  let spin = 0, zoom = 0, startX = null, clockAt = 0;
  const targets = { home: () => scene.children, screen: () => [main], mac: () => [mac], reels: () => [tall, ...scene.children.filter((o) => o.isGroup && o !== main)], diaries: () => books.map((b) => b.g), plans: () => packs.map((p) => p.root), pack: () => pack ? pack.cards.map((c) => c.mesh) : [], card: () => pack ? pack.cards.map((c) => c.mesh) : [], reviews: () => notes.map((n) => n.pivot), diary: () => [] };
  const pickAt = (e) => {
    const r = canvas.getBoundingClientRect(); at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(at, cam);
    return ray.intersectObjects(targets[stage](), true).find((h) => !h.object.isPoints && h.object.renderOrder !== 1 && h.object.renderOrder !== 4 && h.object.renderOrder !== 5)?.object.userData.act || "";
  };
  let grab = null, tip = 0, twist = null, lift = false, liftAt = 0;
  const plane = new T.Plane(new T.Vector3(0, 0, 1), -1.5), spot = V(0, 0, 0);
  const palPoint = (e) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); return ray.ray.intersectPlane(plane, spot); };
  canvas.addEventListener("touchstart", (e) => { if (lift) e.preventDefault(); }, { passive: false });
  canvas.addEventListener("touchmove", (e) => { if (lift) e.preventDefault(); }, { passive: false });
  const macUV = (e) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); return ray.intersectObject(macFace)[0]?.uv; };
  let slideX = null, swiped = 0;
  canvas.addEventListener("pointermove", (e) => {
    if (lift) { const q = palPoint(e); if (q) { if (!pal.held && Math.hypot(e.clientX - lift.x, e.clientY - lift.y) > 6) pal.grab(); if (pal.held) pal.drag(q); } canvas.style.cursor = "grabbing"; return; }
    if (stage === "mac") { const uv = macUV(e); canvas.style.cursor = uv && dash.move(uv.x, 1 - uv.y) ? "pointer" : ""; if (!uv) dash.leave(); return; }
    if (e.pointerType === "touch" && !twist && !grab) { if (slideX !== null && stage === "home" && aspect < 1) { near = true; panTo = Math.max(-3.1, Math.min(3.3, panTo - (e.clientX - slideX) * 5.6 / canvas.clientWidth)); slideX = e.clientX; } return; }
    if (twist) { setVolume(volume + (e.clientX - twist.x - e.clientY + twist.y) * 0.006); twist = { x: e.clientX, y: e.clientY }; return; }
    if (grab) { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; ball.rotation.y += dx * 0.011; tip = Math.max(-0.7, Math.min(0.7, tip + dy * 0.006)); spin = dx * 0.5; grab = { x: e.clientX, y: e.clientY }; return; }
    const was = hover; hover = pickAt(e); canvas.style.cursor = hover === "globe" || hover === "pal" ? "grab" : hover === "vol" ? "ew-resize" : hover ? "pointer" : "";
    if (was !== hover) busy = performance.now();
    if (hover === "reviews") notes.forEach((n) => { if (was !== "reviews") n.wig = 1; });
  });
  canvas.addEventListener("pointerleave", () => { hover = ""; at.set(0, 0); });
  canvas.addEventListener("pointerdown", (e) => { startX = slideX = e.clientX; if (stage === "mac") return; const on = pickAt(e); if (on === "pal" && stage === "home") { lift = { x: e.clientX, y: e.clientY }; liftAt = 0; canvas.setPointerCapture(e.pointerId); return; } if (on === "vol") { twist = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } if (on === "globe") { grab = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; } });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, (e) => {
    // a finger swipe never becomes a click, so it is read here
    if (e.pointerType === "touch") { const dx = e.clientX - (startX ?? e.clientX); if (n === "pointerup" && !grab && !twist && !sides.hidden && Math.abs(dx) > 40) { startX = null; swiped = performance.now(); turn(dx < 0 ? 1 : -1); } at.set(0, 0); hover = ""; }
    if (lift) { liftAt = pal.held ? performance.now() : 0; pal.drop(); lift = false; }
    slideX = grab = twist = null; canvas.style.cursor = "";
  });
  canvas.addEventListener("click", (e) => {
    const dx = startX === null ? 0 : e.clientX - startX; startX = null;
    if (performance.now() - swiped < 400 || performance.now() - liftAt < 300) return;
    if (stage === "mac") { const uv = macUV(e); if (uv) dash.click(uv.x, 1 - uv.y); return; }
    if (stage === "home" && Math.abs(dx) > 10) return;
    if (Math.abs(dx) > 40 && !sides.hidden) return turn(dx < 0 ? 1 : -1);
    const a = pickAt(e); if (a) go(a === `card:${sel}` && stage === "card" ? "book" : a);
  });

  await breathe();
  /* ---------- camera ---------- */
  const eye = V(0, 0, 0), look = V(0, 0, 0), wantEye = V(0, 0, 0), wantLook = V(0, 0, 0), SHOW = V(0, 1.3, 4.9);
  // It opens close on the screen, then pulls back until the whole room is in view. On a phone a sideways swipe looks around.
  let aspect = 1, opening = !calm, near = false, pan = 0, panTo = 0, slow = 0;
  scene.updateMatrixWorld(true);
  const macTo = macFace.getWorldDirection(V(0, 0, 0)), macAt = macFace.getWorldPosition(V(0, 0, 0)); macAt.y -= 0.02;
  const frame = () => {
    const s = aspect < 1;
    const [c, d, w, h] = {
      home: opening ? [V(-0.25, s ? 1.4 : 1.7, 0), V(0, 0.05, 1), s ? 4.6 : 5.4, 3.4] : [V(s ? 0.02 + pan : -0.1, s ? 1.2 : 1.6, 0), V(0, s ? 0.2 : 0.12, 1), s ? (near ? 5.6 : 9.7) : 10.6, 6.5],
      screen: [V(MS.x, MS.y - (s ? 0.1 : 0.2), MS.z), V(0, 0, 1), s ? 4.55 : 4.9, s ? 4.4 : 4],
      mac: [macAt, macTo, s ? 1.98 : 2.3, s ? 2.6 : 2.02],
      reels: [V(TS.x + (s ? 0 : 0.42), TS.y - 0.58, TS.z), V(Math.sin(TR) * 0.55, 0.03, Math.cos(TR)), s ? 1.9 : 3.6, 4.5],
      reviews: [V(-3.5, 3.4, -2.2), V(0.12, 0.02, 1), s ? 2.3 : 4, s ? 4 : 3],
      diaries: [V(-3.55, -0.5, 2.55), V(0, 1.55, 1), s ? 3.1 : 4.4, 3.4],
      plans: [V(0, -0.5, 2.6), V(0, 1.5, 1), s ? 3.3 : 4.8, 3.4],
      diary: [SHOW, V(0, 0, 1), s ? 2.06 : 2.7, s ? 3.1 : 2.12],
    }[stage] || [SHOW, V(0, 0.02, 1), s ? 2.5 : 4.2, s ? 4 : 3.5];
    const tan = Math.tan(cam.fov * Math.PI / 360);
    wantLook.copy(c); wantEye.copy(d).normalize().multiplyScalar(Math.max(h / 2 / tan, w / 2 / (tan * aspect))).add(c);
  };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; ratio = Math.max(0.7, sharp() * slower); gl.setPixelRatio(ratio); gl.setSize(w, h, false); aspect = w / h; cam.aspect = aspect; scene.fog.near = aspect < 1 ? 34 : 16; scene.fog.far = aspect < 1 ? 80 : 34; cam.updateProjectionMatrix(); busy = performance.now(); };
  new ResizeObserver(size).observe(box); size(); frame(); look.copy(wantLook); eye.copy(wantEye);

  /* ---------- motion ---------- */
  const damp = (a, b, rate, dt) => calm || (lite && Math.abs(a - b) < 0.002) ? b : a + (b - a) * (1 - Math.exp(-rate * dt)), ease = (x) => x * x * (3 - 2 * x);
  const flat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), up = new T.Quaternion(), A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), qb = new T.Quaternion(), eu = new T.Euler();
  let pullP = 0, pullD = 0, shownAt = performance.now(), ease1 = 0;
  function move(dt, now) {
    const t = now / 1000, s = aspect < 1;
    frame();
    for (const k of ["x", "y", "z"]) { eye[k] = damp(eye[k], wantEye[k], now < slow ? 1.5 : 2.9, dt); look[k] = damp(look[k], wantLook[k], now < slow ? 1.5 : 2.9, dt); }
    pan = damp(pan, near ? panTo : 0, 6, dt);
    const sway = Math.abs(at.x) > 1 || calm || stage === "screen" || stage === "mac" ? 0 : stage === "home" ? 1 : 0.4;
    drift.x = damp(drift.x, at.x * 0.13 * sway, 2, dt); drift.y = damp(drift.y, at.y * 0.06 * sway, 2, dt);
    cam.position.copy(eye).add(drift); if (!calm && !lite && stage === "home") cam.position.x += Math.sin(t * 0.25) * 0.04;
    cam.lookAt(look);

    const showing = ["pack", "card", "diary"].includes(stage);
    const home = stage === "home"; pullP = damp(pullP, ["plans", "pack", "card"].includes(stage) ? 1.95 : home && peekP ? 1.02 : home && hover === "plans" ? 0.07 : 0, 4, dt); planTray.position.z = pullP;
    pullD = damp(pullD, ["diaries", "diary"].includes(stage) ? 2.1 : home && peekD ? 1.02 : home && hover === "diaries" ? 0.07 : 0, 4, dt);
    glowIn = damp(glowIn, home && (peekP || peekD) ? 3.2 : 0, 4, dt); diaryTray.position.z = pullD;
    veil.material.opacity = damp(veil.material.opacity, showing ? 0.74 : 0, 3.5, dt); veil.visible = veil.material.opacity > 0.01;

    taskIn = damp(taskIn, stage === "plans" || stage === "diaries" ? 13 : stage === "diary" ? 5 : 0, 4, dt);
    if (home && zoom > 0.02) { spare.color.set("#fff6e4"); spare.intensity = zoom * 90; spare.position.set(-2, 0.75, 1.7); }
    else if (home) { spare.color.set("#ffc876"); spare.intensity = glowIn; spare.position.set(peekD ? -3.6 : -0.7, -0.72, 2.1); }
    else { spare.color.set("#fff0d4"); spare.intensity = taskIn; spare.position.set(stage === "diaries" ? -3.2 : 0, 2.2, 4.4); }
    for (const b of books) {
      const mine = b === page; b.k = damp(b.k, mine && stage === "diary" ? 1 : 0, 3.4, dt); b.open = damp(b.open, mine && openGo ? 1 : 0, 3.6, dt); b.up = damp(b.up, stage === "diaries" && hover === `diary:${books.indexOf(b)}` ? 0.06 : 0, 7, dt);
      const k = ease(Math.min(1, b.k)), o = ease(Math.min(1, b.open));
      b.g.visible = pullD > 0.02 || b.k > 0.01;
      A.set(-3.55 + b.x, -0.9 + b.up, b.z + pullD); C.copy(SHOW); C.y += 0.02 + (calm || lite ? 0 : Math.sin(t * 1.1) * 0.012);
      b.g.position.lerpVectors(A, C, k); b.g.position.y += Math.sin(k * Math.PI) * 0.6;
      b.g.quaternion.slerpQuaternions(flat, up, k);
      b.g.scale.setScalar(1 + k * 0.24);
      b.root.position.x = -BW / 2 * (1 - o); b.lid.rotation.y = -o * 3.08;
    }
    for (const p of packs) {
      const mine = p === pack && ["plans", "pack", "card"].includes(stage); p.k = damp(p.k, mine ? 1 : 0, 3.6, dt); p.open = damp(p.open, mine && lidGo ? 1 : 0, 5, dt); p.up = damp(p.up, stage === "plans" && hover === `pack:${p.id}` ? 0.06 : 0, 7, dt);
      const k = ease(Math.min(1, p.k)); p.root.visible = pullP > 0.02 || p.k > 0.01; p.body.material = p.collar.material = !lite && ["plans", "pack", "card"].includes(stage) ? p.glass : p.plainG;
      A.set(p.x, -0.95 + PD / 2 + p.up, 1.34 + pullP); B.copy(SHOW).add(C.set(0, fan && mine ? (s ? -2.05 : -1.95) : -0.76, -0.2)); p.drop = p.drop ? p.drop.lerp(B, calm ? 1 : 1 - Math.exp(-4 * dt)) : B.clone();
      p.root.position.lerpVectors(A, p.drop, k); p.root.position.y += Math.sin(k * Math.PI) * 0.7; p.root.quaternion.slerpQuaternions(flat, up, k);
      { const o = ease(Math.min(1, p.open)); p.lid.position.set(o * 0.66, NECK + Math.sin(o * Math.PI) * 0.5 - o * 0.42, o * 0.22); p.lid.rotation.set(o * 0.4, 0, -o * 1.5); } p.root.updateMatrixWorld();
      p.cards.forEach((c, i) => {
        const goal = mine && fan ? 1 : 0; c.t = damp(c.t, goal, goal ? 3.4 - i * 0.35 : 6, dt); c.mesh.material.transmission = goal || c.t > 0.02 ? Math.min(1, c.t * 1.6) : 0; c.mesh.visible = p.root.visible && (p.k > 0.004 || c.t > 0.01 || stage === "plans");
        const zin = (1 - i) * 0.1; A.set((i - 1) * 0.13, 0.6, (i === 1 ? -0.09 : 0.05)); p.root.localToWorld(A); B.set(0, 2.05, 0); p.root.localToWorld(B);
        const o = i - 1, gap = s ? 0.56 : 1.24; let goalS, tilt;
        if (sel === i) { C.set(0, s ? 0.3 : 0.16, 0.75); goalS = s ? 1.32 : 1.22; tilt = 0; }
        else if (sel >= 0) { const q = o === 0 ? (sel === 0 ? 1 : -1) : o; C.set(q * (s ? 0.95 : 1.62), 0.12, -0.35 - Math.abs(o) * 0.05); goalS = 0.92; tilt = -q * 0.1; }
        else { C.set(o * gap, 0.2 - Math.abs(o) * (s ? 0.09 : 0.05) + (hover === `card:${i}` ? 0.045 : 0), s ? -Math.abs(o) * 0.1 : 0); goalS = s ? 1.12 : 1.14; tilt = -o * (s ? 0.13 : 0.045); }
        c.pos.lerp(C, calm ? 1 : 1 - Math.exp(-6 * dt)); c.scale = damp(c.scale, goalS, 6, dt); c.tilt = damp(c.tilt, tilt, 6, dt);
        C.copy(SHOW).add(c.pos); if (!calm && !lite) C.y += Math.sin(t * 0.9 + i * 1.7) * 0.014;
        const fly = ease(Math.max(0, (c.t - 0.45) / 0.55)); A.lerp(B, ease(Math.min(1, c.t / 0.45))); c.mesh.position.lerpVectors(A, C, fly);
        qb.setFromEuler(eu.set(-at.y * 0.035 * (Math.abs(at.y) > 1 || calm ? 0 : 1), (Math.abs(at.x) > 1 || calm ? 0 : at.x * 0.06) + Math.sin(fly * Math.PI) * 0.9, c.tilt)); c.mesh.quaternion.slerpQuaternions(p.root.quaternion, qb, fly);
        c.mesh.scale.setScalar(0.62 + (c.scale - 0.62) * fly); { const roll = 1 - ease(Math.min(1, Math.max(0, (c.t - 0.5) / 0.48))), q = roll < 0.004 ? 0 : roll; if (Math.abs(q - c.roll) > 0.003 || (q === 0 && c.roll !== 0)) { c.roll = q; curl(c.mesh.geometry, q); curl(c.text.geometry, q); } }
      });
    }
    if (shine) shine.visible = ease1 < 2 && ["home", "screen", "reels", "mac"].includes(stage);
    if (!calm && stage === "home" && now - shownAt > (lite ? 9000 : 5200)) { shownAt = now; slide = (slide + 1) % slides.length; drawMain(); picture(filmPic((slide + 1) % slides.length)); }
    if (!calm && dash.busy) dash.step(dt);
    if (!calm) speakers.forEach((o) => o.cones.forEach((c, k) => { c.scale.y = 1 + (sound || (!tube.hidden && !tube.classList.contains("quiet")) ? Math.sin(t * (k ? 61 : 37)) * 0.16 * volume : 0); }));
    // the mascot, his speech bubble and the things he touches
    if (home && !opening && shownAt < now + 1200) pal.start(); else if (!home) pal.rest();
    pal.root.visible = ["home", "screen", "reels"].includes(stage);
    A.set((Math.abs(at.x) > 1 ? 0.1 : at.x) * 5 * Math.min(1.6, aspect), 1.4 + (Math.abs(at.y) > 1 ? 0 : at.y) * 2.6, 6); pal.update(dt, t, A);
    { const say2 = home && !opening ? pal.talk : ""; if (say2 !== nudged) { nudged = say2; if (say2) nudge.textContent = say2; nudge.classList.toggle("on", !!say2); keys.querySelector('[data-act="plans"]')?.classList.toggle("glow", pal.carrying === "plans"); keys.querySelector('[data-act="diaries"]')?.classList.toggle("glow", pal.carrying === "diaries"); }
      if (nudged) { cam.updateMatrixWorld(); pal.head(B).project(cam); const w = box.clientWidth, h = box.clientHeight, half = nudge.offsetWidth / 2 + 8; nudge.style.transform = `translate(${Math.min(w - half, Math.max(half, (B.x + 1) / 2 * w)).toFixed(1)}px, ${Math.max(136, (1 - B.y) / 2 * h).toFixed(1)}px)`; } }
    if (!calm) { buzz *= Math.exp(-2.2 * dt); phone.rotation.y = -0.2 + Math.sin(t * 46) * 0.035 * buzz; typed *= Math.exp(-1.1 * dt); kb.position.y = 0.03 + Math.abs(Math.sin(t * 24)) * 0.006 * typed; }
    // the living bits
    if (!calm) {
      moving.forEach((m) => { m.uniforms.t.value = t; });
      fire.quaternion.copy(cam.quaternion); candle.intensity = 1.1 + Math.sin(t * 11) * 0.09 + Math.sin(t * 23.7) * 0.07;
      if (!grab) { spin = damp(spin, lite ? 0 : 0.12, 1.1, dt); ball.rotation.y += spin * dt; } ball.rotation.x = damp(ball.rotation.x, tip, 9, dt);
      zoom *= Math.exp(-7 * dt);
      if (now - clockAt > 1000) { clockAt = now; setClock(); }
      notes.forEach((n, i) => { n.wig *= Math.exp(-1.6 * dt); n.pivot.rotation.z = n.rz + (lite ? n.wig * Math.sin(t * 9) * 0.03 : Math.sin(t * 0.9 + i * 1.9) * 0.006); });
    } else fire.quaternion.copy(cam.quaternion);
    glowNow.lerp(glowTo.set(GLOW[blue]), calm ? 1 : 1 - Math.exp(-4 * dt)); wash.color.copy(glowNow); face.color.lerp(faceTo, calm ? 1 : 1 - Math.exp(-2.5 * dt)); tallLight.color.lerp(tallTo, calm ? 1 : 1 - Math.exp(-2.5 * dt)); barM.color.copy(glowNow); hexes.forEach((m) => m.color.copy(glowNow).multiplyScalar(0.92)); under.material.color.copy(glowNow).multiplyScalar(0.8);
    // the YouTube player sits exactly on the big screen
    if (!tube.hidden) {
      cam.updateMatrixWorld(); A.set(-MW / 2, MH / 2, 0.056).add(MS).project(cam); B.set(MW / 2, -MH / 2, 0.056).add(MS).project(cam);
      const w = box.clientWidth, h = box.clientHeight; Object.assign(tube.style, { left: `${(A.x + 1) / 2 * w}px`, top: `${(1 - A.y) / 2 * h}px`, width: `${(B.x - A.x) / 2 * w}px`, height: `${(A.y - B.y) / 2 * h}px` });
    }
  }

  // everything that never moves becomes a handful of meshes; drawers, phone, speakers and screens are joined within themselves
  { const own = [planTray, diaryTray, phone, main, tall], leave = [...own, mac, kb, phones, ...speakers.map((o) => o.g), ball, ...hands, fire, cone, veil, shade, pal.root, ...notes.map((n) => n.pivot), ...books.map((b) => b.g), ...packs.map((p) => p.root), ...packs.flatMap((p) => p.cards.map((c) => c.mesh))];
    own.forEach((g) => bake(g, [g])); speakers.forEach((o) => bake(o.g, [o.g], [...o.cones, o.knobG, ...o.leds])); bake(scene, [...scene.children], leave); }
  // small detail lives on its own layer: the camera sees it, the mirror does not
  cam.layers.enable(1); pal.root.traverse((o) => { if (o.geometry?.isInstancedBufferGeometry) o.layers.set(1); }); scene.traverse((o) => { if (o.isInstancedMesh && o !== caps) o.layers.set(1); }); books.forEach((b) => b.g.traverse((o) => o.layers.set(1)));
  /* ---------- loop, only while on screen ---------- */
  // build the shaders before they are needed: the room before the first frame, the bottle glass while nobody is looking
  const soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 2500))]);
  // one small job per quiet moment, so opening a drawer has nothing left to load
  const uncork = () => {
    const tiny = new T.WebGLRenderTarget(4, 4), roots = [...packs.map((p) => p.root), ...packs.flatMap((p) => p.cards.map((c) => c.mesh)), ...books.map((b) => b.g)];
    const dressed = (fn) => () => {
      const old = packs.map((p) => p.body.material);
      packs.forEach((p) => { p.body.material = p.collar.material = p.glass; p.cards.forEach((c) => { c.mesh.material.transmission = 1; }); });
      try { fn(); } finally { gl.setRenderTarget(null); packs.forEach((p, i) => { p.body.material = p.collar.material = old[i]; p.cards.forEach((c) => { c.mesh.material.transmission = c.t > 0.02 ? Math.min(1, c.t * 1.6) : 0; }); }); }
    };
    const maps = new Set(); roots.forEach((r) => r.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture && v.image) maps.add(v); }));
    const upload = (list) => () => {
      const off = [], seen = list.map((r) => r.visible); list.forEach((r) => { r.visible = true; r.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; off.push(o); } }); });
      try { gl.setRenderTarget(tiny); gl.render(scene, cam); } finally { gl.setRenderTarget(null); list.forEach((r, i) => { r.visible = seen[i]; }); off.forEach((o) => { o.frustumCulled = true; }); }
    };
    const jobs = [dressed(() => { gl.setRenderTarget(tiny); gl.compile(scene, cam); }), dressed(() => gl.compile(scene, cam)), ...[...maps].map((t) => () => gl.initTexture(t)), ...books.map((b) => upload([b.g])), dressed(upload(roots.slice(0, packs.length))), () => tiny.dispose()];
    const next = () => { if (!jobs.length) return; if (stage === "home" && shown) try { jobs.shift()(); } catch (e) { console.warn("Early load skipped:", e); jobs.length = 0; } setTimeout(() => (window.requestIdleCallback || setTimeout)(next, { timeout: 400 }), 60); };
    next();
  };
  let last = 0, id = 0, warm = 0, was = 0, pace = 16, calmed = 0;
  // phones draw 30 times a second, and nothing is drawn while the page is scrolling or once the reels cover the room
  let rolling = 0, covered = false; if (lite) pal.thin(0.5);
  addEventListener("scroll", () => { covered = -box.parentElement.getBoundingClientRect().top > box.offsetHeight * 0.84; if (lite && scrollY > 4) rolling = performance.now() + 160; }, { passive: true });
  /* Phones: once nothing in the room moves, the room becomes one picture with its depth kept. Then each frame draws that
     picture and only what is alive on top of it: the mascot, the screens, the flame and the clock hands. */
  const live = [pal.root, fire, motes, mainFace, tallFace, macFace, ...hands], liveCam = lite ? new T.PerspectiveCamera() : null; let shot = null, print = "", same = 0, seenMac = -1;
  const plate = lite ? new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { pic: { value: null }, deep: { value: null }, size: { value: new T.Vector2() } }, vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "uniform sampler2D pic;uniform highp sampler2D deep;uniform vec2 size;void main(){vec2 q=gl_FragCoord.xy/size;gl_FragColor=vec4(texture2D(pic,q).rgb,1.);gl_FragDepth=texture2D(deep,q).r;}", depthFunc: T.AlwaysDepth, toneMapped: false, fog: false })) : null;
  if (lite) {
    plate.frustumCulled = false; plate.renderOrder = -99; plate.raycast = () => {}; plate.layers.set(3); scene.add(plate); liveCam.layers.set(3);
    live.forEach((r) => r.traverse((o) => o.layers.enable(3))); scene.traverse((o) => { if (o.isLight) o.layers.enable(3); });
  }
  const blank = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }), at4 = (v) => v.toFixed(3);
  // everything that can change the look of the still parts, as one line of text
  const mood = () => [stage, sel, hover, busy, canvas.width, canvas.height, volume, sound, blue, pal.root.visible, ...cam.position.toArray().map(at4), ...cam.quaternion.toArray().map(at4), at4(pullP), at4(pullD), at4(glowIn), at4(taskIn), at4(zoom), at4(ball.rotation.y), at4(ball.rotation.x), at4(kb.position.y), at4(phone.rotation.y), at4(veil.material.opacity), glowNow.getHexString(), at4(notes.reduce((a, n) => a + n.wig, 0)), ...books.map((b) => at4(b.k + b.open + b.up)), ...packs.map((p) => at4(p.k + p.open + p.up + p.cards.reduce((a, c) => a + c.t + c.scale + c.tilt + c.pos.x + c.pos.y + c.pos.z, 0)))].join();
  const snap = () => {
    const w = canvas.width, h = canvas.height, hide = (list) => { const on = list.filter((o) => o.visible); on.forEach((o) => { o.visible = false; }); return () => on.forEach((o) => { o.visible = true; }); };
    if (!shot || shot.w !== w || shot.h !== h) {
      shot?.pic.dispose(); shot?.deep.dispose(); shot?.deep.depthTexture.dispose();
      shot = { w, h, pic: new T.FramebufferTexture(w, h), deep: new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) }) };
      plate.material.uniforms.pic.value = shot.pic; plate.material.uniforms.deep.value = shot.deep.depthTexture; plate.material.uniforms.size.value.set(w, h);
    }
    shot.whole = veil.visible; (shot.cam ??= new T.PerspectiveCamera()).copy(cam, false);
    const back1 = shot.whole ? () => {} : hide(live); gl.shadowMap.needsUpdate = true;
    gl.render(scene, cam); gl.copyFramebufferToTexture(shot.pic);
    if (!shot.whole) {
      const thinOnes = []; scene.traverseVisible((o) => { if (o.isPoints || o.material?.transparent) thinOnes.push(o); });
      const back2 = hide(thinOnes); scene.overrideMaterial = blank; gl.setRenderTarget(shot.deep); gl.render(scene, cam); gl.setRenderTarget(null); scene.overrideMaterial = null; back2();
    }
    back1();
  };
  const drawLive = () => {
    liveCam.copy(shot.cam, false); liveCam.layers.set(3); const bg = scene.background; scene.background = null; gl.autoClear = false;
    gl.render(scene, liveCam); gl.autoClear = true; scene.background = bg;
  };
  // true when the still picture did the job
  const eased = () => {
    if (!lite || warm < 6 || opening) return false;
    const m = mood(); if (m !== print) { print = m; same = 0; return false; }
    if (++same < 3) return false;
    const first = same === 3; if (first) snap();
    if (shot.whole) return true;
    if (first || pal.root.visible || (video && !video.paused) || macTex.version !== seenMac) { seenMac = macTex.version; drawLive(); }
    return true;
  };
  const tick = (now) => {
    id = requestAnimationFrame(tick);
    if (covered || now < rolling) { last = was = now; return; }
    if (lite && !calm && warm > 2 && now - last < 30) return;
    move(Math.min(0.05, (now - last) / 1000 || 0.016), now); last = now;
    if (eased()) { if (++warm === 90) uncork(); was = now; return; }
    if (warm++ < 3 || (now - busy < 2600 && warm % (lite ? 8 : 3) === 0)) gl.shadowMap.needsUpdate = true;
    gl.render(scene, cam);
    if (warm === 90) uncork();
    if (warm === 2) { box.classList.add("ready"); if (opening) setTimeout(() => { opening = false; slow = performance.now() + 4200; busy = slow; shownAt = slow; }, 900); }
    // keep it smooth: if frames run long, draw fewer pixels
    if (warm > 40) { const ms = now - was; if (ms < 200) pace += (ms - pace) * 0.05; if (pace > (lite ? 42 : 25) && now > calmed && ease1 < 4) { ease1++; calmed = now + (lite ? 1500 : 2600); pace = lite ? 33 : 16;
      if (ease1 === 1) { slower = 0.84; size(); } if (ease1 === 2) { if (shine) shine.visible = false; pal.thin(lite ? 0.3 : 0.62); } if (ease1 === 3) { slower = 0.68; size(); motes.visible = false; } if (ease1 === 4) { slower = 0.56; size(); pal.thin(lite ? 0.2 : 0.4); } } }
    was = now;
  };
  if (!lite) await soon(gl.compileAsync(scene, cam));
  else {
    // a phone gets all the time it needs: the welcome text is up and the page scrolls meanwhile
    await Promise.race([gl.compileAsync(scene, cam), new Promise((r) => setTimeout(r, 12000))]);
    const all = [], one = new Map(); scene.traverse((o) => { if ((o.isMesh || o.isPoints) && o !== plate) { all.push([o, o.visible, o.frustumCulled]); const m = [o.material].flat()[0]; if (o.layers.test(cam.layers) && !one.has(m)) one.set(m, o); } });
    const first = [...one.values()]; gl.setScissorTest(true); gl.setScissor(0, 0, 1, 1); all.forEach(([o]) => { o.visible = false; });
    for (let k = 0; k < first.length && !calm; k += 4) { const some = first.slice(k, k + 4); some.forEach((o) => { o.visible = true; o.frustumCulled = false; }); gl.render(scene, cam); some.forEach((o) => { o.visible = false; }); await breathe(); }
    all.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; }); gl.setScissorTest(false);
  }
  new IntersectionObserver(([e]) => {
    shown = e.isIntersecting; cancelAnimationFrame(id);
    if (shown) { last = performance.now(); busy = last; id = requestAnimationFrame(tick); if (!calm) video?.play().catch(() => {}); } else video?.pause();
  }).observe(box);
  setVolume(volume); show();
  built();
  return { go: (name) => { if (stage !== "home") { run++; stopTube(); pack = page = null; sel = -1; lidGo = fan = openGo = false; stage = "home"; } go(name); } };
}
