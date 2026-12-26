// The 3D hero: reels as floating cards you can drag, with editing objects around the headline.
// One world unit is 100 CSS pixels, so things can be placed next to the page's own text.
import * as T from "three";
import { RoundedBoxGeometry } from "./assets/vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";

const INK = "#2B2A28", CREAM = "#EFE7D3";
const $ = (s) => document.querySelector(s);

export async function startHero({ reels, calm, onFront }) {
  const box = $("#front"), text = $("#front .hero"), canvas = $("#sky");
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.environment = new T.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const cam = new T.PerspectiveCamera(28, 1, 0.1, 200);
  const sun = new T.DirectionalLight("#fff6e4", 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 9; sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);
  const back = new T.Mesh(new T.PlaneGeometry(80, 60), new T.ShadowMaterial({ color: "#3a3222", opacity: 0.1 }));
  back.position.z = -3.4; back.receiveShadow = true; scene.add(back);

  const dark = new T.MeshStandardMaterial({ color: INK, roughness: 0.42, metalness: 0.15 });
  const cream = new T.MeshStandardMaterial({ color: "#f3ead4", roughness: 0.5 });
  const mid = new T.MeshStandardMaterial({ color: "#8b8475", roughness: 0.5 });

  /* ---------- reel cards, built 1 unit tall ---------- */
  const W = 9 / 16, R = 0.045;
  const shape = new T.Shape();
  const x0 = -W / 2, y0 = -0.5;
  shape.moveTo(x0 + R, y0); shape.lineTo(-x0 - R, y0); shape.quadraticCurveTo(-x0, y0, -x0, y0 + R);
  shape.lineTo(-x0, 0.5 - R); shape.quadraticCurveTo(-x0, 0.5, -x0 - R, 0.5);
  shape.lineTo(x0 + R, 0.5); shape.quadraticCurveTo(x0, 0.5, x0, 0.5 - R);
  shape.lineTo(x0, y0 + R); shape.quadraticCurveTo(x0, y0, x0 + R, y0);
  const faceGeo = new T.ShapeGeometry(shape, 10), p = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / W, p.getY(i) + 0.5);
  const slabGeo = new T.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 10 });
  slabGeo.translate(0, 0, -0.064);

  const cards = await Promise.all(reels.map(async ([id], i) => {
    const bmp = await createImageBitmap(await (await fetch(`assets/thumbnails/ai-${id}.jpg`)).blob(), { imageOrientation: "flipY" });
    const map = new T.Texture(bmp);
    map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = gl.capabilities.getMaxAnisotropy(); map.needsUpdate = true;
    const tone = { value: 1 };
    const m = new T.MeshBasicMaterial({ map, toneMapped: false });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTone = tone;
      s.fragmentShader = "uniform float uTone;\n" + s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nfloat g = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));\ndiffuseColor.rgb = mix(diffuseColor.rgb, g * vec3(1., .965, .88), uTone);");
    };
    const g = new T.Group();
    const slab = new T.Mesh(slabGeo, dark); slab.castShadow = true;
    const face = new T.Mesh(faceGeo, m); face.position.z = 0.0012;
    g.add(slab, face); g.traverse((o) => { o.userData.card = i; });
    scene.add(g);
    return { g, tone, wig: 0, seed: i * 1.9 };
  }));

  /* ---------- objects around the headline ---------- */
  const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const group = (...kids) => { const g = new T.Group(); g.add(...kids); return g; };
  const solid = (pts, depth, m) => {
    const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 });
    geo.translate(0, 0, -depth / 2);
    return mesh(geo, m);
  };
  const tile = (w, h, d, m) => mesh(new RoundedBoxGeometry(w, h, d, 4, 0.12), m);
  const play = group(tile(1.15, 1.15, 0.34, dark), solid([[-0.17, -0.25], [0.27, 0], [-0.17, 0.25]], 0.06, cream).translateZ(0.2));
  const key = solid([[0, -0.42], [0.42, 0], [0, 0.42], [-0.42, 0]], 0.22, mid);
  const clip = group(tile(1.9, 0.72, 0.28, cream), ...[0.16, 0.34, 0.22, 0.46, 0.3, 0.5, 0.26, 0.38, 0.18, 0.3].map((h, i) => mesh(new RoundedBoxGeometry(0.075, h, 0.08, 2, 0.03), dark, -0.68 + i * 0.151, 0, 0.17)));
  const arrow = solid([[0, 0.55], [0, -0.35], [0.2, -0.16], [0.34, -0.47], [0.5, -0.4], [0.36, -0.1], [0.62, -0.1]].map(([x, y]) => [x - 0.28, y]), 0.16, dark);
  const lens = group(mesh(new T.TorusGeometry(0.42, 0.13, 20, 48), dark), mesh(new T.SphereGeometry(0.36, 32, 24).scale(1, 1, 0.35), mid));
  const captions = group(tile(1.25, 0.72, 0.26, mid), mesh(new RoundedBoxGeometry(0.8, 0.09, 0.06, 2, 0.03), cream, 0, 0.1, 0.15), mesh(new RoundedBoxGeometry(0.5, 0.09, 0.06, 2, 0.03), cream, -0.15, -0.12, 0.15));
  // Position from the centre of the headline: share of the half width, then units up
  const things = [
    [play, -0.8, 0.75, -0.5, 1, [0.25, 0.5, -0.2]], [clip, 0.8, 0.95, -0.7, 1, [0.2, -0.45, 0.16]], [arrow, 0.62, -0.95, 0.3, 0.95, [0.1, -0.4, 0.1]],
    [key, -0.6, -1.0, 0.2, 0.95, [0.3, 0.6, 0.1]], [lens, 0.93, -0.55, -0.8, 1.05, [0.3, -0.6, 0]], [captions, -0.93, -0.75, -0.9, 1, [0.15, 0.55, 0.12]],
  ].map(([g, x, y, z, s, rot], i) => { scene.add(g); g.traverse((o) => { o.userData.thing = i; }); return { g, x, y, z, s, rot, wig: 0, seed: i * 2.3 + 1 }; });

  /* ---------- layout ---------- */
  const n = cards.length, wrap = (d) => d - n * Math.round(d / n);
  let vw = 1, vh = 1, ch = 4, cy = -2, ty = 2, slim = false;
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight;
    gl.setSize(w, h, false);
    vw = w / 100; vh = h / 100; slim = w < 760;
    cam.aspect = w / h; cam.updateProjectionMatrix();
    cam.userData.d = vh / 2 / Math.tan(cam.fov * Math.PI / 360);
    cam.far = cam.userData.d + 40; cam.updateProjectionMatrix();
    const end = text.offsetTop + text.offsetHeight, room = h - end - 104;
    ch = Math.min(room, slim ? w * 1.15 : 620) / 100;
    cy = vh / 2 - (end + room / 2) / 100;
    ty = vh / 2 - (text.offsetTop + text.offsetHeight * 0.48) / 100;
    sun.position.set(-vw * 0.35, vh * 0.7, 13); sun.target.position.set(0, cy * 0.5, -1);
    const c = sun.shadow.camera; c.left = -vw * 0.75; c.right = vw * 0.75; c.top = vh * 0.8; c.bottom = -vh * 0.8; c.far = 40; c.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(box);
  size();

  /* ---------- turning, dragging, playing ---------- */
  let turn = 0, want = 0, drag = null, moved = 0, held = 0, front = -1, hoverCard = -1;
  const step = (d) => { want = Math.round(want) + d; held = performance.now(); };
  const ray = new T.Raycaster(), at = new T.Vector2(0, 0), drift = new T.Vector2(0, 0);
  const hit = (e) => {
    const r = canvas.getBoundingClientRect();
    at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(at, cam);
    return ray.intersectObjects([...cards, ...things].map((c) => c.g), true)[0]?.object.userData || {};
  };
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, want }; moved = 0; });
  addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x; moved = Math.max(moved, Math.abs(dx));
      want = drag.want - dx / (ch * 100 * W * 1.1); held = performance.now();
    }
    if (e.target !== canvas) { const r = canvas.getBoundingClientRect(); if (e.clientY < r.bottom) at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); hoverCard = -1; return; }
    const h = hit(e);
    if (h.thing !== undefined && things[h.thing].wig < 0.15) things[h.thing].wig = 1;
    if (h.card !== undefined && h.card !== hoverCard) cards[h.card].wig = 1;
    hoverCard = h.card ?? -1;
    canvas.style.cursor = h.card !== undefined ? "pointer" : "grab";
  });
  const drop = () => { if (drag) { want = Math.round(want); drag = null; } };
  addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
  canvas.addEventListener("click", (e) => {
    if (moved > 6) return;
    const h = hit(e);
    if (h.thing !== undefined) things[h.thing].wig = 1.6;
    if (h.card === undefined) return;
    const d = wrap(h.card - want);
    if (Math.abs(d) < 0.5) $("#now a").click(); else step(d);
  });
  $("#prev").addEventListener("click", () => step(-1));
  $("#next").addEventListener("click", () => step(1));

  /* ---------- motion ---------- */
  const damp = (a, b, k, dt) => calm ? b : a + (b - a) * (1 - Math.exp(-k * dt));
  let last = 0, id = 0, born = 0;
  const tick = (now) => {
    id = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016), t = calm ? 0 : now / 1000;
    last = now; born = Math.min(1, born + dt / 1.5);
    if (!calm && !drag && now - held > 4200) { want = Math.round(want) + 1; held = now; }
    turn = damp(turn, want, 5, dt);
    drift.x = damp(drift.x, at.x, 3, dt); drift.y = damp(drift.y, at.y, 3, dt);
    cam.position.set(calm ? 0 : drift.x * 0.5, calm ? 0 : drift.y * 0.3, cam.userData.d);
    cam.lookAt(0, 0, 0);
    const now3 = ((Math.round(turn) % n) + n) % n;
    if (now3 !== front) { front = now3; onFront(front); }
    cards.forEach((c, i) => {
      const d = wrap(i - turn), a = Math.abs(d), enter = calm ? 1 : 1 - (1 - Math.min(1, Math.max(0, born * 1.8 - a * 0.22))) ** 3;
      const s = ch * (1 - Math.min(a, 1) * 0.16) * Math.min(1, Math.max(0, (n / 2 - a) * 4));
      c.wig *= Math.exp(-2.6 * dt);
      const shake = calm ? 0 : Math.sin(t * 17) * 0.09 * c.wig;
      c.g.visible = s > 0.02;
      c.g.scale.setScalar(Math.max(0.001, s));
      c.g.position.set(d * ch * W * (1.13 - Math.min(a, 3) * 0.03), cy + Math.sin(t * 1.15 + c.seed) * 0.075 - (1 - enter) * 6, 0.9 - a * 0.85);
      c.g.rotation.set(Math.sin(t * 0.8 + c.seed) * 0.035 - (calm ? 0 : drift.y * 0.07), -d * 0.3 + Math.sin(t * 0.9 + c.seed) * 0.05 + (calm ? 0 : drift.x * 0.12), Math.sin(t * 1.05 + c.seed * 2) * 0.018 + shake + (1 - enter) * 0.5);
      c.tone.value = damp(c.tone.value, a < 0.5 || hoverCard === i ? 0 : 1, 7, dt);
    });
    things.forEach((o, i) => {
      o.wig *= Math.exp(-1.9 * dt);
      const small = slim ? 0.5 : Math.min(1, vw / 13), shake = Math.sin(t * 15) * 0.32 * o.wig, enter = calm ? 1 : 1 - (1 - Math.min(1, Math.max(0, born * 1.7 - i * 0.09))) ** 3;
      const y = slim ? 1.78 : o.y * 1.25;
      o.g.visible = !slim || i < 2;
      o.g.scale.setScalar(Math.max(0.001, o.s * small * enter));
      o.g.position.set(o.x * vw / 2 * (slim ? 0.98 : 0.94) - drift.x * 0.16 * (i % 2 ? 1 : -1), ty + y + Math.sin(t * 1.1 + o.seed) * 0.15, o.z);
      o.g.rotation.set(o.rot[0] + Math.sin(t * 0.7 + o.seed) * 0.16 - drift.y * 0.25, o.rot[1] + Math.sin(t * 0.6 + o.seed * 2) * 0.24 + drift.x * 0.3, o.rot[2] + Math.sin(t * 0.9 + o.seed) * 0.09 + shake);
    });
    gl.render(scene, cam);
  };
  box.classList.add("is3d");
  size();
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(id);
    if (e.isIntersecting) { last = held = performance.now(); id = requestAnimationFrame(tick); }
  }).observe(box);
}
