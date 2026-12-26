// Materials for the studio: procedural surfaces, light passing through things, rim light,
// candle flame, water caustics and lamp fog.
import * as T from "three";

/* ---------- repeating noise ---------- */
const hash = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const smooth = (t) => t * t * (3 - 2 * t);
export function noise(x, y, px, py, s = 0) {
  const X = Math.floor(x), Y = Math.floor(y), u = smooth(x - X), v = smooth(y - Y), m = (a, n) => ((a % n) + n) % n;
  const a = hash(m(X, px), m(Y, py), s), b = hash(m(X + 1, px), m(Y, py), s), c = hash(m(X, px), m(Y + 1, py), s), d = hash(m(X + 1, px), m(Y + 1, py), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(u, v, px, py, oct = 4, s = 0) {
  let sum = 0, amp = 0.5, all = 0;
  for (let i = 0; i < oct; i++) { sum += noise(u * px, v * py, px, py, s + i) * amp; all += amp; amp *= 0.5; px *= 2; py *= 2; }
  return sum / all;
}
function cells(u, v, n) {
  const x = u * n, y = v * n, X = Math.floor(x), Y = Math.floor(y);
  let a = 9, b = 9;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = ((X + i) % n + n) % n, cy = ((Y + j) % n + n) % n;
    const d = Math.hypot(X + i + hash(cx, cy, 5) - x, Y + j + hash(cx, cy, 9) - y);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}

/* One height function gives the colour, the normal map and the roughness map */
export function surface({ size = 384, height, from, to, bump = 1, rough = [0.6, 0.9], repeat = [1, 1] }) {
  const n = size, h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = height(x / n, y / n);
  const A = new T.Color(from), B = new T.Color(to);
  A.convertLinearToSRGB(); B.convertLinearToSRGB();
  const col = new Uint8Array(n * n * 4), nor = new Uint8Array(n * n * 4), rou = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, k = i * 4, v = Math.min(1, Math.max(0, h[i]));
    col[k] = (A.r + (B.r - A.r) * v) * 255; col[k + 1] = (A.g + (B.g - A.g) * v) * 255; col[k + 2] = (A.b + (B.b - A.b) * v) * 255; col[k + 3] = 255;
    const dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * bump * n / 90, dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * bump * n / 90, l = Math.hypot(dx, dy, 1);
    nor[k] = (-dx / l * 0.5 + 0.5) * 255; nor[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nor[k + 2] = (1 / l * 0.5 + 0.5) * 255; nor[k + 3] = 255;
    const r = (rough[0] + (rough[1] - rough[0]) * v) * 255; rou[k] = rou[k + 1] = rou[k + 2] = r; rou[k + 3] = 255;
  }
  const tex = (d, srgb) => {
    const t = new T.DataTexture(d, n, n);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(rou), roughness: 1 };
}
export const looks = {
  plaster: (s) => surface({ size: s, height: (u, v) => fbm(u, v, 6, 6, 5) * 0.7 + noise(u * 90, v * 90, 90, 90, 3) * 0.3, from: "#4a443b", to: "#5b5448", bump: 0.16, rough: [0.82, 1], repeat: [4, 2] }),
  wood: (s) => surface({ size: s, height: (u, v) => { const w = fbm(u, v, 2, 9, 4, 7); const g = Math.sin((v * 26 + w * 7) * Math.PI) * 0.5 + 0.5; return g * 0.42 + fbm(u, v, 4, 96, 3, 2) * 0.58; }, from: "#2c211a", to: "#66513d", bump: 0.35, rough: [0.62, 0.36], repeat: [2.2, 1] }),
  leather: (s) => surface({ size: s, height: (u, v) => Math.min(1, cells(u, v, 34) * 1.6) * 0.7 + fbm(u, v, 5, 5, 3) * 0.3, from: "#8f8f8f", to: "#ffffff", bump: 0.6, rough: [0.85, 0.5] }),
  cloth: (s) => surface({ size: s, height: (u, v) => (Math.sin(u * Math.PI * 2 * 70) * Math.sin(v * Math.PI * 2 * 70)) * 0.35 + 0.4 + fbm(u, v, 8, 8, 2) * 0.25, from: "#b9b9b9", to: "#ffffff", bump: 0.4, rough: [0.95, 0.85] }),
};

/* ---------- additions to standard materials ---------- */
const patch = (m, uniforms, code) => {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = Object.entries(uniforms).map(([n, u]) => `uniform ${u.value.isVector3 || u.value.isColor ? "vec3" : "float"} ${n};`).join("\n") + "\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + code);
  };
  m.customProgramCacheKey = () => key + code;
  return m;
};
// Fresnel: edges that turn away from the camera catch the light
export const rim = (m, color = "#ffe9c4", amount = 0.35, power = 3) => patch(m, { uRim: { value: new T.Color(color).multiplyScalar(amount) }, uPow: { value: power } },
  "totalEmissiveRadiance += uRim * pow(1. - saturate(dot(normal, normalize(vViewPosition))), uPow);");
// Subsurface light: a lamp on the far side shines through thin material
export const through = (m, at, color, amount = 1) => patch(m, { uLampAt: { value: at }, uLampCol: { value: new T.Color(color).multiplyScalar(amount) } },
  "{ vec3 L = (viewMatrix * vec4(uLampAt, 1.)).xyz + vViewPosition; float d = length(L); totalEmissiveRadiance += diffuseColor.rgb * uLampCol * pow(saturate(dot(-normal, L / d) * .55 + .45), 2.) / (1. + d * d * 1.6); }");

/* ---------- things that move ---------- */
const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+4.)*.3+n(p*4.3+9.)*.15;}`;
const live = (frag, extra = {}) => new T.ShaderMaterial({
  uniforms: { t: { value: 0 }, power: { value: 1 }, tint: { value: new T.Color("#ffe6b8") } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  vertexShader: "varying vec2 u; varying vec3 nn, vv; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.); nn = normalMatrix * normal; vv = -p.xyz; gl_Position = projectionMatrix * p; }",
  fragmentShader: `uniform float t, power; uniform vec3 tint; varying vec2 u; varying vec3 nn, vv;\n${NOISE}\nvoid main(){ ${frag} }`, ...extra,
});
export const flame = () => live(`
  vec2 p = vec2(u.x - .5, u.y);
  p.x += (fb(vec2(p.y * 3. - t * 1.9, t * .4)) - .5) * .32 * p.y;
  float w = .19 * pow(max(0., 1. - p.y), .62) * smoothstep(0., .16, p.y + .02);
  float body = smoothstep(w, w * .15, abs(p.x)) * smoothstep(1., .72, p.y + n(vec2(p.x * 9., t * 3.)) * .12);
  float core = smoothstep(w * .62, 0., abs(p.x)) * smoothstep(.62, .1, p.y);
  float base = smoothstep(.13, .02, length((p - vec2(0., .07)) * vec2(1., 1.5)));
  vec3 c = mix(vec3(1., .32, .05), vec3(1., .74, .3), body) * body + vec3(1., .93, .72) * core * .9 + vec3(.12, .25, .9) * base * .55;
  gl_FragColor = vec4(c, max(body, base * .5));`);
export const caustic = () => live(`
  vec2 q = u * 5.; float s = 0.;
  for (int k = 0; k < 2; k++) { vec2 p = q * (1. + float(k) * .37) + vec2(t * .11, -t * .07) * (1. - 2. * float(k)); vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h(i + g), h(i + g + 31.)); o = .5 + .42 * sin(t * .7 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    s += pow(1. - smoothstep(0., .22, b - a), 2.2); }
  float fade = smoothstep(.5, .08, length(u - .5));
  gl_FragColor = vec4(tint * s * fade * .55 * power, 1.);`);
export const fog = () => live(`
  float edge = pow(abs(dot(normalize(nn), normalize(vv))), 1.7);
  float dust = .55 + .75 * fb(vec2(u.x * 9. + t * .05, u.y * 3. - t * .06));
  gl_FragColor = vec4(tint * edge * dust * pow(u.y, 1.5) * .3 * power, 1.);`, { side: T.DoubleSide });
export function dust(count, box) {
  const g = new T.BufferGeometry(), p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = box[k][0] + Math.random() * (box[k][1] - box[k][0]);
  g.setAttribute("position", new T.BufferAttribute(p, 3));
  const m = new T.ShaderMaterial({
    uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: "uniform float t; varying float a; void main(){ vec3 p = position; p.y += sin(t * .23 + p.x * 9.) * .22; p.x += sin(t * .17 + p.y * 5.) * .2; a = .35 + .65 * abs(sin(t * .5 + p.z * 40.)); vec4 q = modelViewMatrix * vec4(p, 1.); gl_PointSize = 26. / -q.z; gl_Position = projectionMatrix * q; }",
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .92, .76) * smoothstep(.5, 0., d) * a * .4, 1.); }",
  });
  return new T.Points(g, m);
}
// The desk varnish: a soft, blurred mirror that is strongest at low angles
export const varnish = {
  name: "Varnish",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: "uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 w; void main(){ vUv = textureMatrix * vec4(position, 1.); w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 w;
  void main(){ vec2 p = vUv.xy / vUv.w; vec3 c = vec3(0.); float a = 0.;
    for (int i = -3; i <= 3; i++) for (int j = -2; j <= 2; j++) { float g = exp(-float(i * i + j * j) * .16); c += min(texture2D(tDiffuse, p + vec2(float(i) * .0028, float(j) * .0048)).rgb, vec3(1.6)) * g; a += g; }
    float f = .05 + .95 * pow(1. - clamp(normalize(cameraPosition - w).y, 0., 1.), 5.);
    gl_FragColor = vec4(c / a, min(.34, f * .55 + .05));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
};
