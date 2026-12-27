// The studio's mascot: a small plush editor who lives on the desk, pokes at things, climbs into the
// drawers and comes back holding a plan or a diary. Pick him up by the hair.
import * as T from "three";

const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (x) => x * x * (3 - 2 * x);

// Every hair is its own strand: a thin ribbon that always turns its edge to the camera, bends under
// its own weight, and is lit by the body it grows from. Two attributes per root, one shared shape.
const STRAND = `
 vec3 hC(float u){ float L = aLen * uLen; vec3 d = normalize(aNorm + (aRnd.xyz - .5) * uMess); vec3 b = (vec3(0., -1., 0.) * uDrop + uWind) * (.7 + .6 * aRnd.w) + (aRnd.yzx - .5) * .34; return aRoot + d * L * u + b * L * u * u * .62; }`;
const LOCK = `
 vec3 hC(float u){ float h = aLen * uLen; vec3 up = aRoot * vec3(1. - .3 * u, 1., 1. - .3 * u) + vec3(0., h * (1.62 * u - .84 * u * u), 0.); vec3 side = vec3(aNorm.x, 0., aNorm.z) * u * u * 1.12; vec3 w = vec3(sin(u * 7. + aRnd.x * 6.3), 0., cos(u * 6. + aRnd.y * 6.3)) * .006 * u * (1. - uPull); vec3 rest = up + side + w + uWind * u * u * .06; vec2 od = normalize(aNorm.xz + vec2(.0001)); float a1 = min(u / .6, 1.), a2 = max(0., (u - .6) / .4); vec3 fist = vec3((aRnd.x - .5) * .034, .235 + (aRnd.y - .5) * .03, (aRnd.z - .5) * .034);
 vec3 held = mix(aRoot, fist, a1) + vec3(aRoot.x, 0., aRoot.z) * sin(a1 * 3.14159) * .34; held += vec3(od.x * a2 * (.07 + .07 * aRnd.w), .075 * a2 - .165 * a2 * a2 * (.7 + .5 * aRnd.x), od.y * a2 * (.06 + .06 * aRnd.w)) + uWind * a2 * .03; return mix(rest, held, uPull); }`;
const OPT = { color: "#fff", len: 1, width: 0.0017, mess: 0.55, drop: 0.7, rough: 0.82, seg: 4, lock: false, dark: 0.5 };
function strands(list, options) {
  const o = { ...OPT, ...options }, n = list.length, geo = new T.InstancedBufferGeometry(), pos = [], idx = [];
  for (let k = 0; k <= o.seg; k++) pos.push(-1, k / o.seg, 0, 1, k / o.seg, 0);
  for (let k = 0; k < o.seg; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(new Float32Array(pos.length).fill(0.577), 3)); geo.setIndex(idx); geo.instanceCount = n;
  const A = (name, size, get) => { const a = new Float32Array(n * size); list.forEach((h, k) => get(h).forEach((v, q) => { a[k * size + q] = v; })); geo.setAttribute(name, new T.InstancedBufferAttribute(a, size)); };
  A("aRoot", 3, (h) => h.p); A("aNorm", 3, (h) => h.n); A("aTint", 3, (h) => h.c); A("aLen", 1, (h) => [h.l]); A("aRnd", 4, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  const u = { uLen: { value: o.len }, uWidth: { value: o.width }, uMess: { value: o.mess }, uDrop: { value: o.drop }, uWind: { value: V(0, 0, 0) }, uPull: { value: 0 }, uDark: { value: o.dark } };
  const m = new T.MeshStandardMaterial({ color: o.color, roughness: o.rough, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nattribute vec3 aRoot, aNorm, aTint; attribute float aLen; attribute vec4 aRnd; uniform float uLen, uWidth, uMess, uDrop, uPull; uniform vec3 uWind; varying vec3 vTint; varying float vU;${o.lock ? LOCK : STRAND}`)
      .replace("#include <beginnormal_vertex>", `vec3 hTan = normalize(hC(position.y + .02) - hC(position.y - .02 + .0001)); vec3 objectNormal = normalize(${o.lock ? "vec3(aRoot.x * 9. + aNorm.x * 3., .55, aRoot.z * 9. + .5)" : "aNorm"} * .8 + hTan * .3);`)
      .replace("#include <begin_vertex>", `vec3 hP = hC(position.y); vec3 hEye = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz - hP; vec3 hSide = normalize(cross(hTan, hEye)); float hW = max(uWidth, length(hEye) * .00042) * (1. - .86 * pow(position.y, 1.6)); vec3 transformed = hP + hSide * position.x * hW; vU = position.y; vTint = aTint * (.8 + .4 * aRnd.x);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTint; varying float vU; uniform float uDark;").replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= vTint * mix(uDark, 1.12, smoothstep(0., .75, vU));");
  };
  m.customProgramCacheKey = () => `strand${o.lock}`;
  const mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.userData.u = u; return mesh;
}
// even, random roots over any surface
function scatter(geo, count, each) {
  const p = geo.attributes.position, nm = geo.attributes.normal, ix = geo.index, sums = [], a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), out = []; let total = 0;
  for (let k = 0; k < ix.count; k += 3) { a.fromBufferAttribute(p, ix.getX(k)); b.fromBufferAttribute(p, ix.getX(k + 1)); c.fromBufferAttribute(p, ix.getX(k + 2)); total += b.sub(a).cross(c.sub(a)).length(); sums.push(total); }
  for (let k = 0; k < count; k++) {
    const r = Math.random() * total; let lo = 0, hi = sums.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < r) lo = m + 1; else hi = m; }
    let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, i = [0, 1, 2].map((q) => ix.getX(lo * 3 + q)), mix = (at, f) => at[f](i[0]) * w + at[f](i[1]) * u + at[f](i[2]) * v;
    const P = [mix(p, "getX"), mix(p, "getY"), mix(p, "getZ")], n = V(mix(nm, "getX"), mix(nm, "getY"), mix(nm, "getZ")).normalize(); out.push(each(P, [n.x, n.y, n.z]));
  }
  return out;
}

export function makeMascot({ scene, lite, calm, badge, act }) {
  const root = new T.Group(), body = new T.Group(); root.add(body); scene.add(root);
  const mat = (color, roughness = 0.6, metalness = 0, extra = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.raycast = () => {}; parent.add(o); return o; };
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const many = lite ? 0.55 : 1, FUR = "#c39a63", PALE = "#f7ecd4", HAIR = "#1f1813", dark = mat("#26211c", 0.36, 0.1), brass = mat("#c9a96a", 0.28, 0.9);

  /* ---------- body: a soft pear with a pale face and belly ---------- */
  const geo = new T.SphereGeometry(1, 64, 48), p = geo.attributes.position, col = new Float32Array(p.count * 3), c1 = new T.Color(FUR), c2 = new T.Color(PALE), c = new T.Color();
  const wide = (y) => 0.25 * (1 - 0.1 * y - 0.03 * y * y);
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), face = Math.exp(-(((x * 0.95) ** 2) / 0.36 + ((y - 0.16) ** 2) / 0.14) * 1.2), belly = Math.exp(-((x ** 2) / 0.3 + ((y + 0.56) ** 2) / 0.1) * 1.2), k2 = z > 0 ? clamp((Math.max(face, belly) - 0.34) * 5, 0, 1) : 0;
    c.copy(c1).lerp(c2, k2); if (y < -0.75) c.multiplyScalar(0.86); col.set([c.r, c.g, c.b], k * 3); p.setXYZ(k, x * wide(y), y * 0.272, z * wide(y) * 0.93);
  }
  geo.setAttribute("color", new T.BufferAttribute(col, 3)); geo.computeVertexNormals();
  // skin just under the coat, then the coat: short on the face, long on the back and sides
  const skin = add(body, geo, mat("#fff", 1, 0, { vertexColors: true }), 0, 0.4, 0); skin.material.color.set("#b9a88c"); skin.raycast = () => {};
  const shadeAt = ([x, y, z]) => { const Y = y / 0.272, X = x / wide(Y), f = Math.exp(-(((X * 0.95) ** 2) / 0.36 + ((Y - 0.16) ** 2) / 0.14) * 1.2), b = Math.exp(-((X ** 2) / 0.3 + ((Y + 0.56) ** 2) / 0.1) * 1.2); return z > 0 ? clamp((Math.max(f, b) - 0.34 + (Math.random() - 0.5) * 0.1) * 5, 0, 1) : 0; };
  const coat = strands(scatter(geo, Math.round(15000 * many), (p, n) => {
    const s = shadeAt(p), eye = Math.min(Math.hypot(p[0] - 0.086, p[1] - 0.062), Math.hypot(p[0] + 0.086, p[1] - 0.062)), face = p[2] > 0 ? clamp((eye - 0.05) / 0.1, 0.16, 1) : 1, muzzle = p[2] > 0 ? clamp(Math.hypot(p[0], p[1] + 0.02) / 0.09, 0.22, 1) : 1;
    c.copy(c1).lerp(c2, s); if (Math.random() < 0.12) c.multiplyScalar(0.72); return { p, n, c: [c.r, c.g, c.b], l: (0.72 + Math.random() * 0.5) * Math.min(face, muzzle) * (s > 0.5 ? 0.78 : 1) * (p[1] < -0.17 ? clamp(1 + (p[1] + 0.17) * 6, 0.42, 1) : 1) * (p[2] > 0 && Math.hypot(p[0] - 0.104, p[1] + 0.138) < 0.05 ? 0.25 : 1) };
  }), { len: 0.032, width: 0.0014, mess: 0.7, drop: 0.42 }); coat.position.y = 0.4; body.add(coat);

  /* ---------- feet in chunky boots ---------- */
  const legs = [-1, 1].map((s) => {
    const l = group(root, s * 0.092, 0.15, 0.005); add(l, new T.CylinderGeometry(0.05, 0.056, 0.1, 24), dark, 0, -0.045, 0);
    const shoe = add(l, new T.SphereGeometry(0.075, 32, 20), dark, 0, -0.098, 0.026); shoe.scale.set(0.9, 0.62, 1.3); add(l, new T.TorusGeometry(0.055, 0.013, 12, 32), mat("#cfc0a0", 0.8), 0, -0.022, 0).rotation.x = Math.PI / 2;
    const sole = add(l, new T.CylinderGeometry(0.075, 0.077, 0.018, 32), mat("#e9dfc8", 0.7), 0, -0.139, 0.026); sole.scale.set(0.93, 1, 1.32);
    for (let k = 0; k < 3; k++) { const q = add(l, new T.CapsuleGeometry(0.0045, 0.05, 4, 8), mat("#e9dfc8", 0.8), 0, -0.058 - k * 0.013, 0.068 + k * 0.01); q.rotation.z = Math.PI / 2; } return l;
  });

  /* ---------- arms with little mitten hands ---------- */
  const arms = [-1, 1].map((s) => {
    const a = group(body, s * 0.232, 0.375, 0.03), g = new T.CapsuleGeometry(0.036, 0.085, 10, 20).translate(0, -0.055, 0), hg = new T.SphereGeometry(0.044, 24, 18).translate(0, -0.128, 0);
    add(a, g, mat("#8d6c42", 1)); add(a, hg, mat("#cdbf9f", 1)); const tint = (q, v) => { c.copy(q).multiplyScalar(v); return [c.r, c.g, c.b]; };
    a.add(strands([...scatter(g, Math.round(1100 * many), (p, n) => ({ p, n, c: tint(c1, 0.85 + Math.random() * 0.25), l: 0.7 + Math.random() * 0.5 })), ...scatter(hg, Math.round(500 * many), (p, n) => ({ p, n, c: tint(c2, 0.9 + Math.random() * 0.12), l: 0.4 + Math.random() * 0.3 }))], { len: 0.026, width: 0.0013, drop: 0.4 })); const th = add(a, new T.SphereGeometry(0.02, 14, 10), mat(PALE, 1), -s * 0.036, -0.12, 0.022); th.scale.set(1, 1.3, 1); a.userData.s = s; return a;
  });

  /* ---------- face ---------- */
  const eyes = [-1, 1].map((s) => {
    const e = group(body, s * 0.086, 0.462, 0.196); e.rotation.y = s * 0.2; e.rotation.x = -0.08;
    const ball = add(e, new T.SphereGeometry(0.07, 40, 28), new T.MeshPhysicalMaterial({ color: "#fffdf6", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 })); ball.scale.set(0.98, 1.06, 0.6);
    const look = group(e), iris = add(look, new T.SphereGeometry(0.0545, 36, 24), new T.MeshPhysicalMaterial({ color: "#6b4326", roughness: 0.1, clearcoat: 1 }), 0, 0, 0.0235); iris.scale.set(1, 1.08, 0.42); const pupil = add(look, new T.SphereGeometry(0.0445, 34, 22), new T.MeshPhysicalMaterial({ color: "#120c08", roughness: 0.05, clearcoat: 1 }), 0, 0.002, 0.0295); pupil.scale.set(1, 1.08, 0.43);
    const shine = new T.MeshBasicMaterial({ color: "#fff", toneMapped: false }); add(look, new T.SphereGeometry(0.0145, 16, 12), shine, 0.016, 0.02, 0.0425); add(look, new T.SphereGeometry(0.0072, 12, 10), shine, -0.016, -0.019, 0.044);
    const lid = add(e, new T.SphereGeometry(0.0745, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), mat("#d9b57f", 0.95)); lid.scale.set(0.97, 1.1, 0.68);
    const brow = add(body, new T.CapsuleGeometry(0.0075, 0.03, 6, 12), mat(HAIR, 0.8), s * 0.092, 0.566, 0.196); return { look, lid, brow, s };
  });
  const nose = add(body, new T.SphereGeometry(0.021, 24, 16), new T.MeshPhysicalMaterial({ color: "#5a3a26", roughness: 0.25, clearcoat: 0.8 }), 0, 0.402, 0.25); nose.scale.set(0.95, 0.66, 0.6);
  const smile = add(body, new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.03, 0.378, 0.25), V(-0.015, 0.3665, 0.2535), V(0, 0.373, 0.2545), V(0.015, 0.3665, 0.2535), V(0.03, 0.378, 0.25)]), 28, 0.0042, 8), mat(HAIR, 0.7));
  const mouth = group(body, 0, 0.358, 0.243); const hole = add(mouth, new T.SphereGeometry(0.026, 28, 20), mat("#3a1612", 0.8)); hole.scale.set(1, 1, 0.5); const tongue = add(mouth, new T.SphereGeometry(0.017, 20, 14), mat("#c8705f", 0.5), 0, -0.01, 0.008); tongue.scale.set(1.1, 0.7, 0.5);
  for (const s of [-1, 1]) { const b = add(body, new T.CircleGeometry(0.03, 28), new T.MeshBasicMaterial({ color: "#e88d72", transparent: true, opacity: 0.5, depthWrite: false }), s * 0.153, 0.385, 0.222); b.scale.y = 0.72; b.rotation.y = s * 0.66; b.renderOrder = 2; }

  /* ---------- headphones and a brass K badge ---------- */
  const band = add(body, new T.TorusGeometry(0.243, 0.0155, 14, 60, Math.PI), dark, 0, 0.455, -0.02); band.scale.y = 0.95;
  for (const s of [-1, 1]) { const g = group(body, s * 0.249, 0.45, -0.012); g.rotation.z = Math.PI / 2; add(g, new T.CylinderGeometry(0.068, 0.074, 0.044, 36), dark, 0, -s * 0.012, 0); add(g, new T.TorusGeometry(0.056, 0.02, 14, 36), mat("#5d5143", 0.9), 0, s * 0.012, 0).rotation.x = Math.PI / 2; add(g, new T.TorusGeometry(0.048, 0.0045, 8, 40), new T.MeshBasicMaterial({ color: "#ffe2ae", toneMapped: false }), 0, -s * 0.035, 0).rotation.x = Math.PI / 2; }
  const pin = group(body, 0.104, 0.262, 0.236); pin.rotation.set(0.1, 0.36, 0); const disc = add(pin, new T.CylinderGeometry(0.034, 0.034, 0.009, 36), brass, 0, 0, 0.012); disc.rotation.x = Math.PI / 2; add(pin, new T.CircleGeometry(0.029, 36), new T.MeshBasicMaterial({ map: badge, transparent: true }), 0, 0, 0.0172);

  /* ---------- hair: thick strands you can hold him by ---------- */
  const hair = group(body, 0, 0.655, -0.005), locks = [], clumps = Array.from({ length: 34 }, (_, k) => { const a = k * 2.4, r = Math.sqrt((k + 0.5) / 34); return { x: Math.cos(a) * r * 0.05, z: Math.sin(a) * r * 0.042, dx: Math.cos(a) * (0.05 + r * 0.09) + 0.05, dz: Math.sin(a) * (0.04 + r * 0.06) + 0.05, h: 0.27 - r * 0.075 + ((k * 13) % 7) * 0.006 }; }), deep = new T.Color(HAIR), warm = new T.Color("#5f4028");
  for (let k = 0; k < Math.round(2200 * many); k++) { const q = clumps[k % 34], a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.014; c.copy(deep).lerp(warm, Math.random() < 0.18 ? 0.8 : Math.random() * 0.25); locks.push({ p: [q.x + Math.cos(a) * r, -0.02, q.z + Math.sin(a) * r], n: [q.dx * (0.86 + Math.random() * 0.28), 0, q.dz * (0.86 + Math.random() * 0.28)], c: [c.r, c.g, c.b], l: q.h * (0.86 + Math.random() * 0.26) }); }
  const mane = strands(locks, { len: 1, width: 0.0014, seg: 12, lock: true, rough: 0.62, dark: 0.45 }); hair.add(mane);
  const tie = add(hair, new T.TorusGeometry(0.058, 0.013, 12, 36), brass, 0.006, 0.012, 0.004); tie.rotation.x = Math.PI / 2; tie.scale.set(0.94, 0.8, 1); tie.position.y = 0.004;

  /* ---------- what he carries ---------- */
  const carry = group(body, 0, 0.93, 0.2), scroll = group(carry), book = group(carry);
  const roll = new T.MeshPhysicalMaterial({ color: "#fff3d6", roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.82, emissive: "#ffcf80", emissiveIntensity: 0.55 });
  for (let k = 0; k < 3; k++) { const o = add(scroll, new T.CylinderGeometry(0.052 - k * 0.013, 0.052 - k * 0.013, 0.42 + k * 0.012, 36, 1, true), roll); o.rotation.z = Math.PI / 2; } add(scroll, new T.TorusGeometry(0.0545, 0.0075, 10, 36), mat("#8c3b2d", 0.5)).rotation.y = Math.PI / 2; const wax = add(scroll, new T.CylinderGeometry(0.024, 0.026, 0.014, 20), mat("#8c3b2d", 0.35), 0, 0, 0.058); wax.rotation.x = Math.PI / 2;
  add(book, new T.BoxGeometry(0.3, 0.37, 0.062), mat("#efe5cb", 0.9)); for (const z of [-1, 1]) add(book, new T.BoxGeometry(0.325, 0.395, 0.012), mat("#7b5735", 0.55), -0.004, 0, z * 0.036); add(book, new T.BoxGeometry(0.014, 0.395, 0.084), mat("#6b4a2c", 0.55), -0.165, 0, 0); add(book, new T.PlaneGeometry(0.19, 0.1), mat("#f3e9d0", 0.8), 0, -0.06, 0.0428); add(book, new T.TorusGeometry(0.05, 0.006, 10, 36), brass, 0, 0.082, 0.044); for (const a of [-1, 1]) for (const b of [-1, 1]) add(book, new T.BoxGeometry(0.045, 0.045, 0.088), brass, a * 0.142, b * 0.178, 0); add(book, new T.PlaneGeometry(0.1, 0.1), new T.MeshBasicMaterial({ map: badge, transparent: true }), 0, 0.082, 0.045);
  carry.visible = false; let holding = "", held = 0;

  // an invisible, generous grip so he is easy to catch
  const grip = new T.Mesh(new T.SphereGeometry(0.36, 16, 12), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); grip.scale.set(1, 1.5, 0.9); grip.position.y = 0.5; grip.userData.act = "pal"; root.add(grip);
  const blob = new T.Mesh(new T.PlaneGeometry(0.86, 0.6), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: (() => { const k = document.createElement("canvas"); k.width = k.height = 128; const g = k.getContext("2d"), r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "rgba(8,6,4,.78)"); r.addColorStop(0.5, "rgba(8,6,4,.34)"); r.addColorStop(1, "rgba(8,6,4,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(k); })() })); blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; blob.raycast = () => {}; scene.add(blob);
  root.scale.setScalar(1.34);

  /* ---------- how he moves ---------- */
  const pos = V(0.9, 0, 1.42), vel = V(0, 0, 0), aim = V(0, 0, 6), was = V(0, 0, 0);
  let turn = 0, turnTo = 0, stride = 0, speed = 0, squash = 0, sv = 0, swing = 0, swingV = 0, tilt = 0, tiltV = 0, blink = 2, blinkT = 0, mood = "calm", armL = 0.15, armR = 0.15, nod = 0, grabbed = false, falling = false, dizzy = 0, on = false, script = null, step = null, say = "", clockT = 0;
  const DESK = (x) => clamp(x, -4.75, 4.5), LANE = 1.42, IN = 2.17;
  const wait = (s, each) => { let t = 0; return (dt) => { t += dt; each?.(Math.min(1, t / s), t); return t >= s; }; };
  const run = (fn) => () => { fn(); return true; };
  const walk = (x, z, v = 0.95) => (dt) => { const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz); if (d < 0.03) { speed = 0; return true; } speed = v; const s = Math.min(d, v * dt); pos.x += dx / d * s; pos.z += dz / d * s; turnTo = Math.atan2(dx, dz); return false; };
  const jump = (x, y, z, h, s) => { let t = 0, a = null; return (dt) => { a ??= pos.clone(); t = Math.min(1, t + dt / s); pos.set(a.x + (x - a.x) * t, a.y + (y - a.y) * t + Math.sin(t * Math.PI) * h, a.z + (z - a.z) * t); speed = 0; if (t >= 1) { squash = -0.24; return true; } return false; }; };
  const dive = (x, floor) => { let t = 0, a = null; return (dt) => { a ??= pos.clone(); t = Math.min(1, t + dt / 0.85); const go = ease(Math.min(1, t / 0.5)), dn = Math.max(0, (t - 0.42) / 0.58); pos.x = a.x + (x - a.x) * go; pos.z = a.z + (IN - a.z) * go; pos.y = Math.sin(Math.min(1, t / 0.84) * Math.PI) * 0.42 * (1 - dn) + floor * dn * dn; speed = 0; if (t >= 1) { pos.y = floor; squash = -0.2; return true; } return false; }; };
  const climb = (x, z) => { let t = 0, a = null; return (dt) => { a ??= pos.clone(); t = Math.min(1, t + dt / 0.9); const up = ease(Math.min(1, t / 0.52)), go = ease(Math.min(1, Math.max(0, (t - 0.44) / 0.46))); pos.x = a.x + (x - a.x) * go; pos.z = a.z + (z - a.z) * go; pos.y = t < 0.6 ? a.y + (0.36 - a.y) * up : 0.36 * (1 - ((t - 0.6) / 0.4) ** 2); speed = 0; if (t >= 1) { pos.y = 0; squash = -0.2; return true; } return false; }; };
  const face = (a) => run(() => { turnTo = a; });
  function* poke(x, z, what, ang = Math.PI, talk = "") { yield walk(x, LANE); yield walk(x, z, 0.7); yield face(ang); yield wait(0.4); mood = "curious"; for (let k = 0; k < 2; k++) { yield wait(0.32, (p) => { armR = 0.3 + Math.sin(p * Math.PI) * 1.9; }); if (k === 0) { act(what); say = talk; } } yield wait(0.9, (p) => { nod = Math.sin(p * 14) * 0.05; }); mood = "happy"; yield face(0); yield wait(1.1, (p, t) => { armL = armR = 0.6 + Math.sin(t * 13) * 0.35; }); say = ""; mood = "calm"; armL = armR = 0.15; yield walk(x, LANE); }
  function* fetch(kind, x, talk) {
    const floor = kind === "plans" ? -0.93 : -0.78; // on the drawer's floor, or on top of the diaries
    yield walk(x + 0.45, LANE, 1.1); yield face(0.2); mood = "curious"; yield wait(0.7, (p, t) => { nod = 0.16 + Math.sin(t * 9) * 0.03; });
    act(`open:${kind}`); squash = 0.2; yield wait(1.15); yield walk(x, LANE); yield face(0); yield dive(x, floor); mood = "busy";
    yield wait(1.5, (p, t) => { pos.x = x + Math.sin(t * 9) * 0.035; pos.y = floor + Math.abs(Math.sin(t * 9)) * 0.1; turnTo = Math.sin(t * 5) * 0.8; nod = 0.12 + Math.sin(t * 12) * 0.05; });
    turnTo = 0; holding = kind; mood = "happy"; yield wait(0.25); yield climb(x, LANE); yield face(0); say = talk;
    yield wait(4.6, (p, t) => { armL = armR = 2.75; pos.y = Math.max(0, Math.sin(t * 7.2)) * 0.07; nod = Math.sin(t * 3.6) * 0.06; });
    pos.y = 0; say = ""; yield dive(x, floor); holding = ""; armL = armR = 0.15; yield wait(0.35); yield climb(x + 0.05, LANE); yield walk(x + 0.6, LANE); act(`close:${kind}`); yield face(0); yield wait(0.5); mood = "calm";
  }
  function* wave(talk) { yield face(0); say = talk; mood = "happy"; yield wait(2.6, (p, t) => { armR = 2.5 + Math.sin(t * 11) * 0.35; armL = 0.2; }); say = ""; mood = "calm"; armR = 0.15; }
  function* life() {
    yield wait(0.5); yield* wave("Hi! Come look");
    for (;;) {
      yield* fetch("plans", 0, "Your plan is in here");
      yield* poke(-1.36, 1.42, "camera", -1.35, "Say cheese");
      yield* fetch("diaries", -3.55, "See what we made");
      yield* poke(-0.2, 1.42, "keys", Math.PI, "Editing...");
      yield* fetch("plans", 0, "Open one, I dare you");
      yield* poke(4.0, 1.12, "globe", 1.9, "Clients anywhere");
      yield* poke(3.05, 1.36, "phone", -2.8, "Battery is dead");
      yield* wave("Pick me up by the hair");
    }
  }

  const thin = (f) => root.traverse((o) => { if (o.geometry?.isInstancedBufferGeometry) { o.userData.full ??= o.geometry.instanceCount; o.geometry.instanceCount = Math.round(o.userData.full * f); if (o.userData.u) o.userData.u.uWidth.value = (o.userData.w ??= o.userData.u.uWidth.value) / Math.sqrt(f); } });
  const api = {
    root, grip, thin,
    get talk() { return grabbed ? "Hey, my hair!" : falling || dizzy > 0 ? "" : say; }, get carrying() { return holding; }, get held() { return grabbed; },
    head: (out) => out.copy(root.position).add(V(0, holding && !grabbed ? 1.66 : 1.3, 0)),
    start() { if (!on) { on = true; script = life(); step = null; } },
    // leaves the desk scene tidy when the visitor opens something
    rest() { if (!on && !holding && pos.y === 0) return; on = false; script = step = null; say = ""; holding = ""; speed = 0; armL = armR = 0.15; mood = "calm"; if (!grabbed) { if (pos.y < -0.05) { pos.set(DESK(pos.x + 0.4), 0, LANE); } pos.y = Math.max(0, pos.y); turnTo = 0; } },
    grab() { grabbed = true; falling = false; script = step = null; say = ""; if (holding) { act(`close:${holding}`); holding = ""; } mood = "shock"; was.copy(pos); },
    // follows the pointer: the point is where his hair is held
    drag(point) { vel.set(clamp(point.x, -5.2, 5.2), clamp(point.y - 1.19, 0.02, 3.3), clamp(point.z, 0.9, 1.75)); },
    drop() { if (!grabbed) return; grabbed = false; falling = true; sv = 0; clockT = 0; },
    giggle() { if (step) { squash = -0.16; mood = "happy"; } },
    update(dt, t, eye) {
      if (!calm && on && !grabbed && !falling) { if (dizzy > 0) { dizzy -= dt; if (dizzy <= 0) { mood = "calm"; script = life(); script.next(); step = null; } } else { let guard = 0; while (guard++ < 6) { if (!step) { const n = script.next(); step = n.done ? null : n.value; if (!step) break; } if (step(dt)) step = null; else break; } } }
      if (grabbed) { const k = 1 - Math.exp(-13 * dt); was.copy(pos); pos.lerp(vel, k); const vx = (pos.x - was.x) / Math.max(dt, 0.001); swingV += (-swing * 34 - vx * 2.1 - swingV * 2.6) * dt; swing += swingV * dt; swing = clamp(swing, -1.1, 1.1); turnTo = clamp(vx * 0.12, -0.7, 0.7); speed = 0; }
      else { swingV += (-swing * 60 - swingV * 8) * dt; swing += swingV * dt; }
      if (falling) { sv -= 9.5 * dt; pos.y += sv * dt; if (pos.y <= 0) { pos.y = 0; squash = clamp(sv * 0.09, -0.5, -0.18); if (sv < -2.2) sv *= -0.34; else { falling = false; sv = 0; dizzy = 1.5; mood = "dizzy"; pos.x = DESK(pos.x); if (!on) { dizzy = 0; mood = "calm"; } } } }
      // body
      squash += (0 - squash) * (1 - Math.exp(-9 * dt)); let d = turnTo - turn; d = Math.atan2(Math.sin(d), Math.cos(d)); turn += d * (1 - Math.exp(-9 * dt)); stride += speed * dt * 11.5;
      const step2 = Math.sin(stride), moving = speed > 0 ? 1 : 0, breathe = Math.sin(t * 2.4) * 0.008; tilt += ((moving ? step2 * 0.075 : 0) - tilt) * (1 - Math.exp(-14 * dt));
      root.position.copy(pos); root.position.y += moving * Math.abs(Math.cos(stride)) * 0.028; root.rotation.set(0, turn, 0); body.rotation.set((grabbed ? 0 : nod + moving * 0.07), 0, tilt + (dizzy > 0 ? Math.sin(t * 9) * 0.14 : 0)); body.scale.set(1 - squash * 0.5, 1 + squash + breathe, 1 - squash * 0.5); if (!step) nod *= 0.9;
      if (grabbed || Math.abs(swing) > 0.002) { const h = 1.19; root.rotation.z = swing; root.position.x += Math.sin(swing) * h; root.position.y += h * (1 - Math.cos(swing)); }
      legs.forEach((l, i) => { const s = i ? -1 : 1; l.rotation.x = grabbed ? Math.sin(t * 15 + i * Math.PI) * 0.62 : falling ? s * 0.4 : moving ? s * step2 * 0.72 : 0; l.position.y = 0.15 + (moving ? Math.max(0, s * Math.cos(stride)) * 0.035 : 0) + squash * 0.06; });
      const up = holding && !grabbed ? 1 : 0, L = grabbed ? 2.2 + Math.sin(t * 17) * 0.5 : falling ? 2.6 : armL + moving * (0.18 + (up ? 0 : step2 * 0.1)), R = grabbed ? 2.2 + Math.sin(t * 17 + 2) * 0.5 : falling ? 2.6 : armR + moving * 0.18; const k = 1 - Math.exp(-14 * dt);
      arms.forEach((a, i) => { const want = i ? R : L, s = a.userData.s; a.rotation.z += (s * want - a.rotation.z) * k; a.rotation.x += ((moving ? (i ? -1 : 1) * step2 * 0.7 : up ? -0.34 : -0.12) - a.rotation.x) * k; });
      held += (up - held) * (1 - Math.exp(-10 * dt)); carry.visible = held > 0.03; scroll.visible = holding === "plans" || (held < 0.9 && scroll.visible && holding !== "diaries"); book.visible = holding === "diaries" || (held < 0.9 && book.visible && holding !== "plans"); carry.scale.setScalar(Math.max(0.01, held * 1.3)); carry.rotation.z = Math.sin(t * 5) * 0.06; roll.emissiveIntensity = 0.55 + Math.sin(t * 5) * 0.25;
      // hair hangs, bounces and stretches when he is lifted by it
      const pull = grabbed ? 1 : 0, um = mane.userData.u; um.uPull.value += (pull - um.uPull.value) * k; um.uWind.value.set(-swing * 2, 0, moving * -0.8); tiltV += (-hair.rotation.z * 90 - tiltV * 7 - (moving ? step2 * 9 : 0) + d * 22) * dt; hair.rotation.z = pull ? hair.rotation.z * (1 - k) : clamp(hair.rotation.z + tiltV * dt, -0.4, 0.4); hair.rotation.x += ((pull ? 0 : -moving * 0.2 - squash * 0.9) - hair.rotation.x) * k;
      coat.userData.u.uWind.value.set(-swing * 1.4 - Math.sin(turn) * 0, falling ? 1.6 : grabbed ? -0.5 : 0, moving * -0.7);
      // eyes: they follow the pointer, and widen when he is grabbed
      blink -= dt; if (blink < 0) { blink = 1.8 + Math.random() * 3.4; blinkT = 1; } blinkT = Math.max(0, blinkT - dt * 6.5);
      if (eye) aim.lerp(eye, 1 - Math.exp(-7 * dt)); const q = Math.atan2(aim.x - pos.x, 6) - turn, ex = clamp(q * 0.05 + (mood === "curious" ? 0.012 : 0), -0.012, 0.012), ey = clamp((aim.y - pos.y - 0.5) * 0.014 + (mood === "curious" || mood === "busy" ? -0.014 : up ? 0.02 : 0), -0.013, 0.013);
      const shut = blinkT > 0 ? Math.sin(blinkT * Math.PI) : 0, rest = { calm: 0.02, happy: 0.1, curious: -0.1, busy: 0.2, shock: -0.1, dizzy: 0.24 }[mood];
      eyes.forEach((e) => { e.look.position.x += ((mood === "dizzy" ? Math.cos(t * 12 + e.s) * 0.01 : ex) - e.look.position.x) * k; e.look.position.y += ((mood === "dizzy" ? Math.sin(t * 12 + e.s) * 0.01 : ey) - e.look.position.y) * k; const want = -1.45 + (rest + (1.45 - rest) * shut) * 1.5; e.lid.rotation.x += (want - e.lid.rotation.x) * (1 - Math.exp(-26 * dt)); const s = mood === "shock" ? 0.86 : 1; e.look.scale.set(s, s, 1); e.brow.position.y += ((0.566 + { calm: 0, happy: 0.012, curious: e.s > 0 ? 0.022 : -0.004, busy: -0.012, shock: 0.018, dizzy: 0.004 }[mood]) - e.brow.position.y) * k; e.brow.rotation.z = Math.PI / 2 + e.s * { calm: -0.1, happy: -0.2, curious: 0.08, busy: 0.28, shock: -0.3, dizzy: 0.12 }[mood]; });
      const open = mood === "shock" || falling ? 1 : say && !grabbed ? 0.35 + Math.abs(Math.sin(t * 9)) * 0.45 : 0; mouth.scale.setScalar(Math.max(0.001, mouth.scale.x + (open - mouth.scale.x) * k)); smile.visible = mouth.scale.x < 0.18;
      const over = Math.max(0, root.position.y), below = pos.y < -0.02; blob.visible = !below; blob.position.set(root.position.x, 0.0075, clamp(root.position.z, -1.6, 1.62)); blob.material.opacity = clamp(1 - over * 0.42, 0.18, 1); blob.scale.setScalar(1 + over * 0.35);
    },
  };
  api.update(0.016, 0, null);
  return api;
}
