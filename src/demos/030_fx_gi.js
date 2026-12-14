// =====================================================================
//  Demos 13-15 : Effects / GI
// =====================================================================
const SHADOW_FN = (name = 'shadowPCF', res = 2048) => /* wgsl */`
@group(2) @binding(0) var sm: texture_depth_2d;
@group(2) @binding(1) var smpC: sampler_comparison;
fn ${name}(wpos: vec3f) -> f32 {
  let lp = F.lightVP[0] * vec4f(wpos, 1.0); let p = lp.xyz / lp.w; let uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || p.z > 1.0) { return 1.0; }
  let tx = 1.0 / ${res}.0; var s = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { s += textureSampleCompareLevel(sm, smpC, uv + vec2f(f32(x), f32(y)) * tx, p.z - 0.0006); } }
  return s / 9.0;
}`;

// ---------------------------------------------------------------- 13
DEMOS.push({
  id: 'dissolve', cat: 'fx', title: 'Dissolve', tagline: 'ノイズのしきい値で削り、境界を光らせる',
  covers: ['Dissolve'],
  variants: ['OFF', 'Dissolve'], def: [0, 1],
  controls: [
    { label: '進行度', key: 'p0.x', min: 0, max: 1, step: 0.005, value: 0.45 },
    { label: 'エッジ幅', key: 'p0.y', min: 0.005, max: 0.1, step: 0.005, value: 0.035 },
    { label: 'ノイズスケール', key: 'p0.z', min: 0.5, max: 6, step: 0.1, value: 2.2 },
    { type: 'check', label: '自動で進める', key: 'p0.w', value: 1 },
  ],
  cam: { dist: 7.5, pitch: 0.3, target: [0, 1, 0] },
  desc: `<p>ノイズ値がしきい値を下回るピクセルを<code>discard</code>で捨てるだけで、物体が燃え尽きたり転送されたりする表現になる。しきい値のすぐ上の帯だけをHDRの発光色にすると「焼ける縁」ができる。カリングを切ってあるので、穴から裏面が見える（暗くしている）。</p>
  <p>ノイズはワールド座標かオブジェクト座標から作ると、メッシュのUVの継ぎ目に影響されない。進行度はアニメーションカーブで動かすのが普通。discardはEarly-Zを無効にするので、使うのは演出中だけにするのが定石。</p>`,
  prompt: 'Dissolve shader: n = fbm(objectPos * scale); discard if n < threshold; add HDR emissive edge glow where n - threshold < edgeWidth (orange→yellow ramp); disable backface culling and darken back faces.',
  goes: ['fresnel-rim', 'tonemap-bloom'],
  setup(d) {
    d.pipe = meshPipe({ tag: 'dis', cull: 'none', code: /* wgsl */`
@fragment fn fs(in: VOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let m = sideMode(in.pos.x); var N = normalize(in.nrm); if (!ff) { N = -N; }
  let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos);
  var emis = vec3f(0.0);
  if (m == 1 && in.prm.w > 0.5) {
    let n = fbm(in.wpos * F.p0.z); let thr = mix(0.18, 0.8, F.p0.x);
    if (n < thr) { discard; }
    let e = 1.0 - smoothstep(0.0, F.p0.y, n - thr);
    emis = mix(vec3f(1.0, 0.3, 0.04), vec3f(1.0, 0.85, 0.45), e) * e * 4.0;
  }
  var lit = in.col.rgb * (skyAmb(N) * 0.2 + max(dot(N, L), 0.0) * 0.95) + vec3f(pow(max(dot(N, normalize(L + V)), 0.0), 48.0) * 0.4);
  if (!ff) { lit = lit * 0.3; }
  return vec4f(toSRGB(aces(lit + emis)), 1.0);
}` });
    d.obj(ME.ground(30), { color: [0.3, 0.3, 0.32] });
    d.obj(ME.sphere(), { pos: [-1.8, 1, 0.2], color: [0.75, 0.75, 0.8], params: [0, 0, 0, 1] });
    d.obj(ME.torus(), { pos: [1.6, 1.05, 0], rot: [1.1, 0.3, 0], scale: 0.95, color: [0.3, 0.5, 0.85], params: [0, 0, 0, 1] });
    d.obj(ME.box(), { pos: [0, 0.75, -2.2], rot: [0, 0.6, 0], scale: 1.5, color: [0.85, 0.7, 0.45], params: [0, 0, 0, 1] });
  },
  update(d, t) {
    orbitLight(d, t, 0.6, 0.2);
    if (d.P[3] > 0.5) { d.P[0] = 0.5 - 0.5 * Math.cos(t * 0.6); if (d.frameNo % 6 === 0) d.syncUI && d.syncUI(); }
  },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe); },
});

// ---------------------------------------------------------------- 14
DEMOS.push({
  id: 'volumetric', cat: 'fx', title: 'Volumetric Fog / God Rays', tagline: '霧の中をレイマーチして、光の筋を出す',
  covers: ['Volumetric Fog', 'God Rays'],
  variants: ['霧なし', '高さフォグ（解析解）', 'ボリューメトリック（レイマーチ）'], def: [1, 2],
  controls: [
    { label: '密度', key: 'p0.x', min: 0, max: 0.15, step: 0.002, value: 0.03 },
    { label: 'ステップ数', key: 'p0.y', min: 8, max: 96, step: 1, value: 40 },
    { label: '異方性 g', key: 'p0.z', min: 0, max: 0.9, step: 0.01, value: 0.6 },
  ],
  cam: { dist: 11, pitch: 0.12, target: [0, 2.2, -1], sway: [0, 0.45, 0.18], fov: 55, minPitch: 0 },
  desc: `<p><b>高さフォグ</b>は、密度が高さに対して指数的に減ると仮定し、視線上の積分を解析的に解く。安いが、光が遮られることは考慮できないので、窓から差す光の筋は出ない。</p>
  <p><b>Volumetric Fog</b>は視線をステップに区切って進み、各点でシャドウマップを引いて「そこに日が当たっているか」を調べる。散乱光を Henyey-Greenstein 位相関数 × 透過率で積算すると、遮蔽物の隙間に<b>God Rays（光芒）</b>が現れる。異方性gを上げると、光源方向を見たときだけ強く光る前方散乱になる。製品では、froxel（視錐台に沿ったボクセル）に計算して時間方向に再利用し、ここで見えるステップノイズを消している。</p>`,
  prompt: 'Raymarch volumetric fog per pixel from camera to scene depth: exponential height density, sample the sun shadow map at each step for visibility, Henyey-Greenstein phase (g≈0.6), integrate in-scattering with energy-conserving transmittance steps, and jitter the start offset per pixel.',
  goes: ['shadow-pcf', 'tonemap-bloom', 'ssgi'],
  setup(d) {
    d.smL = BGL(['td', 'sc']); d.sm = makeShadow(2048); d.smBG = BG(d.smL, [d.sm.view, S.cmp]);
    d.scene = meshPipe({ tag: 'volscene', extra: d.smL, targets: ['rgba16float'], code: SHADOW_FN() + /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let sh = shadowPCF(in.wpos + N * 0.03);
  return vec4f(in.col.rgb * (skyAmb(N) * 0.05 + max(dot(N, L), 0.0) * sh * F.lightColor.rgb * F.lightDir.w), 1.0);
}` });
    d.fogL = BGL(['t', 'td', 'td', 'sc']);
    d.fog = fsPipe({ tag: 'fog', extra: d.fogL, code: /* wgsl */`
@group(1) @binding(0) var hdrT: texture_2d<f32>;
@group(1) @binding(1) var dT: texture_depth_2d;
@group(1) @binding(2) var sm: texture_depth_2d;
@group(1) @binding(3) var smpC: sampler_comparison;
fn sunVis(p: vec3f) -> f32 {
  let lp = F.lightVP[0] * vec4f(p, 1.0); let q = lp.xyz / lp.w; let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || q.z > 1.0) { return 1.0; }
  return textureSampleCompareLevel(sm, smpC, uv, q.z - 0.001);
}
fn hg(c: f32, g: f32) -> f32 { let g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5)); }
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let col = textureLoad(hdrT, ip, 0).rgb; let d = textureLoad(dT, ip, 0);
  let wp = worldPosFromDepth(in.uv, min(d, 0.9999));
  let ro = F.camPos.xyz; var rd = wp - ro; var dist = length(rd); rd = rd / dist;
  if (d >= 1.0) { dist = 30.0; } dist = min(dist, 60.0);
  let m = sideMode(in.pos.x); let L = F.lightDir.xyz; let sun = F.lightColor.rgb * F.lightDir.w; let amb = vec3f(0.02, 0.03, 0.045);
  let ph = hg(dot(rd, L), F.p0.z); let k = 0.16; let d0 = F.p0.x;
  var c = col;
  if (m == 1) {
    var od = d0 * exp(-k * ro.y) * dist;
    if (abs(rd.y) > 1e-3) { od = d0 * exp(-k * ro.y) * (1.0 - exp(-k * rd.y * dist)) / (k * rd.y); }
    let T = exp(-od); c = col * T + (sun * ph + amb) * (1.0 - T);
  } else if (m == 2) {
    let steps = i32(F.p0.y); let dt = dist / f32(steps); let jit = hash12(in.pos.xy);
    var T = 1.0; var Li = vec3f(0.0);
    for (var i = 0; i < 128; i++) {
      if (i >= steps) { break; }
      let p = ro + rd * ((f32(i) + jit) * dt); let sg = d0 * exp(-k * max(p.y, 0.0));
      let Ts = exp(-sg * dt); Li += T * (sun * sunVis(p) * ph + amb) * (1.0 - Ts); T *= Ts;
    }
    c = col * T + Li;
  }
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    const W = [0.55, 0.52, 0.48];
    d.obj(ME.ground(60), { color: [0.4, 0.38, 0.35], shadow: false });
    d.obj(ME.box(), { pos: [0, 0.75, -3], scale: [14, 1.5, 0.4], color: W });
    d.obj(ME.box(), { pos: [0, 5, -3], scale: [14, 2, 0.4], color: W });
    for (const [a, b] of [[-7, -5.1], [-3.9, -2.1], [-0.9, 0.9], [2.1, 3.9], [5.1, 7]]) d.obj(ME.box(), { pos: [(a + b) / 2, 2.75, -3], scale: [b - a, 2.5, 0.4], color: W });
    for (const x of [-3, 3]) d.obj(ME.cyl(), { pos: [x, 2, 1.5], scale: [0.6, 4, 0.6], color: [0.6, 0.58, 0.55] });
    d.obj(ME.sphere(), { pos: [0.6, 0.8, 1.2], scale: 0.8, color: [0.7, 0.4, 0.3] });
  },
  update(d, t) { d.light.dir = V3.norm([0.35 * Math.sin(t * 0.2), 0.5, -1]); d.light.intensity = 4; d.light.color = [1, 0.9, 0.75]; d.lightVP[0] = lightMatrix(d.light.dir, [0, 2, -1], 11); },
  resize(d, w, h) {
    d.depth && d.depth.destroy(); d.hdr && d.hdr.destroy();
    d.depth = makeTex(w, h, 'depth32float'); d.hdr = makeTex(w, h, 'rgba16float');
    d.fogBG = BG(d.fogL, [d.hdr, d.depth, d.sm.view, S.cmp]);
  },
  render(d, enc, view) {
    renderShadow(enc, d, d.sm, 0);
    const p = enc.beginRenderPass({ colorAttachments: [colorAtt(d.hdr.createView(), [0.02, 0.025, 0.04, 1])], depthStencilAttachment: depthAtt(d.depth.createView()) });
    p.setPipeline(d.scene); p.setBindGroup(0, d.frameBG); p.setBindGroup(2, d.smBG); d.draw(p); p.end();
    fsPass(enc, d.fog, view, d.frameBG, d.fogBG);
  },
});

// ---------------------------------------------------------------- 15
DEMOS.push({
  id: 'ssgi', cat: 'gi', title: 'SSGI', tagline: '画面に映っている光を、もう一度跳ね返す',
  covers: ['SSGI'],
  variants: ['OFF（一定のアンビエント）', 'SSGI'], def: [0, 1],
  controls: [
    { label: 'レイ数/px', key: 'p0.x', min: 1, max: 8, step: 1, value: 4 },
    { label: 'GI強度', key: 'p0.y', min: 0, max: 3, step: 0.05, value: 1.6 },
    { label: '最大距離', key: 'p0.z', min: 0.5, max: 8, step: 0.1, value: 4 },
  ],
  debug: ['通常', '間接光のみ'],
  cam: { dist: 9.5, pitch: 0.3, target: [0, 1.6, 0], sway: [0, 0.45, 0.15], fov: 55 },
  desc: `<p>一定のアンビエントでは、赤い壁の隣でも床は灰色のまま。<b>SSGI(Screen-Space Global Illumination)</b>は各ピクセルからコサイン分布でレイを飛ばし、深度バッファ上をマーチする。当たった点の直接光（前段のバッファ）を拾うので、壁の赤や緑が床と箱に染み出す（color bleeding）。</p>
  <p>1ピクセルあたり数本のレイではノイズだらけなので、前フレームを再投影して累積し（temporal accumulation）、さらに深度と法線を見るバイラテラルブラーをかけて使う。画面外や手前の物体の裏にある光は拾えない（左右を見回すと、壁が画面から外れた瞬間に色が消える）。これがスクリーンスペース手法の宿命で、プローブやボクセルのGIと組み合わせて補うのが普通。</p>`,
  prompt: 'Add SSGI: per pixel trace N cosine-weighted rays in view space against the depth buffer (thickness test, hit normal must face the ray), fetch the hit pixel\'s direct lighting, accumulate temporally with reprojection (frame-count alpha), then apply a depth/normal-aware bilateral blur before multiplying by albedo.',
  goes: ['ao', 'volumetric', 'antialiasing'],
  setup(d) {
    d.smL = BGL(['td', 'sc']); d.sm = makeShadow(2048); d.smBG = BG(d.smL, [d.sm.view, S.cmp]);
    d.gPipe = meshPipe({ tag: 'ssgig', extra: d.smL, fs: 'fsG', targets: ['rgba16float', 'rgba16float', 'rgba8unorm'], code: SHADOW_FN() + /* wgsl */`
struct GOut { @location(0) direct: vec4f, @location(1) n: vec4f, @location(2) a: vec4f };
@fragment fn fsG(in: VOut) -> GOut {
  let N = normalize(in.nrm); let sh = shadowPCF(in.wpos + N * 0.03); var o: GOut;
  o.direct = vec4f(in.col.rgb * max(dot(N, F.lightDir.xyz), 0.0) * sh * F.lightColor.rgb * F.lightDir.w, 1.0);
  o.n = vec4f(N, 1.0); o.a = vec4f(in.col.rgb, 1.0); return o;
}` });
    d.giL = BGL(['td', 't', 't']); d.accL = BGL(['t', 'td', 't', 's']); d.blurL = BGL(['t', 'td', 't']); d.compL = BGL(['t', 't', 't', 'td', 't']);
    d.giPipe = fsPipe({ tag: 'ssgi', extra: d.giL, targets: ['rgba16float'], code: /* wgsl */`
@group(1) @binding(0) var dT: texture_depth_2d;
@group(1) @binding(1) var directT: texture_2d<f32>;
@group(1) @binding(2) var nT: texture_2d<f32>;
fn vz(ip: vec2i) -> f32 { return viewPosFromDepth((vec2f(ip) + 0.5) * F.res.zw, textureLoad(dT, ip, 0)).z; }
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let d = textureLoad(dT, ip, 0); if (d >= 1.0) { return vec4f(0.0); }
  let P = viewPosFromDepth(in.uv, d); let Nw = normalize(textureLoad(nT, ip, 0).xyz); let Nv = normalize((F.view * vec4f(Nw, 0.0)).xyz);
  let tb = basis(Nv); let rays = i32(F.p0.x); let fr = F.jitter.z; let mx = vec2i(F.res.xy) - 1;
  var sum = vec3f(0.0);
  for (var r = 0; r < 16; r++) {
    if (r >= rays) { break; }
    let u1 = hash12(in.pos.xy + vec2f(f32(r) * 17.3 + fr * 3.1, fr * 7.7)); let u2 = hash12(in.pos.xy * 1.37 + vec2f(fr * 5.3, f32(r) * 11.1 + 2.0));
    let phi = 2.0 * PI * u1; let st = sqrt(u2); let dirV = tb * vec3f(cos(phi) * st, sin(phi) * st, sqrt(1.0 - u2));
    var hit = false; var hc = vec3f(0.0); let jit = hash12(in.pos.yx + vec2f(f32(r) * 3.7, fr * 1.3));
    for (var s = 0; s < 20; s++) {
      let t = F.p0.z * pow((f32(s) + jit) / 20.0, 1.6) + 0.03;
      let Q = P + dirV * t; let clip = F.proj * vec4f(Q, 1.0); if (clip.w <= 0.0) { break; }
      let quv = projUV(clip); if (any(quv < vec2f(0.0)) || any(quv > vec2f(1.0))) { break; }
      let qip = clamp(vec2i(quv * F.res.xy), vec2i(0), mx); let diff = vz(qip) - Q.z;
      if (diff > 0.0 && diff < 0.3 + t * 0.15) {
        let hn = normalize((F.view * vec4f(textureLoad(nT, qip, 0).xyz, 0.0)).xyz);
        if (dot(hn, dirV) < 0.0) { hc = textureLoad(directT, qip, 0).rgb; }
        hit = true; break;
      }
    }
    if (!hit) { let dw = viewToWorldDir(dirV); hc = skyAmb(dw) * 0.25 * smoothstep(-0.1, 0.4, dw.y); }
    sum += hc;
  }
  return vec4f(sum / f32(rays), 1.0);
}` });
    d.accPipe = fsPipe({ tag: 'ssgiacc', extra: d.accL, targets: ['rgba16float'], code: /* wgsl */`
@group(1) @binding(0) var curT: texture_2d<f32>;
@group(1) @binding(1) var dT: texture_depth_2d;
@group(1) @binding(2) var hT: texture_2d<f32>;
@group(1) @binding(3) var smp: sampler;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let cur = textureLoad(curT, ip, 0).rgb; let d = textureLoad(dT, ip, 0);
  if (d >= 1.0) { return vec4f(0.0); }
  let puv = projUV(F.prevViewProj * vec4f(worldPosFromDepth(in.uv, d), 1.0));
  let hist = textureSampleLevel(hT, smp, puv, 0.0);
  let ok = F.p1.w > 0.5 && all(puv >= vec2f(0.0)) && all(puv <= vec2f(1.0));
  let n = select(1.0, min(hist.a + 1.0, 24.0), ok);
  return vec4f(mix(hist.rgb, cur, 1.0 / n), n);
}` });
    d.blurPipe = fsPipe({ tag: 'ssgiblur', extra: d.blurL, targets: ['rgba16float'], code: /* wgsl */`
@group(1) @binding(0) var giT: texture_2d<f32>;
@group(1) @binding(1) var dT: texture_depth_2d;
@group(1) @binding(2) var nT: texture_2d<f32>;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let d0 = textureLoad(dT, ip, 0); if (d0 >= 1.0) { return vec4f(0.0); }
  let z0 = viewPosFromDepth(in.uv, d0).z; let n0 = textureLoad(nT, ip, 0).xyz; let mx = vec2i(F.res.xy) - 1;
  var s = vec3f(0.0); var w = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let q = clamp(ip + vec2i(x, y) * 2, vec2i(0), mx); let dq = textureLoad(dT, q, 0);
    let z = viewPosFromDepth((vec2f(q) + 0.5) * F.res.zw, dq).z; let n = textureLoad(nT, q, 0).xyz;
    let wt = exp(-abs(z - z0) * 4.0) * pow(max(dot(n, n0), 0.0), 8.0) * select(1.0, 0.0, dq >= 1.0);
    s += textureLoad(giT, q, 0).rgb * wt; w += wt; } }
  return vec4f(s / max(w, 1e-4), 1.0);
}` });
    d.compPipe = fsPipe({ tag: 'ssgicomp', extra: d.compL, code: /* wgsl */`
@group(1) @binding(0) var directT: texture_2d<f32>;
@group(1) @binding(1) var giT: texture_2d<f32>;
@group(1) @binding(2) var aT: texture_2d<f32>;
@group(1) @binding(3) var dT: texture_depth_2d;
@group(1) @binding(4) var nT: texture_2d<f32>;
@fragment fn fs(in: FSO) -> @location(0) vec4f {
  let ip = vec2i(in.pos.xy); let d = textureLoad(dT, ip, 0);
  if (d >= 1.0) { let rd = normalize(worldPosFromDepth(in.uv, 1.0) - F.camPos.xyz); return vec4f(toSRGB(aces(sky(rd) * 0.8)), 1.0); }
  let alb = textureLoad(aT, ip, 0).rgb; let N = textureLoad(nT, ip, 0).xyz;
  var ind = vec3f(0.16, 0.165, 0.17);
  if (sideMode(in.pos.x) == 1) { ind = textureLoad(giT, ip, 0).rgb * F.p0.y; }
  var c = textureLoad(directT, ip, 0).rgb + alb * ind;
  if (F.dbg.x > 0.5) { c = alb * ind * 2.0; }
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    const Wc = [0.78, 0.78, 0.76];
    d.obj(ME.box(), { pos: [0, -0.1, 0], scale: [8.4, 0.2, 8.4], color: Wc });
    d.obj(ME.box(), { pos: [0, 2.5, -4.1], scale: [8.4, 5, 0.2], color: Wc });
    d.obj(ME.box(), { pos: [-4.1, 2.5, 0], scale: [0.2, 5, 8.4], color: [0.8, 0.07, 0.05] });
    d.obj(ME.box(), { pos: [4.1, 2.5, 0], scale: [0.2, 5, 8.4], color: [0.07, 0.6, 0.1] });
    d.obj(ME.box(), { pos: [1.3, 1.5, -1.3], rot: [0, 0.4, 0], scale: [1.3, 3, 1.3], color: Wc });
    d.obj(ME.sphere(), { pos: [-1.5, 0.9, 0.7], scale: 0.9, color: Wc });
  },
  update(d, t) { d.light.dir = V3.norm([Math.sin(t * 0.22 + 0.9) * 0.8, 0.8, 0.3]); d.light.intensity = 3.2; d.light.color = [1, 0.95, 0.85]; d.lightVP[0] = lightMatrix(d.light.dir, [0, 2, 0], 7.5); },
  preRender(d) { d.P[7] = d.histValid ? 1 : 0; d.jitter = [0, 0, d.frameNo % 1024, 0]; },
  resize(d, w, h) {
    for (const k of ['depth', 'direct', 'nrm', 'alb', 'gi', 'h0', 'h1', 'blur']) d[k] && d[k].destroy();
    d.depth = makeTex(w, h, 'depth32float'); d.direct = makeTex(w, h, 'rgba16float'); d.nrm = makeTex(w, h, 'rgba16float'); d.alb = makeTex(w, h, 'rgba8unorm');
    d.gi = makeTex(w, h, 'rgba16float'); d.h0 = makeTex(w, h, 'rgba16float'); d.h1 = makeTex(w, h, 'rgba16float'); d.blur = makeTex(w, h, 'rgba16float'); d.hist = [d.h0, d.h1]; d.ri = 0;
    d.giBG = BG(d.giL, [d.depth, d.direct, d.nrm]);
    d.accBG = [BG(d.accL, [d.gi, d.depth, d.h0, S.lin]), BG(d.accL, [d.gi, d.depth, d.h1, S.lin])];
    d.blurBG = [BG(d.blurL, [d.h1, d.depth, d.nrm]), BG(d.blurL, [d.h0, d.depth, d.nrm])];
    d.compBG = BG(d.compL, [d.direct, d.blur, d.alb, d.depth, d.nrm]);
  },
  render(d, enc, view) {
    renderShadow(enc, d, d.sm, 0);
    const p = enc.beginRenderPass({ colorAttachments: [colorAtt(d.direct.createView()), colorAtt(d.nrm.createView()), colorAtt(d.alb.createView())], depthStencilAttachment: depthAtt(d.depth.createView()) });
    p.setPipeline(d.gPipe); p.setBindGroup(0, d.frameBG); p.setBindGroup(2, d.smBG); d.draw(p); p.end();
    fsPass(enc, d.giPipe, d.gi.createView(), d.frameBG, d.giBG);
    const r = d.ri;
    fsPass(enc, d.accPipe, d.hist[1 - r].createView(), d.frameBG, d.accBG[r]);
    fsPass(enc, d.blurPipe, d.blur.createView(), d.frameBG, d.blurBG[r]);
    fsPass(enc, d.compPipe, view, d.frameBG, d.compBG);
    d.ri = 1 - r; d.histValid = true;
  },
});
