// =====================================================================
//  Demos 08-12 : Shadows / AO / Post
// =====================================================================

// ---------------------------------------------------------------- 08
DEMOS.push({
  id: 'shadow-pcf', cat: 'shadow', title: 'Shadow Mapping / PCF', tagline: 'ライトから見た深度と比べて影を決める',
  covers: ['Shadow Mapping', 'PCF'],
  variants: ['影なし', 'ハード（1 tap）', 'PCF 3×3', 'PCF Poisson 16'], def: [1, 3],
  controls: [
    { label: '深度バイアス', key: 'p0.x', min: 0, max: 0.006, step: 0.0001, value: 0.0012 },
    { label: 'フィルタ半径', key: 'p0.y', min: 0.5, max: 6, step: 0.1, value: 2 },
    { type: 'select', label: '解像度', key: 'p1.x', options: [['256', 256], ['512', 512], ['1024', 1024], ['2048', 2048]], value: 512, onchange: (d, v) => d.makeSM(v) },
  ],
  cam: { dist: 10, pitch: 0.55, target: [0, 0.5, 0] }, spin: 0.08,
  desc: `<p><b>Shadow Mapping</b>では、まずライトの位置から深度だけを描いたテクスチャ（シャドウマップ）を作る。次にカメラから描くとき、各点をライト空間へ変換し、保存されている深度より奥にあれば影と判定する。</p>
  <p>1回だけの比較（ハード）は縁がギザギザになる。<b>PCF(Percentage-Closer Filtering)</b>は周囲を複数回比較して、その平均を影の濃さにする。バイアスを0にすると縞模様（shadow acne）が出て、大きくしすぎると影が物体から浮く（peter-panning）。解像度を256まで下げると、どの手法でも粗さが目立つ。</p>`,
  prompt: 'Render a directional-light shadow map (depth32float, orthographic fit to the scene), then sample it with a comparison sampler using 16-tap Poisson-disk PCF rotated per pixel; expose a constant depth bias to trade acne vs peter-panning.',
  goes: ['csm', 'ao', 'volumetric'],
  setup(d) {
    d.smL = BGL(['td', 'sc']);
    d.makeSM = (res) => { d.sm && d.sm.tex.destroy(); d.sm = makeShadow(res); d.smBG = BG(d.smL, [d.sm.view, S.cmp]); };
    d.makeSM(512);
    d.pipe = meshPipe({ tag: 'pcf', extra: d.smL, code: /* wgsl */`
@group(2) @binding(0) var sm: texture_depth_2d;
@group(2) @binding(1) var smpC: sampler_comparison;
fn shadowF(wpos: vec3f, m: i32, px: vec2f) -> f32 {
  if (m == 0) { return 1.0; }
  let lp = F.lightVP[0] * vec4f(wpos, 1.0); let p = lp.xyz / lp.w;
  let uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || p.z > 1.0) { return 1.0; }
  let z = p.z - F.p0.x; let res = F.p1.x; let tx = 1.0 / res;
  if (m == 1) { let ip = clamp(vec2i(uv * res), vec2i(0), vec2i(i32(res) - 1)); return select(0.0, 1.0, z <= textureLoad(sm, ip, 0)); }
  var s = 0.0;
  if (m == 2) {
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { s += textureSampleCompareLevel(sm, smpC, uv + vec2f(f32(x), f32(y)) * tx * F.p0.y * 0.7, z); } }
    return s / 9.0;
  }
  let a = hash12(px) * 2.0 * PI; let rot = mat2x2f(cos(a), sin(a), -sin(a), cos(a));
  for (var i = 0; i < 16; i++) { s += textureSampleCompareLevel(sm, smpC, uv + rot * poisson(i) * tx * F.p0.y, z); }
  return s / 16.0;
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos);
  let m = sideMode(in.pos.x); let nl = max(dot(N, L), 0.0);
  let sh = shadowF(in.wpos, m, in.pos.xy);
  let spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0) * 0.3;
  let c = in.col.rgb * (skyAmb(N) * 0.2 + nl * sh * vec3f(1.0, 0.95, 0.85) * 1.0) + spec * sh;
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    d.obj(ME.ground(40), { color: [0.5, 0.5, 0.48], shadow: false });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; d.obj(ME.cyl(), { pos: [Math.cos(a) * 4, 1.5, Math.sin(a) * 4], scale: [0.5, 3, 0.5], color: [0.75, 0.72, 0.66] }); }
    d.obj(ME.sphere(), { pos: [-1.2, 1, 0.4], color: [0.85, 0.35, 0.25] });
    d.obj(ME.torus(), { pos: [1.5, 1.4, -0.5], rot: [0.9, 0.4, 0.2], scale: 0.85, color: [0.3, 0.6, 0.85] });
    for (let i = 0; i < 9; i++) d.obj(ME.box(), { pos: [-2 + i * 0.5, 0.6, 2.4], scale: [0.08, 1.2, 0.08], color: [0.6, 0.6, 0.6] });
    d.obj(ME.box(), { pos: [0, 1.2, 2.4], scale: [4.4, 0.08, 0.08], color: [0.6, 0.6, 0.6] });
  },
  update(d, t) { orbitLight(d, t, 0.7, 0.2, 0.6); d.lightVP[0] = lightMatrix(d.light.dir, [0, 1, 0], 7.5); },
  resize: depthResize,
  render(d, enc, view) { renderShadow(enc, d, d.sm, 0); forwardPass(d, enc, view, d.pipe, [0.035, 0.035, 0.05, 1], d.smBG); },
});

// ---------------------------------------------------------------- 09
DEMOS.push({
  id: 'csm', cat: 'shadow', title: 'Cascaded Shadow Maps', tagline: '距離ごとにシャドウマップを分割する',
  covers: ['Cascaded Shadow Maps'],
  variants: ['単一シャドウマップ', 'CSM（4カスケード）'], def: [0, 1],
  controls: [{ label: '分割λ（線形↔対数）', key: 'p0.x', min: 0, max: 1, step: 0.01, value: 0.75 }],
  debug: ['通常', 'カスケードを色分け'],
  cam: { dist: 7, pitch: 0.18, target: [0, 1.5, 0], far: 160, fov: 50, minPitch: 0.02 }, spin: 0.05,
  desc: `<p>広い屋外を1枚のシャドウマップで覆うと、1テクセルが何十cmにもなって手前の影がぼやける。<b>CSM(Cascaded Shadow Maps)</b>は視錐台を奥行き方向に分け、近い区間ほど狭い範囲を同じ解像度で描くので、手前は細かく、奥は粗くなる。</p>
  <p>分割位置は、線形分割と対数分割をλで混ぜる「practical split scheme」が定番。ここでは各カスケードを外接球で固定し、テクセル単位でスナップしてカメラが動いたときのちらつきを抑えている。左右とも1024²で、使っているメモリはCSMのほうが4倍。</p>`,
  prompt: 'Use 4-cascade CSM: split the view frustum with the practical scheme (lerp of uniform and log splits, lambda≈0.75), fit each cascade to a bounding sphere, snap the light-space origin to texel size, and select the cascade by view-space depth.',
  goes: ['shadow-pcf', 'volumetric'],
  setup(d) {
    d.smL = BGL(['tda', 'sc']); d.sm = makeShadow(1024, 5); d.smBG = BG(d.smL, [d.sm.view, S.cmp]);
    d.pipe = meshPipe({ tag: 'csm', extra: d.smL, code: /* wgsl */`
@group(2) @binding(0) var sm: texture_depth_2d_array;
@group(2) @binding(1) var smpC: sampler_comparison;
fn pcf(layer: i32, wpos: vec3f) -> f32 {
  let lp = F.lightVP[layer] * vec4f(wpos, 1.0); let p = lp.xyz / lp.w; let uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return 1.0; }
  let tx = 1.0 / 1024.0; var s = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { s += textureSampleCompareLevel(sm, smpC, uv + vec2f(f32(x), f32(y)) * tx, layer, p.z - 0.0003); } }
  return s / 9.0;
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let m = sideMode(in.pos.x);
  let vz = -(F.view * vec4f(in.wpos, 1.0)).z;
  var layer = 4; var r = F.p1.y;
  if (m == 1) { layer = 3; if (vz < F.splits.x) { layer = 0; } else if (vz < F.splits.y) { layer = 1; } else if (vz < F.splits.z) { layer = 2; } r = F.p2[layer]; }
  let tw = 2.0 * r / 1024.0;
  var sh = 1.0;
  if (vz < F.splits.w) { sh = pcf(layer, in.wpos + N * tw * 1.5); }
  let nl = max(dot(N, L), 0.0);
  var alb = in.col.rgb;
  if (in.prm.z > 0.5) { let ch = (i32(floor(in.wpos.x * 0.5)) + i32(floor(in.wpos.z * 0.5))) & 1; alb = alb * select(0.88, 1.0, ch == 0); }
  if (F.dbg.x > 0.5 && vz < F.splits.w) {
    var tint = vec3f(1.0, 1.0, 0.4);
    if (layer == 0) { tint = vec3f(1.0, 0.4, 0.4); } else if (layer == 1) { tint = vec3f(0.45, 1.0, 0.45); } else if (layer == 2) { tint = vec3f(0.45, 0.6, 1.0); } else if (layer == 4) { tint = vec3f(1.0, 0.6, 1.0); }
    alb = alb * tint;
  }
  let c = alb * (skyAmb(N) * 0.18 + nl * sh * vec3f(1.0, 0.93, 0.82) * 1.3);
  let fg = 1.0 - exp(-length(F.camPos.xyz - in.wpos) * 0.012);
  return vec4f(toSRGB(aces(mix(c, vec3f(0.5, 0.56, 0.66), fg))), 1.0);
}` });
    d.obj(ME.ground(240), { color: [0.62, 0.6, 0.56], shadow: false, params: [0, 0, 1, 0] });
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
      if (x === 0 && z === 0) continue;
      const k = hash3(x, z, 3), p = [x * 9 + (k - 0.5) * 4, 0, z * 9 + (hash3(x, z, 5) - 0.5) * 4];
      if (k < 0.5) d.obj(ME.box(), { pos: [p[0], 2.5, p[2]], rot: [0, k * 3, 0], scale: [0.5, 5, 0.5], color: [0.75, 0.7, 0.62] });
      else d.obj(ME.sphere(), { pos: [p[0], 1.2, p[2]], scale: 1.2, color: [0.7, 0.72, 0.75] });
    }
    for (let i = 0; i < 14; i++) d.obj(ME.box(), { pos: [-3.25 + i * 0.5, 0.7, -1.5], scale: [0.07, 1.4, 0.07], color: [0.55, 0.5, 0.45] });
    d.obj(ME.box(), { pos: [0, 1.3, -1.5], scale: [7, 0.07, 0.07], color: [0.55, 0.5, 0.45] });
    d.obj(ME.torus(), { pos: [1.8, 1.0, 1.2], rot: [1.3, 0.3, 0], scale: 0.7, color: [0.8, 0.4, 0.3] });
  },
  update(d, t) { const a = t * 0.05 + 2.3; d.light.dir = V3.norm([Math.cos(a), 0.42, Math.sin(a)]); },
  preRender(d) {
    const n = d.cam.near, f = 90, lam = d.P[0], sp = [n];
    for (let i = 1; i <= 4; i++) { const cl = n * Math.pow(f / n, i / 4), cu = n + (f - n) * i / 4; sp.push(lam * cl + (1 - lam) * cu); }
    d.splits = [sp[1], sp[2], sp[3], sp[4]];
    const fwd = V3.norm(V3.sub(d.cam.target, d.camPos)), right = V3.norm(V3.cross(fwd, [0, 1, 0])), up = V3.cross(right, fwd);
    const th = Math.tan(d.cam.fov * Math.PI / 360), asp = d.w / d.h;
    const fit = (a, b) => {
      const cs = []; for (const z of [a, b]) { const c = V3.add(d.camPos, V3.mul(fwd, z)), hh = th * z, hw = hh * asp; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cs.push(V3.add(c, V3.add(V3.mul(right, sx * hw), V3.mul(up, sy * hh)))); }
      const c = V3.mul(cs.reduce((s, p) => V3.add(s, p), [0, 0, 0]), 1 / 8); let r = 0; for (const p of cs) r = Math.max(r, V3.len(V3.sub(p, c)));
      return { c, r: Math.ceil(r * 8) / 8 };
    };
    for (let i = 0; i < 4; i++) { const { c, r } = fit(sp[i], sp[i + 1]); d.lightVP[i] = lightMatrix(d.light.dir, c, r, 1024); d.P[8 + i] = r; }
    const s1 = fit(n, f); d.lightVP[4] = lightMatrix(d.light.dir, s1.c, s1.r, 1024); d.P[5] = s1.r;
  },
  resize: depthResize,
  render(d, enc, view) { for (let i = 0; i < 5; i++) renderShadow(enc, d, d.sm, i); forwardPass(d, enc, view, d.pipe, [0.62, 0.66, 0.73, 1], d.smBG); },
});

// ---------------------------------------------------------------- 10
DEMOS.push({
  id: 'ao', cat: 'shadow', title: 'SSAO / HBAO / GTAO', tagline: '深度バッファから「すき間の暗さ」を推定する',
  covers: ['SSAO', 'HBAO', 'GTAO'],
  variants: ['AOなし', 'SSAO', 'HBAO', 'GTAO'], def: [0, 3],
  controls: [
    { label: '半径', key: 'p0.x', min: 0.1, max: 2.5, step: 0.05, value: 1.3 },
    { label: '強さ（指数）', key: 'p0.y', min: 0.5, max: 4, step: 0.1, value: 2.2 },
  ],
  debug: ['通常', 'AOのみ'],
  cam: { dist: 8.5, pitch: 0.42, target: [0, 1, 0], sway: [0.55, 0.55, 0.25] },
  desc: `<p>環境光は本来、周りの物体に遮られて隅や接触部で暗くなる。スクリーンスペースAOは深度バッファだけを使ってこれを毎フレーム近似する。</p>
  <p><b>SSAO(Screen-Space Ambient Occlusion)</b>は法線側の半球にサンプル点を散らし、深度バッファより奥に埋まった割合を数える。<b>HBAO(Horizon-Based Ambient Occlusion)</b>は画面上の数方向へ進み、各方向の「地平線」の高さで遮蔽を測る。<b>GTAO(Ground Truth Ambient Occlusion)</b>はスライスごとに両側の地平線角を求め、コサイン重みの可視性を解析的に積分するので、レイトレースのAOに近い値になる。ノイズは4×4のパターンで散らし、深度を考慮したブラーで消している。</p>`,
  prompt: 'Compute GTAO from the depth buffer: per pixel take 4 slice directions, march both sides to find max horizon cosines with distance falloff, clamp horizons to the projected-normal hemisphere and integrate the cosine-weighted visibility analytically; follow with a 4x4 depth-aware blur.',
  goes: ['shadow-pcf', 'ssgi'],
  setup(d) {
    d.gPipe = meshPipe({ tag: 'aog', fs: 'fsG', targets: ['rgba16float', 'rgba8unorm'], code: /* wgsl */`
struct GOut { @location(0) n: vec4f, @location(1) a: vec4f };
@fragment fn fsG(in: VOut) -> GOut { var o: GOut; o.n = vec4f(normalize((F.view * vec4f(normalize(in.nrm), 0.0)).xyz), 1.0); o.a = vec4f(in.col.rgb, 1.0); return o; }` });
    d.aoL = BGL(['td', 't']); d.blurL = BGL(['t', 'td']); d.compL = BGL(['t', 't', 'td', 't']);
    d.aoPipe = fsPipe({ tag: 'ao', extra: d.aoL, targets: ['rgba8unorm'], code: /* wgsl */`
@group(1) @binding(0) var dT: texture_depth_2d;
@group(1) @binding(1) var nT: texture_2d<f32>;
fn vpAt(uv: vec2f) -> vec3f { let ip = clamp(vec2i(uv * F.res.xy), vec2i(0), vec2i(F.res.xy) - 1); return viewPosFromDepth((vec2f(ip) + 0.5) * F.res.zw, textureLoad(dT, ip, 0)); }
fn ssao(P: vec3f, N: vec3f, nz: f32) -> f32 {
  let R = F.p0.x; let tb = basis(N); var occ = 0.0;
  for (var i = 0; i < 16; i++) {
    let fi = f32(i); let r1 = fract(hash12(vec2f(fi, 1.7)) + nz); let r2 = hash12(vec2f(fi, 9.1));
    let phi = 2.0 * PI * r1; let st = sqrt(r2); let ct = sqrt(1.0 - r2);
    var sc = (fi + 1.0) / 16.0; sc = mix(0.1, 1.0, sc * sc);
    let Sp = P + tb * vec3f(cos(phi) * st, sin(phi) * st, ct) * R * sc;
    let sz = vpAt(projUV(F.proj * vec4f(Sp, 1.0))).z;
    let range = smoothstep(0.0, 1.0, R / max(abs(P.z - sz), 1e-4));
    occ += select(0.0, 1.0, sz >= Sp.z + 0.025) * range;
  }
  return 1.0 - occ / 16.0;
}
fn hbao(P: vec3f, N: vec3f, nz: f32, uv: vec2f) -> f32 {
  let R = F.p0.x; let rpx = R * F.proj[1][1] * 0.5 * F.res.y / -P.z; var occ = 0.0;
  for (var i = 0; i < 8; i++) {
    let a = (f32(i) + nz) * 2.0 * PI / 8.0; let dir = vec2f(cos(a), sin(a)); var best = 0.0;
    for (var s = 1; s <= 6; s++) {
      let Sp = vpAt(uv + dir * rpx * (f32(s) - 0.5 + nz * 0.5) / 6.0 * F.res.zw); let v = Sp - P; let l2 = dot(v, v); let l = sqrt(l2);
      best = max(best, clamp(dot(N, v / l) - 0.05, 0.0, 1.0) * clamp(1.0 - l2 / (R * R), 0.0, 1.0));
    }
    occ += best;
  }
  return clamp(1.0 - occ / 8.0 * 1.4, 0.0, 1.0);
}
fn gtao(P: vec3f, N: vec3f, nz: f32, uv: vec2f) -> f32 {
  let R = F.p0.x; let rpx = R * F.proj[1][1] * 0.5 * F.res.y / -P.z; let Vv = normalize(-P); var vis = 0.0;
  for (var i = 0; i < 4; i++) {
    let phi = (f32(i) + nz) * PI / 4.0; let dir = vec2f(cos(phi), sin(phi)); let dir3 = vec3f(dir.x, -dir.y, 0.0);
    let ortho = dir3 - dot(dir3, Vv) * Vv; let axis = normalize(cross(dir3, Vv));
    let pn = N - axis * dot(N, axis); let pnl = max(length(pn), 1e-4);
    let cosN = clamp(dot(pn / pnl, Vv), -1.0, 1.0); let n = sign(dot(ortho, pn)) * acos(cosN);
    var hc0 = -1.0; var hc1 = -1.0;
    for (var s = 1; s <= 6; s++) {
      let o = dir * rpx * ((f32(s) - 0.5 + nz * 0.5) / 6.0) * F.res.zw;
      let v0 = vpAt(uv - o) - P; let v1 = vpAt(uv + o) - P; let l0 = length(v0); let l1 = length(v1);
      let w0 = clamp((l0 - R * 0.6) / (R * 0.4), 0.0, 1.0); let w1 = clamp((l1 - R * 0.6) / (R * 0.4), 0.0, 1.0);
      hc0 = max(hc0, mix(dot(v0 / l0, Vv), -1.0, w0)); hc1 = max(hc1, mix(dot(v1 / l1, Vv), -1.0, w1));
    }
    let h0 = n + max(-acos(hc0) - n, -PI / 2.0); let h1 = n + min(acos(hc1) - n, PI / 2.0);
    vis += pnl * ((cosN + 2.0 * h0 * sin(n) - cos(2.0 * h0 - n)) + (cosN + 2.0 * h1 * sin(n) - cos(2.0 * h1 - n))) * 0.25;
  }
  return clamp(vis / 4.0, 0.0, 1.0);
}
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let d = textureLoad(dT, ip, 0);
  if (d >= 1.0) { return vec4f(1.0); }
  let P = viewPosFromDepth(in.uv, d); let N = normalize(textureLoad(nT, ip, 0).xyz);
  let m = sideMode(in.pos.x); let nz = hash12(vec2f(f32(ip.x & 3), f32(ip.y & 3)) + 0.37);
  var ao = 1.0;
  if (m == 1) { ao = ssao(P, N, nz); } else if (m == 2) { ao = hbao(P, N, nz, in.uv); } else if (m == 3) { ao = gtao(P, N, nz, in.uv); }
  return vec4f(vec3f(pow(ao, F.p0.y)), 1.0);
}` });
    d.blurPipe = fsPipe({ tag: 'aoblur', extra: d.blurL, targets: ['rgba8unorm'], code: /* wgsl */`
@group(1) @binding(0) var aoT: texture_2d<f32>;
@group(1) @binding(1) var dT: texture_depth_2d;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let z0 = viewPosFromDepth(in.uv, textureLoad(dT, ip, 0)).z; let mx = vec2i(F.res.xy) - 1;
  var s = 0.0; var w = 0.0;
  for (var y = -2; y < 2; y++) { for (var x = -2; x < 2; x++) {
    let q = clamp(ip + vec2i(x, y), vec2i(0), mx);
    let z = viewPosFromDepth((vec2f(q) + 0.5) * F.res.zw, textureLoad(dT, q, 0)).z;
    let wt = exp(-abs(z - z0) * 6.0); s += textureLoad(aoT, q, 0).r * wt; w += wt; } }
  return vec4f(vec3f(s / w), 1.0);
}` });
    d.compPipe = fsPipe({ tag: 'aocomp', extra: d.compL, code: /* wgsl */`
@group(1) @binding(0) var aoT: texture_2d<f32>;
@group(1) @binding(1) var aT: texture_2d<f32>;
@group(1) @binding(2) var dT: texture_depth_2d;
@group(1) @binding(3) var nT: texture_2d<f32>;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let d = textureLoad(dT, ip, 0);
  if (d >= 1.0) { return vec4f(toSRGB(vec3f(0.035, 0.037, 0.05)), 1.0); }
  let ao = textureLoad(aoT, ip, 0).r; let alb = textureLoad(aT, ip, 0).rgb;
  let Nw = viewToWorldDir(textureLoad(nT, ip, 0).xyz); let nl = max(dot(Nw, F.lightDir.xyz), 0.0);
  var c = alb * (mix(vec3f(0.3, 0.29, 0.28), vec3f(0.85, 0.88, 0.92), Nw.y * 0.5 + 0.5) * ao + nl * 0.25 * vec3f(1.0, 0.95, 0.85));
  if (F.dbg.x > 0.5) { c = vec3f(ao) * 0.75; }
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    const W = [0.78, 0.76, 0.72];
    d.obj(ME.ground(30), { color: W });
    d.obj(ME.box(), { pos: [0, 2, -3.1], scale: [8, 4, 0.2], color: W });
    d.obj(ME.box(), { pos: [-4.1, 2, 0], scale: [0.2, 4, 6.4], color: W });
    for (let i = 0; i < 4; i++) d.obj(ME.box(), { pos: [2.2, 0.2 + i * 0.4, -2.5 + i * 0.5], scale: [1.6, 0.4 + i * 0.8, 0.5], color: [0.7, 0.66, 0.6] });
    d.obj(ME.box(), { pos: [2.2, 1.6, -2.45], scale: [1.6, 3.2, 1.1], color: [0.7, 0.66, 0.6] });
    d.obj(ME.sphere(), { pos: [-0.6, 0.9, 0.2], scale: 0.9, color: [0.85, 0.5, 0.4] });
    d.obj(ME.torus(), { pos: [1.4, 0.36, 1.4], scale: 0.85, color: [0.45, 0.6, 0.8] });
    d.obj(ME.box(), { pos: [-3.0, 0.5, -2.0], rot: [0, 0.4, 0], scale: 1.0, color: [0.8, 0.75, 0.55] });
    d.obj(ME.box(), { pos: [-2.6, 1.3, -2.2], rot: [0, 0.9, 0], scale: 0.6, color: [0.8, 0.75, 0.55] });
    d.obj(ME.cyl(), { pos: [-3.3, 1.5, 1.6], scale: [0.6, 3, 0.6], color: W });
    d.obj(ME.rock(5), { pos: [0.6, 0.35, -1.8], scale: 0.6, color: [0.6, 0.62, 0.6] });
  },
  update(d) { d.light.dir = V3.norm([0.5, 0.8, 0.45]); },
  resize(d, w, h) {
    for (const k of ['depth', 'nrm', 'alb', 'ao', 'ao2']) d[k] && d[k].destroy();
    d.depth = makeTex(w, h, 'depth32float'); d.nrm = makeTex(w, h, 'rgba16float'); d.alb = makeTex(w, h, 'rgba8unorm'); d.ao = makeTex(w, h, 'rgba8unorm'); d.ao2 = makeTex(w, h, 'rgba8unorm');
    d.aoBG = BG(d.aoL, [d.depth, d.nrm]); d.blurBG = BG(d.blurL, [d.ao, d.depth]); d.compBG = BG(d.compL, [d.ao2, d.alb, d.depth, d.nrm]);
  },
  render(d, enc, view) {
    const p = enc.beginRenderPass({ colorAttachments: [colorAtt(d.nrm.createView(), [0, 0, 0, 0]), colorAtt(d.alb.createView())], depthStencilAttachment: depthAtt(d.depth.createView()) });
    p.setPipeline(d.gPipe); p.setBindGroup(0, d.frameBG); d.draw(p); p.end();
    fsPass(enc, d.aoPipe, d.ao.createView(), d.frameBG, d.aoBG);
    fsPass(enc, d.blurPipe, d.ao2.createView(), d.frameBG, d.blurBG);
    fsPass(enc, d.compPipe, view, d.frameBG, d.compBG);
  },
});

// ---------------------------------------------------------------- 11
DEMOS.push({
  id: 'tonemap-bloom', cat: 'post', title: 'HDR / Tone Mapping / Bloom', tagline: '1.0を超える明るさを、画面に収めてにじませる',
  covers: ['HDR', 'Tone Mapping', 'Bloom', 'Gamma Correction'],
  variants: ['LDR（クランプ）', 'Reinhard', 'ACES', 'ACES + Bloom'], def: [0, 3],
  controls: [
    { label: '露出(EV)', key: 'p0.x', min: -3, max: 3, step: 0.1, value: 0 },
    { label: '発光強度', key: 'p0.y', min: 1, max: 40, step: 0.5, value: 12 },
    { label: 'Bloom強度', key: 'p0.z', min: 0, max: 1.5, step: 0.02, value: 0.5 },
    { label: 'しきい値', key: 'p0.w', min: 0, max: 4, step: 0.05, value: 1 },
  ],
  debug: ['通常', 'Bloomバッファのみ'],
  cam: { dist: 8, pitch: 0.28, target: [0, 1, 0] }, spin: 0.08,
  desc: `<p>ライティングは <b>HDR(High Dynamic Range)</b>のrgba16floatに計算し、ネオンやハイライトは10や40といった値を持たせる。そのままクランプすると色相が飛んで白い板になるので、<b>Tone Mapping</b>で0〜1に圧縮する。Reinhard x/(1+x) は単純だが全体が眠くなりやすく、ACES(Academy Color Encoding System)近似はコントラストを保ったまま、明部を自然に白へ寄せる。</p>
  <p><b>Bloom</b>は、しきい値を超えた明部を縮小バッファの連鎖（1/2→1/64）でぼかして足し戻す処理。レンズや眼の中で光が散る現象の近似で、「明るさ」を画面で伝える一番強い手がかりになる。最後に<b>ガンマ補正</b>（sRGBエンコード）をかけてから出力する。</p>`,
  prompt: 'Render lighting into an rgba16float HDR target, apply exposure, extract highlights with a soft-knee threshold, build a 6-level downsample/upsample (dual-filter, tent upsample) bloom chain, add it back, then ACES-fit tonemap and encode to sRGB.',
  goes: ['pbr', 'antialiasing', 'volumetric'],
  setup(d) {
    d.scene = meshPipe({ tag: 'hdr', targets: ['rgba16float'], code: /* wgsl */`
fn ptLight(i: i32) -> vec3f { var P = array<vec3f, 3>(vec3f(-2.2, 0.9, 0.5), vec3f(0.2, 1.7, -1.2), vec3f(2.3, 0.6, 1.0)); return P[i]; }
fn ptColor(i: i32) -> vec3f { var C = array<vec3f, 3>(vec3f(1.0, 0.45, 0.1), vec3f(0.1, 0.6, 1.0), vec3f(1.0, 0.15, 0.6)); return C[i]; }
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let V = normalize(F.camPos.xyz - in.wpos);
  if (in.prm.x > 0.0) { return vec4f(in.col.rgb * in.prm.x * F.p0.y, 1.0); }
  var c = in.col.rgb * (skyAmb(N) * 0.03 + max(dot(N, F.lightDir.xyz), 0.0) * 0.18 * vec3f(0.6, 0.7, 1.0));
  for (var i = 0; i < 3; i++) {
    let Lv = ptLight(i) - in.wpos; let d2 = dot(Lv, Lv); let Ld = Lv * inverseSqrt(d2);
    let lc = ptColor(i) * F.p0.y * 0.35 / d2;
    c += lc * (in.col.rgb * max(dot(N, Ld), 0.0) + vec3f(pow(max(dot(N, normalize(Ld + V)), 0.0), 80.0) * 2.0 * in.prm.y));
  }
  return vec4f(c, 1.0);
}` });
    d.bL = BGL(['t', 's']); d.compL = BGL(['t', 't', 's']);
    const bloomCode = /* wgsl */`
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var smp: sampler;
fn downS(uv: vec2f) -> vec3f {
  let t = 1.0 / vec2f(textureDimensions(src));
  var s = textureSampleLevel(src, smp, uv, 0.0).rgb * 4.0;
  s += textureSampleLevel(src, smp, uv + vec2f(-t.x, -t.y), 0.0).rgb + textureSampleLevel(src, smp, uv + vec2f(t.x, -t.y), 0.0).rgb;
  s += textureSampleLevel(src, smp, uv + vec2f(-t.x, t.y), 0.0).rgb + textureSampleLevel(src, smp, uv + vec2f(t.x, t.y), 0.0).rgb;
  return s / 8.0;
}
@fragment fn fsDown0(in: FSO) -> @location(0) vec4f {
  let c = downS(in.uv) * exp2(F.p0.x); let br = max(c.r, max(c.g, c.b)); let th = F.p0.w; let knee = max(th * 0.5, 1e-3);
  var soft = clamp(br - th + knee, 0.0, 2.0 * knee); soft = soft * soft / (4.0 * knee);
  return vec4f(c * max(soft, br - th) / max(br, 1e-4), 1.0);
}
@fragment fn fsDown(in: FSO) -> @location(0) vec4f { return vec4f(downS(in.uv), 1.0); }
@fragment fn fsUp(in: FSO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var s = vec3f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let w = f32((2 - abs(x)) * (2 - abs(y))); s += textureSampleLevel(src, smp, in.uv + vec2f(f32(x), f32(y)) * t, 0.0).rgb * w; } }
  return vec4f(s / 16.0, 1.0);
}`;
    d.down0 = fsPipe({ tag: 'bloom', code: bloomCode, fs: 'fsDown0', extra: d.bL, targets: ['rgba16float'] });
    d.down = fsPipe({ tag: 'bloom', code: bloomCode, fs: 'fsDown', extra: d.bL, targets: ['rgba16float'] });
    d.up = fsPipe({ tag: 'bloom', code: bloomCode, fs: 'fsUp', extra: d.bL, targets: ['rgba16float'], blend: BLEND_ADD });
    d.comp = fsPipe({ tag: 'tmcomp', extra: d.compL, code: /* wgsl */`
@group(1) @binding(0) var hdrT: texture_2d<f32>;
@group(1) @binding(1) var bT: texture_2d<f32>;
@group(1) @binding(2) var smp: sampler;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let bl = textureSampleLevel(bT, smp, in.uv, 0.0).rgb;
  let hdr = textureLoad(hdrT, vec2i(in.pos.xy), 0).rgb * exp2(F.p0.x);
  let m = sideMode(in.pos.x); var c: vec3f;
  if (m == 0) { c = clamp(hdr, vec3f(0.0), vec3f(1.0)); }
  else if (m == 1) { c = hdr / (1.0 + hdr); }
  else if (m == 2) { c = aces(hdr); }
  else { c = aces(hdr + bl * F.p0.z); }
  if (F.dbg.x > 0.5) { c = aces(bl * F.p0.z * 2.0); }
  return vec4f(toSRGB(c), 1.0);
}` });
    d.obj(ME.ground(40), { color: [0.35, 0.35, 0.38], params: [0, 1, 0, 0] });
    const em = [[[-2.2, 0.9, 0.5], [1.0, 0.45, 0.1]], [[0.2, 1.7, -1.2], [0.1, 0.6, 1.0]], [[2.3, 0.6, 1.0], [1.0, 0.15, 0.6]]];
    for (const [p, c] of em) d.obj(ME.sphere(), { pos: p, scale: 0.28, color: c, params: [1, 0, 0, 0] });
    d.obj(ME.box(), { pos: [0, 3.0, -2.6], scale: [5, 0.1, 0.1], color: [1, 0.95, 0.9], params: [0.6, 0, 0, 0] });
    d.obj(ME.box(), { pos: [0, 1.5, -2.8], scale: [6, 3, 0.2], color: [0.4, 0.4, 0.42], params: [0, 0.3, 0, 0] });
    d.obj(ME.sphere(), { pos: [-0.9, 0.7, 1.4], scale: 0.7, color: [0.8, 0.8, 0.8], params: [0, 1, 0, 0] });
    d.obj(ME.torus(), { pos: [1.1, 0.45, -0.3], scale: 0.7, color: [0.75, 0.7, 0.6], params: [0, 1, 0, 0] });
    d.obj(ME.cyl(), { pos: [-2.8, 1.25, -1.4], scale: [0.5, 2.5, 0.5], color: [0.6, 0.6, 0.62], params: [0, 0.5, 0, 0] });
  },
  update(d) { d.light.dir = V3.norm([0.3, 0.8, 0.5]); },
  resize(d, w, h) {
    d.depth && d.depth.destroy(); d.hdr && d.hdr.destroy(); (d.bloom || []).forEach((t) => t.destroy());
    d.depth = makeTex(w, h, 'depth32float'); d.hdr = makeTex(w, h, 'rgba16float'); d.bloom = [];
    for (let i = 0; i < 6; i++) d.bloom.push(makeTex(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), 'rgba16float'));
    d.downBG = d.bloom.map((_, i) => BG(d.bL, [i === 0 ? d.hdr : d.bloom[i - 1], S.lin]));
    d.upBG = d.bloom.map((t) => BG(d.bL, [t, S.lin]));
    d.compBG = BG(d.compL, [d.hdr, d.bloom[0], S.lin]);
  },
  render(d, enc, view) {
    const p = enc.beginRenderPass({ colorAttachments: [colorAtt(d.hdr.createView(), [0.004, 0.004, 0.008, 1])], depthStencilAttachment: depthAtt(d.depth.createView()) });
    p.setPipeline(d.scene); p.setBindGroup(0, d.frameBG); d.draw(p); p.end();
    for (let i = 0; i < 6; i++) fsPass(enc, i === 0 ? d.down0 : d.down, d.bloom[i].createView(), d.frameBG, d.downBG[i]);
    for (let i = 5; i >= 1; i--) fsPass(enc, d.up, d.bloom[i - 1].createView(), d.frameBG, d.upBG[i], 'load');
    fsPass(enc, d.comp, view, d.frameBG, d.compBG);
  },
});

// ---------------------------------------------------------------- 12
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
DEMOS.push({
  id: 'antialiasing', cat: 'post', title: 'FXAA / MSAA / TAA', tagline: 'ジャギーを消す3つの方法',
  covers: ['FXAA', 'MSAA', 'TAA'],
  variants: ['AAなし', 'FXAA', 'MSAA 4x', 'TAA'], def: [0, 3],
  controls: [
    { label: 'TAA 現フレーム比率', key: 'p0.x', min: 0.03, max: 0.5, step: 0.01, value: 0.1 },
    { type: 'check', label: 'TAA 近傍クランプ', key: 'p0.y', value: 1 },
  ],
  debug: ['通常', '中央を4倍に拡大'],
  cam: { dist: 7.5, pitch: 0.3, target: [0, 0.8, 0] }, spin: 0.15,
  desc: `<p><b>MSAA(Multisample Anti-Aliasing)</b>はポリゴンの縁だけを1ピクセル4サンプルで判定する。ジオメトリの縁はきれいになるが、床の細いグリッド線のような<b>シェーディング内部のエイリアシングは消えない</b>。<b>FXAA(Fast Approximate Anti-Aliasing)</b>は完成画像の輝度エッジを探してぼかす後処理で、非常に安いが、細い線は途切れたままになり、全体も少し眠くなる。</p>
  <p><b>TAA(Temporal Anti-Aliasing)</b>は毎フレーム投影をサブピクセルずらし（Halton列）、前フレームの結果を再投影して混ぜることで、時間方向にスーパーサンプリングする。近傍クランプを切ると、動く球の後ろにゴースト（残像）が出る。「中央を4倍に拡大」で比べるとわかりやすい。</p>`,
  prompt: 'Implement TAA: jitter the projection with an 8-sample Halton(2,3) sequence, reproject history via depth + previous view-projection, clamp history to the current 3x3 neighborhood min/max, blend with alpha≈0.1, and reset on disocclusion/offscreen.',
  goes: ['tonemap-bloom', 'ssgi'],
  setup(d) {
    const code = /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos);
  var alb = in.col.rgb;
  if (in.prm.z > 0.5) { let g = abs(fract(in.wpos.xz * 1.5) - 0.5); alb = mix(alb, vec3f(0.95), step(0.475, max(g.x, g.y))); }
  let c = alb * (0.15 + max(dot(N, L), 0.0) * 0.9) + vec3f(pow(max(dot(N, normalize(L + V)), 0.0), 60.0) * 0.6);
  return vec4f(toSRGB(c), 1.0);
}`;
    d.scene = meshPipe({ tag: 'aa', code, targets: ['rgba8unorm'] });
    d.sceneMS = meshPipe({ tag: 'aa', code, targets: ['rgba8unorm'], samples: 4 });
    d.taaL = BGL(['t', 'td', 't', 's']); d.compL = BGL(['t', 't', 't', 's']);
    d.taa = fsPipe({ tag: 'taa', extra: d.taaL, targets: ['rgba16float'], code: /* wgsl */`
@group(1) @binding(0) var curT: texture_2d<f32>;
@group(1) @binding(1) var dT: texture_depth_2d;
@group(1) @binding(2) var hT: texture_2d<f32>;
@group(1) @binding(3) var smp: sampler;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let mx0 = vec2i(F.res.xy) - 1;
  let cur = textureLoad(curT, ip, 0).rgb; var mn = cur; var mx = cur;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = textureLoad(curT, clamp(ip + vec2i(x, y), vec2i(0), mx0), 0).rgb; mn = min(mn, c); mx = max(mx, c); } }
  let wp = worldPosFromDepth(in.uv, textureLoad(dT, ip, 0));
  let puv = projUV(F.prevViewProj * vec4f(wp, 1.0));
  var hist = textureSampleLevel(hT, smp, puv, 0.0).rgb;
  if (F.p0.y > 0.5) { hist = clamp(hist, mn, mx); }
  let ok = F.p0.w > 0.5 && all(puv >= vec2f(0.0)) && all(puv <= vec2f(1.0));
  return vec4f(mix(hist, cur, select(1.0, F.p0.x, ok)), 1.0);
}` });
    d.comp = fsPipe({ tag: 'aacomp', extra: d.compL, code: /* wgsl */`
@group(1) @binding(0) var aT: texture_2d<f32>;
@group(1) @binding(1) var mT: texture_2d<f32>;
@group(1) @binding(2) var tT: texture_2d<f32>;
@group(1) @binding(3) var smp: sampler;
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
fn sA(uv: vec2f) -> vec3f { return textureSampleLevel(aT, smp, uv, 0.0).rgb; }
fn fxaa(uv: vec2f) -> vec3f {
  let px = F.res.zw;
  let nw = sA(uv + vec2f(-1.0, -1.0) * px); let ne = sA(uv + vec2f(1.0, -1.0) * px); let sw = sA(uv + vec2f(-1.0, 1.0) * px); let se = sA(uv + vec2f(1.0, 1.0) * px); let mC = sA(uv);
  let lNW = lum(nw); let lNE = lum(ne); let lSW = lum(sw); let lSE = lum(se); let lM = lum(mC);
  let lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))); let lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  var dir = vec2f(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  let red = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  let rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2f(-8.0), vec2f(8.0)) * px;
  let a = 0.5 * (sA(uv + dir * (1.0 / 3.0 - 0.5)) + sA(uv + dir * (2.0 / 3.0 - 0.5)));
  let b = a * 0.5 + 0.25 * (sA(uv - dir * 0.5) + sA(uv + dir * 0.5));
  let lb = lum(b); if (lb < lMin || lb > lMax) { return a; } return b;
}
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  var uv = in.uv; if (F.dbg.x > 0.5) { uv = 0.5 + (uv - 0.5) * 0.25; }
  let ip = clamp(vec2i(uv * F.res.xy), vec2i(0), vec2i(F.res.xy) - 1); let suv = (vec2f(ip) + 0.5) * F.res.zw;
  let m = sideMode(in.pos.x);
  let fx = fxaa(suv);
  var c = textureLoad(aT, ip, 0).rgb;
  if (m == 1) { c = fx; } else if (m == 2) { c = textureLoad(mT, ip, 0).rgb; } else if (m == 3) { c = textureLoad(tT, ip, 0).rgb; }
  return vec4f(c, 1.0);
}` });
    d.frameJBuf = D.createBuffer({ size: 1024, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); d.frameJBG = BG(L.frame, [d.frameJBuf]);
    d.obj(ME.ground(40), { color: [0.18, 0.19, 0.22], params: [0, 0, 1, 0] });
    for (let i = 0; i < 22; i++) d.obj(ME.box(), { pos: [-3.15 + i * 0.3, 0.75, -0.6], scale: [0.03, 1.5, 0.03], color: [0.9, 0.88, 0.8] });
    for (const y of [0.35, 0.9, 1.4]) d.obj(ME.box(), { pos: [0, y, -0.55], scale: [6.6, 0.02, 0.02], color: [0.95, 0.9, 0.7] });
    d.obj(ME.box(), { pos: [-1.6, 0.8, 1.4], rot: [0.6, 0.7, 0.3], scale: 1.0, color: [0.9, 0.35, 0.25] });
    d.obj(ME.box(), { pos: [1.7, 0.6, -2.2], rot: [0, 0.78, 0], scale: [1.2, 1.2, 1.2], color: [0.85, 0.85, 0.85] });
    d.mover = d.obj(ME.sphere(), { pos: [0, 0.7, 1.6], scale: 0.55, color: [0.95, 0.95, 1.0] }); d.moverIdx = d.objs.length - 1;
    d.ri = 0;
  },
  update(d, t) { d.light.dir = V3.norm([0.4, 0.75, 0.55]); d.mover.pos = [Math.sin(t * 1.3) * 2.6, 0.7, 1.6]; if (d.objBuf) d.writeObj(d.moverIdx); },
  preRender(d) {
    d.P[3] = d.histValid ? 1 : 0;
    const k = (d.frameNo % 8) + 1, jx = halton(k, 2) - 0.5, jy = halton(k, 3) - 0.5;
    const pj = d.proj.slice(); pj[8] += jx * 2 / d.w; pj[9] += jy * 2 / d.h;
    D.queue.writeBuffer(d.frameJBuf, 0, d.frameArray({ viewProj: M4.mul(pj, d.view), proj: pj }));
  },
  resize(d, w, h) {
    for (const k of ['colA', 'depA', 'msC', 'msD', 'colM', 'colJ', 'depJ', 'h0', 'h1']) d[k] && d[k].destroy();
    d.colA = makeTex(w, h, 'rgba8unorm'); d.depA = makeTex(w, h, 'depth32float');
    d.msC = makeTex(w, h, 'rgba8unorm', { samples: 4, usage: GPUTextureUsage.RENDER_ATTACHMENT }); d.msD = makeTex(w, h, 'depth32float', { samples: 4, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    d.colM = makeTex(w, h, 'rgba8unorm'); d.colJ = makeTex(w, h, 'rgba8unorm'); d.depJ = makeTex(w, h, 'depth32float');
    d.h0 = makeTex(w, h, 'rgba16float'); d.h1 = makeTex(w, h, 'rgba16float'); d.hist = [d.h0, d.h1];
    d.taaBG = [BG(d.taaL, [d.colJ, d.depJ, d.h0, S.lin]), BG(d.taaL, [d.colJ, d.depJ, d.h1, S.lin])];
    d.compBG = [BG(d.compL, [d.colA, d.colM, d.h1, S.lin]), BG(d.compL, [d.colA, d.colM, d.h0, S.lin])];
  },
  render(d, enc, view) {
    const clear = [0.03, 0.03, 0.045, 1];
    const sp = (ca, da, fbg, pipe) => { const p = enc.beginRenderPass({ colorAttachments: [ca], depthStencilAttachment: depthAtt(da) }); p.setPipeline(pipe); p.setBindGroup(0, fbg); d.draw(p); p.end(); };
    sp(colorAtt(d.colA.createView(), clear), d.depA.createView(), d.frameBG, d.scene);
    sp(colorAtt(d.msC.createView(), clear, 'clear', d.colM.createView()), d.msD.createView(), d.frameBG, d.sceneMS);
    sp(colorAtt(d.colJ.createView(), clear), d.depJ.createView(), d.frameJBG, d.scene);
    const r = d.ri; // read hist[r], write hist[1-r]
    fsPass(enc, d.taa, d.hist[1 - r].createView(), d.frameJBG, d.taaBG[r]);
    fsPass(enc, d.comp, view, d.frameBG, d.compBG[r]);
    d.ri = 1 - r; d.histValid = true;
  },
});
