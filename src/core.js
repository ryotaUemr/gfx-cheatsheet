'use strict';
const DEMOS = [];  // each src/demos/*.js pushes demo definitions here
// =====================================================================
//  Core: math / meshes / WebGPU helpers / Demo framework
// =====================================================================
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const M4 = {
  ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2); const m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = f / (n - f); m[11] = -1; m[14] = n * f / (n - f); return m; },
  ortho(l, r, b, t, n, f) { const m = M4.ident(); m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = 1 / (n - f); m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = n / (n - f); return m; },
  lookAt(e, t, u) {
    const z = V3.norm(V3.sub(e, t)); let x = V3.cross(u, z);
    if (V3.len(x) < 1e-5) x = V3.cross([0, 0, 1], z);
    x = V3.norm(x); const y = V3.cross(z, x); const m = M4.ident();
    m[0] = x[0]; m[4] = x[1]; m[8] = x[2]; m[1] = y[0]; m[5] = y[1]; m[9] = y[2]; m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
    m[12] = -V3.dot(x, e); m[13] = -V3.dot(y, e); m[14] = -V3.dot(z, e); return m;
  },
  invert(a) {
    const o = new Float32Array(16);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; if (!det) return M4.ident(); det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },
  transpose(a) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r * 4 + c]; return o; },
  trs(t, r, s) { // T * Ry * Rx * Rz * S
    const [rx, ry, rz] = r, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const Rz = [cz, sz, 0, -sz, cz, 0, 0, 0, 1], Rx = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
    const m3 = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let rr = 0; rr < 3; rr++) { let v = 0; for (let k = 0; k < 3; k++) v += a[k * 3 + rr] * b[c * 3 + k]; o[c * 3 + rr] = v; } return o; };
    const R = m3(Ry, m3(Rx, Rz)); const m = M4.ident();
    for (let c = 0; c < 3; c++) for (let rr = 0; rr < 3; rr++) m[c * 4 + rr] = R[c * 3 + rr] * s[c];
    m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; return m;
  },
  xform(m, p) { const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [x / w, y / w, z / w]; },
};

// ---------------- noise (JS) ----------------
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
function fbm3(x, y, z, o = 4) { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * vnoise3(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; } return s; }

// ---------------- meshes: 8 floats / vertex (pos3 nrm3 uv2) ----------------
const Mesh = {
  plane(sx, sz, uvs = 1, seg = 1) {
    const v = [], i = [];
    for (let z = 0; z <= seg; z++) for (let x = 0; x <= seg; x++) { const u = x / seg, w = z / seg; v.push((u - 0.5) * sx, 0, (w - 0.5) * sz, 0, 1, 0, u * uvs, w * uvs); }
    for (let z = 0; z < seg; z++) for (let x = 0; x < seg; x++) { const a = z * (seg + 1) + x, b = a + 1, c = a + seg + 1, d = c + 1; i.push(a, c, b, b, c, d); }
    return { v: new Float32Array(v), i: new Uint32Array(i) };
  },
  box(sx, sy, sz) {
    const v = [], i = []; const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const face = (n, u, w, cu, cw) => { const b = v.length / 8;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [n[0] * hx + u[0] * a * hx + w[0] * c * hx, n[1] * hy + u[1] * a * hy + w[1] * c * hy, n[2] * hz + u[2] * a * hz + w[2] * c * hz];
        v.push(p[0], p[1], p[2], n[0], n[1], n[2], (a * 0.5 + 0.5) * cu, (c * 0.5 + 0.5) * cw); }
      i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    // faces: normal, u axis, v axis (u x v = n for CCW)
    face([1, 0, 0], [0, 0, -1], [0, 1, 0], sz, sy); face([-1, 0, 0], [0, 0, 1], [0, 1, 0], sz, sy);
    face([0, 1, 0], [1, 0, 0], [0, 0, -1], sx, sz); face([0, -1, 0], [1, 0, 0], [0, 0, 1], sx, sz);
    face([0, 0, 1], [1, 0, 0], [0, 1, 0], sx, sy); face([0, 0, -1], [-1, 0, 0], [0, 1, 0], sx, sy);
    return { v: new Float32Array(v), i: new Uint32Array(i) };
  },
  sphere(r = 1, seg = 48, rings = 32) {
    const v = [], i = [];
    for (let y = 0; y <= rings; y++) { const th = y / rings * Math.PI; for (let x = 0; x <= seg; x++) { const ph = x / seg * Math.PI * 2; const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), -Math.sin(th) * Math.sin(ph)]; v.push(n[0] * r, n[1] * r, n[2] * r, n[0], n[1], n[2], x / seg, y / rings); } }
    for (let y = 0; y < rings; y++) for (let x = 0; x < seg; x++) { const a = y * (seg + 1) + x, b = a + 1, c = a + seg + 1, d = c + 1; i.push(a, c, b, b, c, d); }
    return { v: new Float32Array(v), i: new Uint32Array(i) };
  },
  torus(R = 1, r = 0.35, seg = 64, sides = 24) {
    const v = [], i = [];
    for (let s = 0; s <= seg; s++) { const u = s / seg * Math.PI * 2; for (let t = 0; t <= sides; t++) { const w = t / sides * Math.PI * 2; const n = [Math.cos(w) * Math.cos(u), Math.sin(w), -Math.cos(w) * Math.sin(u)]; const c = [R * Math.cos(u), 0, -R * Math.sin(u)]; v.push(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r, n[0], n[1], n[2], s / seg * 4, t / sides); } }
    for (let s = 0; s < seg; s++) for (let t = 0; t < sides; t++) { const a = s * (sides + 1) + t, b = a + 1, c = a + sides + 1, d = c + 1; i.push(a, c, b, b, c, d); }
    return { v: new Float32Array(v), i: new Uint32Array(i) };
  },
  cylinder(r = 0.5, h = 1, seg = 32) {
    const v = [], i = [];
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, c = Math.cos(a), sn = -Math.sin(a); v.push(c * r, -h / 2, sn * r, c, 0, sn, s / seg, 0, c * r, h / 2, sn * r, c, 0, sn, s / seg, 1); }
    for (let s = 0; s < seg; s++) { const a = s * 2; i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    for (const [y, ny] of [[h / 2, 1], [-h / 2, -1]]) { const b = v.length / 8; v.push(0, y, 0, 0, ny, 0, 0.5, 0.5);
      for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2; v.push(Math.cos(a) * r, y, -Math.sin(a) * r, 0, ny, 0, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); }
      for (let s = 0; s < seg; s++) ny > 0 ? i.push(b, b + 1 + s, b + 2 + s) : i.push(b, b + 2 + s, b + 1 + s); }
    return { v: new Float32Array(v), i: new Uint32Array(i) };
  },
  displace(m, fn) { // displace along normal, recompute normals (keeps seams by position welding)
    const v = m.v.slice(), n = v.length / 8;
    for (let k = 0; k < n; k++) { const o = k * 8, d = fn(v[o], v[o + 1], v[o + 2]); v[o] += v[o + 3] * d; v[o + 1] += v[o + 4] * d; v[o + 2] += v[o + 5] * d; }
    const acc = new Map(), key = (o) => `${v[o].toFixed(4)},${v[o + 1].toFixed(4)},${v[o + 2].toFixed(4)}`;
    for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t] * 8, m.i[t + 1] * 8, m.i[t + 2] * 8];
      const e1 = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]], e2 = [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]]; const fnm = V3.cross(e1, e2);
      for (const o of [a, b, c]) { const kk = key(o); const s = acc.get(kk) || [0, 0, 0]; acc.set(kk, V3.add(s, fnm)); } }
    for (let k = 0; k < n; k++) { const o = k * 8, nn = V3.norm(acc.get(key(o)) || [0, 1, 0]); v[o + 3] = nn[0]; v[o + 4] = nn[1]; v[o + 5] = nn[2]; }
    return { v, i: m.i };
  },
};

// ---------------- WebGPU globals ----------------
let D = null, FMT = 'bgra8unorm';
const U = () => GPUBufferUsage, T = () => GPUTextureUsage;
const L = {}; const S = {}; const G = {};
const modCache = new Map();
const FRAME_FLOATS = 236;

const PRELUDE = /* wgsl */`
struct Frame {
  viewProj: mat4x4f, view: mat4x4f, proj: mat4x4f, invProj: mat4x4f, invViewProj: mat4x4f, prevViewProj: mat4x4f,
  lightVP: array<mat4x4f, 6>,
  camPos: vec4f, lightDir: vec4f, lightColor: vec4f, res: vec4f, misc: vec4f,
  p0: vec4f, p1: vec4f, p2: vec4f, dbg: vec4f, splits: vec4f, jitter: vec4f,
};
struct Obj { model: mat4x4f, nmat: mat4x4f, color: vec4f, params: vec4f };
@group(0) @binding(0) var<uniform> F: Frame;
const PI: f32 = 3.14159265;
fn sideMode(px: f32) -> i32 { return i32(select(F.misc.w, F.misc.z, px < F.misc.y) + 0.5); }
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn hash13(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn vnoise(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3f(1, 0, 0)), u.x), mix(hash13(i + vec3f(0, 1, 0)), hash13(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(hash13(i + vec3f(0, 0, 1)), hash13(i + vec3f(1, 0, 1)), u.x), mix(hash13(i + vec3f(0, 1, 1)), hash13(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
fn fbm(p: vec3f) -> f32 { var a = 0.5; var s = 0.0; var q = p; for (var i = 0; i < 5; i++) { s += a * vnoise(q); q = q * 2.03 + vec3f(1.7, 9.2, 3.1); a *= 0.5; } return s; }
fn toSRGB(c: vec3f) -> vec3f { return pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)); }
fn aces(x: vec3f) -> vec3f { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); }
fn skyAmb(d: vec3f) -> vec3f {
  if (d.y >= 0.0) { return mix(vec3f(0.62, 0.68, 0.75), vec3f(0.2, 0.36, 0.75), sqrt(d.y)); }
  return mix(vec3f(0.62, 0.68, 0.75), vec3f(0.13, 0.12, 0.11), sqrt(clamp(-d.y * 2.0, 0.0, 1.0)));
}
fn sky(d: vec3f) -> vec3f { let s = max(dot(d, F.lightDir.xyz), 0.0); return skyAmb(d) + vec3f(1.0, 0.9, 0.75) * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.25); }
fn basis(n: vec3f) -> mat3x3f {
  let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn D_GGX(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn G_Smith(nv: f32, nl: f32, r: f32) -> f32 { let k = (r + 1.0) * (r + 1.0) / 8.0; return (nv / (nv * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k)); }
fn F_Schlick(c: f32, f0: vec3f) -> vec3f { return f0 + (1.0 - f0) * pow(1.0 - c, 5.0); }
fn pbrDirect(N: vec3f, V: vec3f, L: vec3f, albedo: vec3f, metal: f32, rough: f32) -> vec3f {
  let H = normalize(V + L); let nl = max(dot(N, L), 0.0); let nv = max(dot(N, V), 1e-4); let nh = max(dot(N, H), 0.0); let vh = max(dot(V, H), 0.0);
  let a = max(rough * rough, 0.002); let f0 = mix(vec3f(0.04), albedo, metal); let Fr = F_Schlick(vh, f0);
  let spec = D_GGX(nh, a) * G_Smith(nv, nl, rough) * Fr / (4.0 * nv * max(nl, 1e-4));
  let kd = (1.0 - Fr) * (1.0 - metal); return (kd * albedo / PI + spec) * nl;
}
fn envApprox(N: vec3f, V: vec3f, albedo: vec3f, metal: f32, rough: f32) -> vec3f {
  let R = reflect(-V, N); let nv = max(dot(N, V), 0.0); let f0 = mix(vec3f(0.04), albedo, metal);
  let Fr = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  let bR = normalize(mix(R, N, rough * rough));
  let spec = mix(sky(bR), skyAmb(bR), clamp(rough * 1.5, 0.0, 1.0)) * Fr;
  return skyAmb(N) * albedo * (1.0 - metal) * 0.8 + spec;
}
fn viewPosFromDepth(uv: vec2f, d: f32) -> vec3f { let v = F.invProj * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0); return v.xyz / v.w; }
fn worldPosFromDepth(uv: vec2f, d: f32) -> vec3f { let v = F.invViewProj * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0); return v.xyz / v.w; }
fn projUV(clip: vec4f) -> vec2f { return vec2f(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5); }
fn poisson(i: i32) -> vec2f {
  var P = array<vec2f, 16>(vec2f(-0.9420, -0.3991), vec2f(0.9456, -0.7689), vec2f(-0.0942, -0.9294), vec2f(0.3450, 0.2939),
    vec2f(-0.9159, 0.4577), vec2f(-0.8154, -0.8791), vec2f(-0.3828, 0.2768), vec2f(0.9748, 0.7565), vec2f(0.4432, -0.9751), vec2f(0.5374, -0.4737),
    vec2f(-0.2650, -0.4189), vec2f(0.7920, 0.1909), vec2f(-0.2419, 0.9971), vec2f(-0.8141, 0.9144), vec2f(0.1998, 0.7864), vec2f(0.1438, -0.1410));
  return P[i];
}
fn viewToWorldDir(v: vec3f) -> vec3f { return transpose(mat3x3f(F.view[0].xyz, F.view[1].xyz, F.view[2].xyz)) * v; }
`;
const MESH_VS = /* wgsl */`
@group(1) @binding(0) var<uniform> O: Obj;
struct VOut { @builtin(position) pos: vec4f, @location(0) wpos: vec3f, @location(1) nrm: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) prm: vec4f };
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f) -> VOut {
  var o: VOut; let w = O.model * vec4f(p, 1.0); o.wpos = w.xyz; o.nrm = (O.nmat * vec4f(n, 0.0)).xyz; o.uv = uv; o.col = O.color; o.prm = O.params; o.pos = F.viewProj * w; return o;
}
`;
const FS_VS = /* wgsl */`
struct FSO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vsFull(@builtin(vertex_index) i: u32) -> FSO { var o: FSO; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2f(p.x, 1.0 - p.y); return o; }
`;
const SHADOW_SRC = PRELUDE + /* wgsl */`
@group(1) @binding(0) var<uniform> O: Obj;
@group(2) @binding(0) var<uniform> SI: vec4f;
@vertex fn vsShadow(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f) -> @builtin(position) vec4f {
  return F.lightVP[u32(SI.x)] * (O.model * vec4f(p, 1.0));
}
`;

function shaderModule(code, tag) {
  if (modCache.has(code)) return modCache.get(code);
  const m = D.createShaderModule({ code, label: tag });
  m.getCompilationInfo().then((info) => { for (const msg of info.messages) if (msg.type === 'error') console.error(`[WGSL ${tag}] ${msg.lineNum}:${msg.linePos} ${msg.message}`); });
  modCache.set(code, m); return m;
}
function BGL(types) {
  return D.createBindGroupLayout({ entries: types.map((t, i) => {
    const e = { binding: i, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT };
    switch (t) {
      case 'u': e.buffer = { type: 'uniform' }; break;
      case 'ud': e.buffer = { type: 'uniform', hasDynamicOffset: true }; break;
      case 't': e.texture = { sampleType: 'float' }; break;
      case 'tu': e.texture = { sampleType: 'unfilterable-float' }; break;
      case 'td': e.texture = { sampleType: 'depth' }; break;
      case 'tda': e.texture = { sampleType: 'depth', viewDimension: '2d-array' }; break;
      case 's': e.sampler = { type: 'filtering' }; break;
      case 'sc': e.sampler = { type: 'comparison' }; break;
    }
    return e; }) });
}
function BG(layout, res) {
  return D.createBindGroup({ layout, entries: res.map((r, i) => {
    let resource = r;
    if (r instanceof GPUBuffer) resource = { buffer: r };
    else if (r instanceof GPUTexture) resource = r.createView();
    return { binding: i, resource }; }) });
}
function makeTex(w, h, format, o = {}) {
  return D.createTexture({ size: [w, h, o.layers || 1], format, sampleCount: o.samples || 1, mipLevelCount: o.mips || 1,
    usage: o.usage || (GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING) });
}
const VLAYOUT = [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] }];
function meshPipe(o) {
  const code = PRELUDE + MESH_VS + (o.code || '');
  const mod = shaderModule(code, o.tag || 'mesh');
  const layouts = [L.frame, L.obj]; if (o.extra) layouts.push(o.extra);
  const desc = {
    layout: D.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module: mod, entryPoint: o.vs || 'vs', buffers: VLAYOUT },
    primitive: { topology: 'triangle-list', cullMode: o.cull || 'back' },
    multisample: { count: o.samples || 1 },
  };
  if (o.fs !== null) desc.fragment = { module: mod, entryPoint: o.fs || 'fs', targets: (o.targets || [FMT]).map((f) => ({ format: f, blend: o.blend })) };
  if (o.depth !== null) desc.depthStencil = { format: o.depth || 'depth32float', depthWriteEnabled: o.depthWrite !== false, depthCompare: o.depthCompare || 'less' };
  return D.createRenderPipeline(desc);
}
function fsPipe(o) {
  const code = PRELUDE + FS_VS + o.code; const mod = shaderModule(code, o.tag || 'fs');
  const layouts = [L.frame]; if (o.extra) layouts.push(o.extra);
  return D.createRenderPipeline({
    layout: D.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module: mod, entryPoint: 'vsFull' },
    fragment: { module: mod, entryPoint: o.fs || 'fs', targets: (o.targets || [FMT]).map((f) => ({ format: f, blend: o.blend })) },
    primitive: { topology: 'triangle-list' },
  });
}
const BLEND_ADD = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } };
function colorAtt(view, clear = [0, 0, 0, 1], load = 'clear', resolveTarget) { const a = { view, clearValue: clear, loadOp: load, storeOp: 'store' }; if (resolveTarget) a.resolveTarget = resolveTarget; return a; }
function depthAtt(view) { return { view, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }; }
function fsPass(enc, pipe, outView, frameBG, bg1, load = 'clear') {
  const p = enc.beginRenderPass({ colorAttachments: [colorAtt(outView, [0, 0, 0, 1], load)] });
  p.setPipeline(pipe); p.setBindGroup(0, frameBG); if (bg1) p.setBindGroup(1, bg1); p.draw(3); p.end();
}
const meshCache = new Map();
function gpuMesh(name, fn) {
  if (meshCache.has(name)) return meshCache.get(name);
  const m = fn();
  const vb = D.createBuffer({ size: m.v.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); D.queue.writeBuffer(vb, 0, m.v);
  const ib = D.createBuffer({ size: m.i.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); D.queue.writeBuffer(ib, 0, m.i);
  const g = { vb, ib, count: m.i.length }; meshCache.set(name, g); return g;
}
const ME = {
  ground: (s = 24, uv = 1) => gpuMesh(`plane${s}_${uv}`, () => Mesh.plane(s, s, uv)),
  sphere: () => gpuMesh('sphere', () => Mesh.sphere(1, 64, 40)),
  torus: () => gpuMesh('torus', () => Mesh.torus(1, 0.38)),
  thinTorus: () => gpuMesh('thintorus', () => Mesh.torus(1, 0.16, 64, 16)),
  box: () => gpuMesh('box', () => Mesh.box(1, 1, 1)),
  cyl: () => gpuMesh('cyl', () => Mesh.cylinder(0.5, 1, 32)),
  rock: (k = 0) => gpuMesh('rock' + k, () => Mesh.displace(Mesh.sphere(1, 48, 32), (x, y, z) => (fbm3(x * 1.6 + k * 7, y * 1.6, z * 1.6) - 0.5) * 0.7)),
};

// ---------- brick texture (shared): rgb albedo, a height ----------
let brickTex = null;
function getBrickTex() {
  if (brickTex) return brickTex;
  const N = 512, lv = Math.log2(N) + 1;
  brickTex = D.createTexture({ size: [N, N], format: 'rgba8unorm', mipLevelCount: lv, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  let data = new Uint8Array(N * N * 4);
  const bw = 128, bh = 64, mortar = 7;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const row = Math.floor(y / bh), off = (row % 2) * bw / 2, bx = Math.floor((x + off) / bw) % (N / bw);
    const lx = (x + off) % bw, ly = y % bh; const e = Math.min(lx, bw - 1 - lx, ly, bh - 1 - ly);
    const n = fbm3(x / 24, y / 24, 0.5, 4), n2 = fbm3(x / 5, y / 5, 3.1, 3);
    let h, c;
    if (e < mortar) { h = 0.1 + n2 * 0.15; const g = 0.42 + n2 * 0.15; c = [g, g * 0.97, g * 0.92]; }
    else { const bev = Math.min(1, (e - mortar) / 7); h = 0.55 + 0.4 * Math.sqrt(bev) + (n - 0.5) * 0.18 + (n2 - 0.5) * 0.08;
      const hv = hash3(bx, row, 7); c = [0.55 + hv * 0.2 + (n - 0.5) * 0.2, 0.22 + hv * 0.1 + (n - 0.5) * 0.1, 0.16 + hv * 0.06]; }
    const o = (y * N + x) * 4; data[o] = Math.max(0, Math.min(255, c[0] * 255)); data[o + 1] = Math.max(0, Math.min(255, c[1] * 255)); data[o + 2] = Math.max(0, Math.min(255, c[2] * 255)); data[o + 3] = Math.max(0, Math.min(255, h * 255));
  }
  let size = N;
  for (let l = 0; l < lv; l++) {
    D.queue.writeTexture({ texture: brickTex, mipLevel: l }, data, { bytesPerRow: size * 4 }, [size, size]);
    if (size === 1) break;
    const ns = size >> 1, nd = new Uint8Array(ns * ns * 4);
    for (let y = 0; y < ns; y++) for (let x = 0; x < ns; x++) for (let c = 0; c < 4; c++) { const s = (yy, xx) => data[((y * 2 + yy) * size + (x * 2 + xx)) * 4 + c]; nd[(y * ns + x) * 4 + c] = (s(0, 0) + s(0, 1) + s(1, 0) + s(1, 1)) >> 2; }
    data = nd; size = ns;
  }
  return brickTex;
}

async function initGPU() {
  if (!navigator.gpu) throw new Error('このブラウザはWebGPUに対応していません');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) throw new Error('WebGPUアダプタを取得できませんでした');
  D = await ad.requestDevice();
  D.addEventListener('uncapturederror', (e) => console.error('[GPU]', e.error.message));
  FMT = navigator.gpu.getPreferredCanvasFormat();
  L.frame = BGL(['u']); L.obj = BGL(['ud']); L.idx = BGL(['u']);
  S.lin = D.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  S.rep = D.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 16 });
  S.cmp = D.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
  // shadow index uniforms
  G.idxBuf = D.createBuffer({ size: 256 * 6, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  G.idxBG = [];
  for (let i = 0; i < 6; i++) { D.queue.writeBuffer(G.idxBuf, i * 256, new Float32Array([i, 0, 0, 0])); G.idxBG.push(D.createBindGroup({ layout: L.idx, entries: [{ binding: 0, resource: { buffer: G.idxBuf, offset: i * 256, size: 16 } }] })); }
  const smod = shaderModule(SHADOW_SRC, 'shadow');
  G.shadowPipe = D.createRenderPipeline({
    layout: D.createPipelineLayout({ bindGroupLayouts: [L.frame, L.obj, L.idx] }),
    vertex: { module: smod, entryPoint: 'vsShadow', buffers: VLAYOUT },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' },
  });
}

// ---------- shadow helpers ----------
function makeShadow(size, layers = 1) {
  const tex = makeTex(size, size, 'depth32float', { layers });
  const views = []; for (let i = 0; i < layers; i++) views.push(tex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
  return { tex, size, views, view: layers > 1 ? tex.createView({ dimension: '2d-array' }) : tex.createView({ dimension: '2d' }) };
}
function renderShadow(enc, d, sm, layer) {
  const p = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: depthAtt(sm.views[layer]) });
  p.setPipeline(G.shadowPipe); p.setBindGroup(0, d.frameBG); p.setBindGroup(2, G.idxBG[layer]);
  d.draw(p, (o) => o.shadow); p.end();
}
function lightMatrix(dir, center, r, res = 0) {
  let c = center;
  const up = Math.abs(dir[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
  if (res > 0) { // texel snapping
    const lv = M4.lookAt([0, 0, 0], V3.mul(dir, -1), up); const lc = M4.xform(lv, c); const tx = 2 * r / res;
    lc[0] = Math.floor(lc[0] / tx) * tx; lc[1] = Math.floor(lc[1] / tx) * tx; c = M4.xform(M4.invert(lv), lc);
  }
  const eye = V3.add(c, V3.mul(dir, r + 60));
  return M4.mul(M4.ortho(-r, r, -r, r, 0.1, 2 * r + 120), M4.lookAt(eye, c, up));
}

// =====================================================================
//  Demo framework
// =====================================================================
const DPR = () => Math.min(window.devicePixelRatio || 1, 1.5);
class Demo {
  constructor(def, el) {
    this.def = def; this.el = el; this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('webgpu'); this.ctx.configure({ device: D, format: FMT, alphaMode: 'opaque' });
    this.P = new Float32Array(16); this.modeL = def.def[0]; this.modeR = def.def[1]; this.split = 0.5;
    this.cam = Object.assign({ yaw: 0.6, pitch: 0.38, dist: 8, target: [0, 1, 0], fov: 50, near: 0.1, far: 120, auto: true, minPitch: -0.1, maxPitch: 1.45 }, def.cam || {});
    this.light = { dir: V3.norm([0.5, 0.8, 0.3]), intensity: 1, color: [1, 1, 1] };
    this.lightVP = []; this.splits = [0, 0, 0, 0]; this.jitter = [0, 0, 0, 0];
    this.objs = []; this.frameBuf = D.createBuffer({ size: 1024, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.frameBG = BG(L.frame, [this.frameBuf]);
    this.w = 0; this.h = 0; this.t = 0; this.last = 0; this.frameNo = 0; this.prevVP = null; this.visible = false; this.dragging = false; this.histValid = false;
    for (const c of def.controls || []) if (c.key) this.setParam(c.key, c.value);
  }
  setParam(key, v) { const [p, comp] = key.split('.'); const base = { p0: 0, p1: 4, p2: 8, dbg: 12 }[p]; this.P[base + 'xyzw'.indexOf(comp)] = v; }
  getParam(key) { const [p, comp] = key.split('.'); const base = { p0: 0, p1: 4, p2: 8, dbg: 12 }[p]; return this.P[base + 'xyzw'.indexOf(comp)]; }
  obj(mesh, o = {}) {
    const ob = Object.assign({ mesh, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], color: [0.8, 0.8, 0.8, 1], params: [0, 0, 0, 0], shadow: true }, o);
    if (typeof ob.scale === 'number') ob.scale = [ob.scale, ob.scale, ob.scale];
    if (ob.color.length === 3) ob.color = [...ob.color, 1];
    this.objs.push(ob); return ob;
  }
  finalize() {
    this.objBuf = D.createBuffer({ size: Math.max(1, this.objs.length) * 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.objBG = D.createBindGroup({ layout: L.obj, entries: [{ binding: 0, resource: { buffer: this.objBuf, size: 160 } }] });
    this.objs.forEach((_, i) => this.writeObj(i));
  }
  writeObj(i) {
    const o = this.objs[i]; const m = M4.trs(o.pos, o.rot, o.scale); const n = M4.transpose(M4.invert(m));
    const a = new Float32Array(40); a.set(m, 0); a.set(n, 16); a.set(o.color, 32); a.set(o.params, 36);
    D.queue.writeBuffer(this.objBuf, i * 256, a);
  }
  draw(pass, filter) {
    let cur = null;
    this.objs.forEach((o, i) => {
      if (filter && !filter(o)) return;
      pass.setBindGroup(1, this.objBG, [i * 256]);
      if (cur !== o.mesh) { pass.setVertexBuffer(0, o.mesh.vb); pass.setIndexBuffer(o.mesh.ib, 'uint32'); cur = o.mesh; }
      pass.drawIndexed(o.mesh.count);
    });
  }
  eye() { const c = this.cam; return V3.add(c.target, [Math.cos(c.pitch) * Math.sin(c.yaw) * c.dist, Math.sin(c.pitch) * c.dist, Math.cos(c.pitch) * Math.cos(c.yaw) * c.dist]); }
  frameArray(over = {}) {
    const f = new Float32Array(FRAME_FLOATS);
    const vp = over.viewProj || this.viewProj;
    f.set(vp, 0); f.set(this.view, 16); f.set(over.proj || this.proj, 32); f.set(M4.invert(over.proj || this.proj), 48); f.set(M4.invert(vp), 64);
    f.set(this.prevVP || this.viewProj, 80);
    for (let i = 0; i < 6; i++) f.set(this.lightVP[i] || M4.ident(), 96 + i * 16);
    f.set([...this.camPos, 1], 192); f.set([...this.light.dir, this.light.intensity], 196); f.set([...this.light.color, 1], 200);
    f.set([this.w, this.h, 1 / this.w, 1 / this.h], 204); f.set([this.t, this.split * this.w, this.modeL, this.modeR], 208);
    f.set(this.P, 212); f.set(this.splits, 228); f.set(over.jitter || this.jitter, 232);
    return f;
  }
  tick(now) {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016; this.last = now; this.t += dt; this.frameNo++;
    const dpr = DPR(); const w = Math.max(16, Math.floor(this.canvas.clientWidth * dpr)), h = Math.max(16, Math.floor(this.canvas.clientHeight * dpr));
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; this.histValid = false; this.def.resize && this.def.resize(this, w, h); }
    if (this.cam.auto && !this.dragging && !window.__freeze) { this.autoT = (this.autoT || 0) + dt; if (this.cam.sway) { const s = this.cam.sway; this.cam.yaw = s[0] + s[1] * Math.sin(this.autoT * s[2]); } else this.cam.yaw += dt * (this.def.spin ?? 0.12); }
    this.def.update && this.def.update(this, this.t, dt);
    this.camPos = this.eye();
    this.view = M4.lookAt(this.camPos, this.cam.target, [0, 1, 0]);
    this.proj = M4.persp(this.cam.fov * Math.PI / 180, w / h, this.cam.near, this.cam.far);
    this.viewProj = M4.mul(this.proj, this.view);
    this.def.preRender && this.def.preRender(this);
    D.queue.writeBuffer(this.frameBuf, 0, this.frameArray());
  }
  render(enc) { const view = this.ctx.getCurrentTexture().createView(); this.def.render(this, enc, view); this.prevVP = this.viewProj; }
}
