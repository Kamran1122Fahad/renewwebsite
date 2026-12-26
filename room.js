// The editing room: open the drawer, pick a pack, flip it open, choose a plan card.
import * as T from "three";
import { RoundedBoxGeometry } from "./assets/vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";

const INK = "#2B2A28", PAPER = "#EFE7D3", RED = "#77705F";
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new T.Vector3(x, y, z);

export async function start({ plans, calm, book }) {
  await Promise.all([document.fonts.load("700 60px Archivo"), document.fonts.load("500 30px Archivo")]);
  const canvas = $("#stage"), box = $("#room");
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  gl.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  scene.background = new T.Color("#211f1d");
  const pm = new T.PMREMGenerator(gl);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  const cam = new T.PerspectiveCamera(34, 1, 0.1, 60);

  /* ---------- helpers ---------- */
  const mat = (color, roughness = 0.7, metalness = 0, extra = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const add = (parent, geo, m, x = 0, y = 0, z = 0, cast = true) => {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = cast; o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const block = (parent, w, h, d, m, x, y, z, r = 0.03) => add(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
  const paint = (w, h, draw) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.type = (size, weight = 700, wide = true) => { g.font = `${weight} ${size}px Archivo, Arial, sans-serif`; if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal"; };
    draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = gl.capabilities.getMaxAnisotropy();
    return t;
  };
  const logo = (g, x, y, s, fg, bg) => {
    g.save(); g.translate(x, y); g.scale(s / 128, s / 128);
    g.fillStyle = bg; g.strokeStyle = fg; g.lineWidth = 8;
    g.beginPath(); g.roundRect(10, 10, 102, 102, 8); g.fill(); g.stroke();
    g.fillStyle = fg;
    g.fill(new Path2D("M37 29h18v27l24-27h24L72 62l34 38H81L55 69v31H37z"));
    g.fill(new Path2D("M19 94h18v18H19zM92 16h20v20H92z"));
    g.restore();
  };
  const mono = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) * vec3(1., .965, .88);"); }; return m; };
  // Files are fetched first so the 3D canvas may always read them
  const file = async (url) => URL.createObjectURL(await (await fetch(url)).blob());

  /* ---------- room ---------- */
  const wallM = mat("#3a3833", 0.95), top = mat("#c9c6bd", 0.5), front = mat("#dedbd2", 0.55), dark = mat("#161714", 0.45, 0.2), red = mat("#5d574a", 0.5), steel = mat("#8d8e8a", 0.3, 0.9);
  add(scene, new T.PlaneGeometry(30, 14), wallM, 0, 3, -2.3, false);
  const floor = add(scene, new T.PlaneGeometry(30, 16), mat("#24251f", 0.9), 0, -3.2, 4, false);
  floor.rotation.x = -Math.PI / 2;
  const foam = mat("#262722", 1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const px = [-4.35, -3.1, 3.1, 4.35][i], py = 1.5 + j * 1.25;
    for (let k = 0; k < 4; k++) {
      const w = add(scene, new T.CylinderGeometry(0.15, 0.15, 1.12, 3), foam, px + (j % 2 === i % 2 ? (k - 1.5) * 0.28 : 0), py + (j % 2 === i % 2 ? 0 : (k - 1.5) * 0.28), -2.22, false);
      if (j % 2 !== i % 2) w.rotation.z = Math.PI / 2;
      w.rotation.y = 0;
    }
  }
  // desk
  block(scene, 8.4, 0.16, 3.3, top, 0, -0.08, 0, 0.05);
  for (const s of [-1, 1]) {
    block(scene, 2.3, 2.9, 3, front, s * 2.85, -1.62, 0, 0.04);
    for (let k = 0; k < 3; k++) {
      block(scene, 2.12, 0.86, 0.08, front, s * 2.85, -0.66 - k * 0.94, 1.53, 0.03);
      block(scene, 0.7, 0.06, 0.08, steel, s * 2.85, -0.42 - k * 0.94, 1.6, 0.03);
    }
  }
  const strip = add(scene, new T.BoxGeometry(7.6, 0.04, 0.04), new T.MeshBasicMaterial({ color: "#fff0cf" }), 0, 0.03, -1.62, false);
  strip.castShadow = false;
  // main screen with an editing timeline
  const screen = (w, h, x, y, z, ry, map) => {
    const g = new T.Group();
    g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    block(g, w + 0.1, h + 0.1, 0.09, dark, 0, 0, 0, 0.04);
    const face = add(g, new T.PlaneGeometry(w, h), mono(new T.MeshBasicMaterial({ map, toneMapped: false })), 0, 0, 0.05, false);
    block(g, 0.14, 0.9, 0.08, dark, 0, -h / 2 - 0.2, -0.1);
    block(g, 0.95, 0.04, 0.6, dark, 0, -y + 0.02, -0.02, 0.02);
    return face;
  };
  const ui = (img) => paint(1600, 900, (g, w, h) => {
    g.fillStyle = "#1d1e1b"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#0e0f0d"; g.fillRect(560, 24, 1016, 500);
    if (img) for (let i = 0; i < 3; i++) g.drawImage(img[i], 0, img[i].height * 0.12, img[i].width, img[i].height * 0.8, 690 + i * 260, 44, 240, 460 );
    g.fillStyle = "#292a26"; g.fillRect(24, 24, 512, 500);
    for (let i = 0; i < 8; i++) { g.fillStyle = i === 2 ? RED : "#3a3b36"; g.beginPath(); g.roundRect(48, 52 + i * 58, 464, 42, 6); g.fill(); }
    g.fillStyle = "#262723"; g.fillRect(24, 548, 1552, 328);
    const rows = [[PAPER, [[60, 300], [380, 210], [610, 420], [1050, 480]]], [RED, [[60, 180], [260, 340], [640, 260], [930, 380], [1340, 190]]], ["#77786f", [[60, 620], [700, 830]]], ["#55564f", [[60, 1470]]]];
    rows.forEach(([c, clips], r) => clips.forEach(([x, l]) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, 580 + r * 70, l, 56, 6); g.fill(); }));
    g.fillStyle = "#fff"; g.fillRect(842, 556, 4, 312);
    g.beginPath(); g.moveTo(828, 552); g.lineTo(860, 552); g.lineTo(844, 576); g.fill();
  });
  const main = screen(3.5, 1.97, -0.55, 1.5, -0.95, 0.05, ui());
  const tall = screen(1.05, 1.87, 2.05, 1.4, -0.75, -0.3, paint(9, 16, (g) => { g.fillStyle = "#0e0f0d"; g.fillRect(0, 0, 9, 16); }));
  Promise.all(["DfjcBE6N_WR", "Dfy7yxotu9R", "DhQSBi9tD1a"].map(async (id) => createImageBitmap(await (await fetch(`assets/thumbnails/ai-${id}.jpg`)).blob()))).then((im) => { main.material.map = ui(im); }).catch(() => {});
  let video;
  file("assets/loops/talha-reviews-03.mp4").then((src) => {
    video = Object.assign(document.createElement("video"), { src, muted: true, loop: true, playsInline: true });
    video.addEventListener("loadeddata", () => { const t = new T.VideoTexture(video); t.colorSpace = T.SRGBColorSpace; tall.material.map = t; if (!calm && shown) video.play().catch(() => {}); });
    video.load();
  }).catch(() => {});
  // speakers, lamp, keyboard, mouse, mug
  for (const x of [-3.05, 3.35]) {
    block(scene, 0.72, 1.15, 0.7, dark, x, 0.58, -0.8, 0.05);
    for (const [y, r] of [[0.4, 0.24], [0.86, 0.11]]) {
      const cone = add(scene, new T.CylinderGeometry(r, r * 0.55, 0.06, 40), mat(r > 0.2 ? RED : "#4a4b46", 0.5), x, y, -0.44);
      cone.rotation.x = Math.PI / 2;
    }
  }
  block(scene, 2.1, 0.07, 0.7, dark, -0.45, 0.05, 0.62, 0.03);
  const keyGeo = new RoundedBoxGeometry(0.118, 0.05, 0.118, 2, 0.015), keysM = new T.InstancedMesh(keyGeo, mat("#e6e4dd", 0.6), 14 * 4), m4 = new T.Matrix4();
  for (let i = 0; i < 56; i++) keysM.setMatrixAt(i, m4.makeTranslation(-0.45 + ((i % 14) - 6.5) * 0.14, 0.1, 0.62 + (Math.floor(i / 14) - 1.5) * 0.15));
  keysM.castShadow = true; scene.add(keysM);
  block(scene, 0.28, 0.1, 0.42, mat("#e6e4dd", 0.4), 1.05, 0.06, 0.66, 0.05);
  add(scene, new T.CylinderGeometry(0.17, 0.15, 0.38, 40), red, 1.75, 0.19, 0.45);
  add(scene, new T.CylinderGeometry(0.145, 0.145, 0.02, 40), mat("#1c0f0a", 0.2), 1.75, 0.375, 0.45);
  const ear = add(scene, new T.TorusGeometry(0.12, 0.028, 12, 32), red, 1.94, 0.2, 0.45);
  ear.scale.y = 1.05;

  /* ---------- light ---------- */
  const sun = new T.SpotLight("#fff1de", 170, 30, 0.62, 0.7, 2);
  sun.position.set(-4.2, 7.2, 6.6); sun.target.position.set(0.2, -0.2, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.radius = 6; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const glow = new T.PointLight("#ffe7bd", 20, 9, 2); glow.position.set(0, 0.75, -1.75); scene.add(glow);
  const cool = new T.PointLight("#fff2dc", 5, 6, 2); cool.position.set(-0.5, 1.4, 0.6); scene.add(cool);

  /* ---------- drawer ---------- */
  const drawer = new T.Group(); scene.add(drawer);
  const inside = mat("#26272a", 0.95);
  block(drawer, 3.24, 0.82, 0.1, front, 0, -0.6, 1.58, 0.035);
  block(drawer, 0.95, 0.07, 0.1, red, 0, -0.42, 1.67, 0.035);
  block(drawer, 3.06, 0.05, 2.2, inside, 0, -0.93, 0.48, 0.01);
  for (const s of [-1, 1]) block(drawer, 0.06, 0.6, 2.2, top, s * 1.53, -0.65, 0.48, 0.01);
  block(drawer, 3.06, 0.6, 0.06, top, 0, -0.65, -0.6, 0.01);
  drawer.traverse((o) => { o.userData.act = "drawer"; });

  /* ---------- packs and cards ---------- */
  const PW = 1.08, PH = 1.52, PD = 0.4, CUT = 1.06, TH = 0.024;
  const packs = Object.entries(plans).map(([key, set], n) => {
    const [bg, fg, spot] = n === 0 ? [PAPER, INK, "#8b8475"] : [INK, PAPER, RED];
    const art = paint(864, 1216, (g, w, h) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = spot; g.globalAlpha = n === 0 ? 0.35 : 1;
      g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.36); g.lineTo(w, h * 0.5); g.lineTo(0, h * 0.76); g.fill();
      g.globalAlpha = 1;
      logo(g, 60, 70, 190, INK, PAPER);
      g.fillStyle = fg; g.textBaseline = "alphabetic";
      g.type(set.pack.length > 10 ? 104 : 118); g.fillText(set.pack, 62, h - 170, w - 120);
      g.type(48, 500, false); g.fillText("3 plan cards inside", 66, h - 90);
    });
    const cutTex = (t, from, to) => { const c = t.clone(); c.repeat.set(1, to - from); c.offset.set(0, from); c.needsUpdate = true; return c; };
    const skin = mat(bg, 0.36), k = CUT / PH;
    const faced = (map) => { const m = mat("#fff", 0.5, 0, { map }); return [skin, skin, skin, skin, m, skin]; };
    const root = new T.Group(); scene.add(root);
    const wall = (p, w, h, d, m, x, y, z) => add(p, new T.BoxGeometry(w, h, d), m, x, y, z);
    wall(root, PW, CUT, TH, faced(cutTex(art, 0, k)), 0, CUT / 2, PD / 2 - TH / 2);
    wall(root, PW, CUT, TH, skin, 0, CUT / 2, -PD / 2 + TH / 2);
    for (const s of [-1, 1]) wall(root, TH, CUT, PD - TH * 2, skin, s * (PW / 2 - TH / 2), CUT / 2, 0);
    wall(root, PW - TH, TH, PD - TH, skin, 0, TH / 2, 0);
    const liner = mat("#f6f3ea", 0.6);
    wall(root, PW - 0.08, 0.2, 0.012, liner, 0, CUT + 0.06, PD / 2 - TH - 0.012);
    const lid = new T.Group(); lid.position.set(0, CUT, -PD / 2); root.add(lid);
    const LH = PH - CUT;
    wall(lid, PW, LH, TH, faced(cutTex(art, k, 1)), 0, LH / 2, PD - TH / 2);
    wall(lid, PW, LH, TH, skin, 0, LH / 2, TH / 2);
    for (const s of [-1, 1]) wall(lid, TH, LH, PD - TH * 2, skin, s * (PW / 2 - TH / 2), LH / 2, PD / 2);
    wall(lid, PW, TH, PD, skin, 0, LH - TH / 2, PD / 2);
    root.traverse((o) => { o.userData.act = `pack:${key}`; });

    const cards = set.cards.map((c, i) => {
      const hot = i === 1, [cb, cf] = hot ? [INK, PAPER] : ["#F9F3E4", INK];
      const face = paint(800, 1160, (g, w, h) => {
        g.fillStyle = cb; g.fillRect(0, 0, w, h);
        g.fillStyle = RED; g.fillRect(0, 0, w, 26);
        g.fillStyle = cf;
        g.type(76); g.fillText(c.name, 56, 142, w - 110);
        g.type(150); g.fillText(c.price, 50, 318, w - 100);
        g.type(38, 600, false); g.fillText(`a month, ${c.per}`, 56, 384, w - 112);
        c.items.forEach((t, j) => {
          const y = 482 + j * 100;
          g.globalAlpha = 0.25; g.fillRect(56, y - 58, w - 112, 2); g.globalAlpha = 1;
          g.type(42, 500, false); g.fillText(t, 56, y + 6, w - 112);
        });
        logo(g, w - 166, 56, 112, cf, cb);
      });
      const back = paint(400, 580, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); logo(g, 120, 210, 160, INK, PAPER); });
      const edge = new T.MeshBasicMaterial({ color: "#d9d7d0" });
      const mesh = new T.Mesh(new T.BoxGeometry(0.94, 1.363, 0.014), [edge, edge, edge, edge, new T.MeshBasicMaterial({ map: face, toneMapped: false }), new T.MeshBasicMaterial({ map: back, toneMapped: false })]);
      mesh.userData.act = `card:${i}`;
      mesh.castShadow = true;
      scene.add(mesh);
      return { mesh, t: 0, pos: V(0, 0, 0), rot: new T.Euler(), scale: 1, live: false };
    });
    return { key, set, root, lid, cards, k: 0, open: 0, x: n === 0 ? -0.68 : 0.68, act: false };
  });
  // Darkens the room behind the cards
  const shade = add(scene, new T.PlaneGeometry(60, 40), new T.MeshBasicMaterial({ color: "#0c0d0b", transparent: true, opacity: 0, depthWrite: false }), 0, 1, 3.4, false);
  shade.receiveShadow = false; shade.renderOrder = 1; shade.raycast = () => {};

  /* ---------- state ---------- */
  let stage = "room", pack = null, sel = -1, pull = 0, lidGo = false, fan = false, run = 0, shown = false, hover = "";
  const say = $("#say"), keys = $("#keys"), back = $("#back");
  const later = (ms, fn) => { const id = run; setTimeout(() => id === run && fn(), calm ? 0 : ms); };
  const button = (label, act, hot) => `<button type="button" class="btn${hot ? " hot" : ""}" data-act="${act}">${label}</button>`;
  function show() {
    const names = pack ? pack.set.cards.map((c) => c.name) : [];
    const view = {
      room: ["Your plan is in the drawer", button("Open the drawer", "drawer", true), ""],
      drawer: ["Pick a pack", packs.map((p) => button(p.set.pack, `pack:${p.key}`)).join(""), "Close the drawer"],
      pack: [pack?.set.note || "", names.map((n, i) => button(n, `card:${i}`)).join(""), "Put the pack back"],
      card: [sel >= 0 ? `${names[sel]}, good choice` : "", button(`Book ${names[sel]}`, "book"), "See the other cards"],
    }[stage];
    const had = keys.contains(document.activeElement) || document.activeElement === back;
    say.textContent = view[0]; keys.innerHTML = view[1];
    back.hidden = !view[2]; back.textContent = view[2];
    if (had) keys.querySelector("button")?.focus({ preventScroll: true });
  }
  function act(name) {
    const [what, arg] = name.split(":");
    if (what === "drawer") { if (stage === "room") stage = "drawer"; else return; }
    else if (what === "pack") {
      if (stage === "room") stage = "drawer";
      else if (stage === "drawer") {
        run++; stage = "pack"; pack = packs.find((p) => p.key === arg); sel = -1;
        lidGo = false; fan = false;
        later(850, () => { lidGo = true; });
        later(1400, () => { fan = true; });
      } else return;
    } else if (what === "card") { if (stage !== "pack" && stage !== "card") return; run++; lidGo = fan = true; sel = +arg; stage = "card"; }
    else if (what === "book") { if (sel >= 0) book(pack.set.cards[sel].name); return; }
    else if (what === "back") {
      run++;
      if (stage === "card") { stage = "pack"; sel = -1; }
      else if (stage === "pack") { stage = "drawer"; fan = false; later(550, () => { lidGo = false; }); later(950, () => { pack = null; }); }
      else stage = "room";
    }
    show();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) act(b.dataset.act); });
  back.addEventListener("click", () => act("back"));

  /* ---------- pointer ---------- */
  const ray = new T.Raycaster(), at = new T.Vector2(9, 9), drift = V(0, 0, 0);
  const pickAt = (e) => {
    const r = canvas.getBoundingClientRect();
    at.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(at, cam);
    const list = stage === "room" ? [drawer] : stage === "drawer" ? packs.map((p) => p.root) : pack ? pack.cards.map((c) => c.mesh) : [];
    return ray.intersectObjects(list, true)[0]?.object.userData.act || "";
  };
  canvas.addEventListener("pointermove", (e) => { hover = pickAt(e); canvas.style.cursor = hover ? "pointer" : ""; });
  canvas.addEventListener("pointerleave", () => { hover = ""; at.set(0, 0); });
  canvas.addEventListener("click", (e) => { const a = pickAt(e); if (a) act(a === `card:${sel}` && stage === "card" ? "book" : a); });

  /* ---------- camera ---------- */
  const eye = V(0, 0, 0), look = V(0, 0, 0), wantEye = V(0, 0, 0), wantLook = V(0, 0, 0);
  const SHOW = V(0, 1.3, 4.7);
  let aspect = 1;
  const frame = () => {
    const slim = aspect < 1;
    const [c, d, w, h] = {
      room: [V(slim ? 0.25 : 0, slim ? 0.42 : 0.72, 0), V(0, 0.2, 1), slim ? 4.4 : 7.6, 5.8],
      drawer: [V(0, -0.42, slim ? 2.4 : 2.42), V(0, 1.5, 1), slim ? 3.5 : 4.6, 3.3],
    }[stage] || [SHOW, V(0, 0.02, 1), slim ? 2.5 : 4.2, slim ? 4 : 3.5];
    const tan = Math.tan(cam.fov * Math.PI / 360);
    const dist = Math.max(h / 2 / tan, w / 2 / (tan * aspect));
    wantLook.copy(c); wantEye.copy(d).normalize().multiplyScalar(dist).add(c);
  };
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight;
    gl.setSize(w, h, false);
    aspect = w / h; cam.aspect = aspect; cam.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(box);
  size(); frame(); eye.copy(wantEye); look.copy(wantLook);

  /* ---------- motion ---------- */
  const damp = (a, b, rate, dt) => calm ? b : a + (b - a) * (1 - Math.exp(-rate * dt));
  const ease = (x) => x * x * (3 - 2 * x);
  const flat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), up = new T.Quaternion();
  const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0), qa = new T.Quaternion(), qb = new T.Quaternion();
  function move(dt, now) {
    frame();
    eye.x = damp(eye.x, wantEye.x, 3.4, dt); eye.y = damp(eye.y, wantEye.y, 3.4, dt); eye.z = damp(eye.z, wantEye.z, 3.4, dt);
    look.x = damp(look.x, wantLook.x, 3.4, dt); look.y = damp(look.y, wantLook.y, 3.4, dt); look.z = damp(look.z, wantLook.z, 3.4, dt);
    const sway = Math.abs(at.x) > 1 || calm ? 0 : 1;
    drift.x = damp(drift.x, at.x * 0.22 * sway, 3, dt); drift.y = damp(drift.y, at.y * 0.12 * sway, 3, dt);
    cam.position.copy(eye).add(drift); cam.lookAt(look);

    pull = damp(pull, stage === "room" ? (hover === "drawer" ? 0.16 : 0) : 1.78, 4.2, dt);
    drawer.position.z = pull;
    const out = stage === "pack" || stage === "card";
    shade.material.opacity = damp(shade.material.opacity, out ? 0.72 : 0, 3.5, dt);
    shade.visible = shade.material.opacity > 0.01;
    const slim = aspect < 1;

    for (const p of packs) {
      const mine = p === pack;
      p.k = damp(p.k, mine ? 1 : 0, 3.6, dt);
      p.open = damp(p.open, mine && lidGo ? 1 : 0, 5, dt);
      const k = ease(Math.min(1, Math.max(0, p.k)));
      const lift = stage === "drawer" && hover === `pack:${p.key}` ? 0.12 : 0;
      p.up = damp(p.up || 0, lift, 8, dt);
      A.set(p.x, -0.9 + PD / 2 + p.up, 1.3 + pull);
      B.copy(SHOW).add(C.set(0, fan && mine ? (slim ? -2.05 : -1.95) : -0.76, -0.2));
      p.drop = p.drop ? p.drop.lerp(B, calm ? 1 : 1 - Math.exp(-4 * dt)) : B.clone();
      p.root.position.lerpVectors(A, p.drop, k);
      p.root.position.y += Math.sin(k * Math.PI) * 0.7;
      p.root.quaternion.slerpQuaternions(flat, up, k);
      p.root.rotation.z += calm || !lift ? 0 : Math.sin(now / 75) * 0.02;
      p.lid.rotation.x = -p.open * 2.15;
      p.root.updateMatrixWorld();

      p.cards.forEach((c, i) => {
        const goal = mine && fan ? 1 : 0;
        c.t = damp(c.t, goal, goal ? 3.4 - i * 0.35 : 6, dt);
        c.mesh.visible = p.open > 0.02 || c.t > 0.01;
        const zin = (i - 1) * 0.06;
        A.set(0, 0.72, zin); p.root.localToWorld(A);
        B.set(0, 1.85, zin); p.root.localToWorld(B);
        const o = i - 1, chosen = sel === i, any = sel >= 0;
        const gap = slim ? 0.56 : 1.24;
        if (chosen) { C.set(0, slim ? 0.3 : 0.16, 0.75); c.goal = slim ? 1.32 : 1.22; c.turn = 0; }
        else if (any) { C.set((o === 0 ? (sel === 0 ? 1 : -1) : o) * (slim ? 0.95 : 1.62), slim ? 0.15 : 0.1, -0.35 - Math.abs(o) * 0.05); c.goal = 0.92; c.turn = -(o === 0 ? (sel === 0 ? 1 : -1) : o) * 0.1; }
        else { C.set(o * gap, 0.2 - Math.abs(o) * (slim ? 0.09 : 0.05) + (hover === `card:${i}` ? 0.1 : 0), slim ? -Math.abs(o) * 0.1 : 0); c.goal = slim ? 1.12 : 1.14; c.turn = -o * (slim ? 0.13 : 0.045); }
        c.pos.lerp(C, calm ? 1 : 1 - Math.exp(-6 * dt));
        c.scale = damp(c.scale, c.goal, 6, dt);
        c.tilt = damp(c.tilt || 0, c.turn, 6, dt);
        C.copy(SHOW).add(c.pos);
        if (!calm) C.y += Math.sin(now / 1100 + i * 1.7) * 0.014;
        const rise = Math.min(1, c.t / 0.45), go = ease(Math.max(0, (c.t - 0.45) / 0.55));
        A.lerp(B, ease(rise)); c.mesh.position.lerpVectors(A, C, go);
        qa.copy(p.root.quaternion);
        qb.setFromEuler(c.rot.set(calm ? 0 : -drift.y * 0.5, (calm ? 0 : drift.x * 0.6) + Math.sin(go * Math.PI) * 0.9, c.tilt));
        c.mesh.quaternion.slerpQuaternions(qa, qb, go);
        if (!calm && hover === `card:${i}`) c.mesh.rotateZ(Math.sin(now / 80) * 0.018);
        c.mesh.scale.setScalar(1 + (c.scale - 1) * go);
        c.mesh.renderOrder = 2;
      });
    }
  }

  /* ---------- loop, only while on screen ---------- */
  let last = 0, frameId = 0;
  const tick = (now) => {
    frameId = requestAnimationFrame(tick);
    move(Math.min(0.05, (now - last) / 1000 || 0.016), now);
    last = now;
    gl.render(scene, cam);
  };
  new IntersectionObserver(([e]) => {
    shown = e.isIntersecting;
    cancelAnimationFrame(frameId);
    if (shown) { last = performance.now(); frameId = requestAnimationFrame(tick); if (!calm) video?.play().catch(() => {}); } else video?.pause();
  }).observe(box);
  show();
}
