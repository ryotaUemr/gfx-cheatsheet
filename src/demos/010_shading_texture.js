// =====================================================================
//  Demos 01-07 : Shading / Texture
// =====================================================================
function depthResize(d, w, h) { d.depth && d.depth.destroy(); d.depth = makeTex(w, h, 'depth32float'); }
function forwardPass(d, enc, view, pipes, clear = [0.035, 0.035, 0.05, 1], extraBG) {
  const p = enc.beginRenderPass({ colorAttachments: [colorAtt(view, clear)], depthStencilAttachment: depthAtt(d.depth.createView()) });
  p.setBindGroup(0, d.frameBG); if (extraBG) p.setBindGroup(2, extraBG);
  for (const pp of [].concat(pipes)) { p.setPipeline(pp.pipe || pp); d.draw(p, pp.filter); }
  p.end();
}
const orbitLight = (d, t, elev = 0.45, speed = 0.35, off = 0) => { const a = t * speed + off; d.light.dir = V3.norm([Math.cos(a), elev, Math.sin(a)]); };

// ---------------------------------------------------------------- 01
DEMOS.push({
  id: 'lighting-models', cat: 'shading', title: 'Lambert / Phong / Blinn-Phong', tagline: '拡散と鏡面のいちばん基本の式',
  covers: ['Lambert', 'Phong', 'Blinn-Phong'],
  variants: ['Lambert（拡散のみ）', 'Phong', 'Blinn-Phong'], def: [1, 2],
  controls: [
    { label: 'shininess', key: 'p0.x', min: 2, max: 128, step: 1, value: 20 },
    { label: '鏡面強度', key: 'p0.y', min: 0, max: 1.5, step: 0.05, value: 0.8 },
  ],
  cam: { dist: 7.5, pitch: 0.3, target: [0, 0.8, 0] },
  desc: `<p><b>Lambert</b>は N·L だけで決まる拡散反射。そこにハイライトを足すのが<b>Phong</b>（反射ベクトル R·V）と<b>Blinn-Phong</b>（ハーフベクトル N·H）。</p>
  <p>違いが出るのは視線と光が浅い角度のとき。床を見ると、Phongのハイライトは丸く切れ、Blinn-Phongは縦に伸びて実物に近い。同じ見た目にするには、Blinn側の指数を約4倍にする（このデモでも4倍にしている）。</p>`,
  prompt: 'Use Blinn-Phong specular (pow(dot(N, normalize(L+V)), shininess*4)) on top of Lambert diffuse; avoid classic Phong reflect() highlights.',
  goes: ['pbr', 'toon-cel'],
  setup(d) {
    d.pipe = meshPipe({ tag: 'lm', code: /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos);
  let m = sideMode(in.pos.x); let nl = max(dot(N, L), 0.0);
  var spec = 0.0;
  if (m == 1) { spec = pow(max(dot(reflect(-L, N), V), 0.0), F.p0.x); }
  else if (m == 2) { spec = pow(max(dot(N, normalize(L + V)), 0.0), F.p0.x * 4.0); }
  spec = spec * F.p0.y * select(0.0, 1.0, dot(N, L) > 0.0);
  let c = in.col.rgb * (0.05 + nl * 0.95) + vec3f(spec);
  return vec4f(toSRGB(c), 1.0);
}` });
    d.obj(ME.ground(30), { color: [0.28, 0.28, 0.3] });
    d.obj(ME.sphere(), { pos: [-1.7, 1, 0], color: [0.85, 0.3, 0.2] });
    d.obj(ME.torus(), { pos: [1.6, 1, 0], rot: [1.1, 0.3, 0], scale: 0.9, color: [0.25, 0.55, 0.85] });
    d.obj(ME.box(), { pos: [0, 0.6, -2.2], rot: [0, 0.6, 0], scale: 1.2, color: [0.8, 0.75, 0.6] });
  },
  update(d, t) { orbitLight(d, t, 0.32); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe); },
});

// ---------------------------------------------------------------- 02
DEMOS.push({
  id: 'pbr', cat: 'shading', title: 'PBR / Cook-Torrance', tagline: '物理ベースのマイクロファセット反射',
  covers: ['PBR', 'Cook-Torrance'],
  variants: ['Blinn-Phong（非PBR）', 'Cook-Torrance（GGX）'], def: [0, 1],
  controls: [
    { label: 'ライト強度', key: 'p0.x', min: 0.5, max: 8, step: 0.1, value: 3.2 },
    { label: '環境光', key: 'p0.y', min: 0, max: 1.5, step: 0.05, value: 0.6 },
  ],
  cam: { dist: 11.5, pitch: 0.12, target: [0, 2.1, 0], fov: 45 }, spin: 0.06,
  desc: `<p><b>PBR(Physically Based Rendering)</b>は、表面を微小な鏡（マイクロファセット）の集まりとして扱う。<b>Cook-Torrance</b>はその鏡面項で、D（法線分布、GGX）× G（自己遮蔽、Smith）× F（Fresnel、Schlick）/ (4·N·V·N·L) で表す。</p>
  <p>上段は金属、下段は非金属。左から右へroughnessが上がる。非PBR側は、粗くなるとハイライトが暗く広がるだけで、金属もプラスチックに見える。Cook-Torranceはエネルギーがほぼ保存されるので、どのライト強度でも破綻しにくい。</p>`,
  prompt: 'Implement metallic/roughness PBR with a Cook-Torrance BRDF: GGX NDF, Smith-Schlick geometry (k=(r+1)^2/8), Schlick Fresnel with F0=mix(0.04, albedo, metallic).',
  goes: ['lighting-models', 'fresnel-rim', 'tonemap-bloom'],
  setup(d) {
    d.pipe = meshPipe({ tag: 'pbr', code: /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos);
  let m = sideMode(in.pos.x); let albedo = in.col.rgb; let rough = clamp(in.prm.x, 0.03, 1.0); let metal = in.prm.y;
  var c = vec3f(0.0);
  if (m == 0) {
    let nl = max(dot(N, L), 0.0); let H = normalize(L + V);
    let shin = clamp(2.0 / max(pow(rough, 4.0), 1e-4) - 2.0, 1.0, 8192.0);
    let specCol = select(vec3f(0.5), albedo, metal > 0.5);
    let diff = select(albedo, vec3f(0.0), metal > 0.5);
    c = (diff * nl + specCol * pow(max(dot(N, H), 0.0), shin) * step(0.0, dot(N, L))) * F.p0.x * 0.35 + albedo * 0.12 * F.p0.y;
  } else {
    c = pbrDirect(N, V, L, albedo, metal, rough) * F.p0.x + envApprox(N, V, albedo, metal, rough) * F.p0.y;
  }
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    d.obj(ME.ground(40), { color: [0.08, 0.08, 0.09], params: [0.7, 0, 0, 0] });
    for (let i = 0; i < 5; i++) {
      d.obj(ME.sphere(), { pos: [(i - 2) * 2.15, 0.95, 0], scale: 0.9, color: [0.75, 0.16, 0.12], params: [0.05 + i * 0.23, 0, 0, 0] });
      d.obj(ME.sphere(), { pos: [(i - 2) * 2.15, 3.05, 0], scale: 0.9, color: [1.0, 0.78, 0.34], params: [0.05 + i * 0.23, 1, 0, 0] });
    }
  },
  update(d, t) { const a = Math.sin(t * 0.4) * 1.1 + 0.4; d.light.dir = V3.norm([Math.sin(a), 0.65, Math.cos(a)]); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe); },
});

// ---------------------------------------------------------------- 03
DEMOS.push({
  id: 'toon-cel', cat: 'shading', title: 'Toon / Cel Shading', tagline: '明暗を段に切ってアニメ調にする',
  covers: ['Toon Shading', 'Cel Shading'],
  variants: ['Lambert', 'Toon（2トーン＋リム＋輪郭）', 'Cel（N段階）'], def: [0, 1],
  controls: [
    { label: 'Cel段数', key: 'p0.x', min: 2, max: 6, step: 1, value: 3 },
    { label: '輪郭線の太さ', key: 'p0.y', min: 0, max: 4, step: 0.1, value: 1.5 },
  ],
  cam: { dist: 7.5, pitch: 0.3, target: [0, 0.9, 0] },
  desc: `<p>N·L を連続値のまま使わず、しきい値で段に切る。<b>Toon</b>は、影色を青紫寄りに振った2トーン、硬いハイライト、リムライトに、背面法線押し出し（inverted hull）の輪郭線を組み合わせた、セルアニメ風の典型的な構成。<b>Cel</b>は、階調をN段に量子化するだけの最小形。</p>
  <p>影の色を単に暗くするのではなく、色相をずらすのがアニメ調に見せるコツ。輪郭線は、カメラ距離に比例して押し出すと画面上で太さが一定になる。</p>`,
  prompt: 'Toon shade with a hard 2-tone ramp (smoothstep(-0.02,0.02,NdotL)), hue-shifted shadow color, step specular and rim; draw outlines with an inverted-hull pass (front-face culling, extrude along normal scaled by view distance).',
  goes: ['lighting-models', 'fresnel-rim'],
  setup(d) {
    const code = /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos); let H = normalize(L + V);
  let m = sideMode(in.pos.x); let col = in.col.rgb; let ndl = dot(N, L); let nl = max(ndl, 0.0);
  var c: vec3f;
  if (m == 0) { c = col * (0.08 + nl * 0.92) + vec3f(pow(max(dot(N, H), 0.0), 48.0) * 0.35 * step(0.0, ndl)); }
  else if (m == 1) {
    let lit = smoothstep(-0.02, 0.02, ndl);
    c = mix(col * vec3f(0.52, 0.5, 0.72), col, lit);
    c += vec3f(1.0) * smoothstep(0.965, 0.975, dot(N, H)) * lit * 0.55;
    let rim = smoothstep(0.62, 0.66, 1.0 - max(dot(N, V), 0.0)) * smoothstep(-0.3, 0.3, ndl);
    c += vec3f(0.9, 0.95, 1.0) * rim * 0.4 * in.prm.w;
  } else {
    let st = F.p0.x; let q = min(floor(nl * st) / (st - 1.0), 1.0);
    c = col * (0.12 + 0.88 * q);
  }
  return vec4f(toSRGB(c), 1.0);
}
@vertex fn vsHull(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f) -> VOut {
  var o: VOut; let w = O.model * vec4f(p, 1.0); let nn = normalize((O.nmat * vec4f(n, 0.0)).xyz);
  let w2 = w.xyz + nn * F.p0.y * 0.003 * length(F.camPos.xyz - w.xyz);
  o.wpos = w2; o.nrm = nn; o.uv = uv; o.col = O.color; o.prm = O.params; o.pos = F.viewProj * vec4f(w2, 1.0); return o;
}
@fragment fn fsHull(in: VOut) -> @location(0) vec4f {
  if (sideMode(in.pos.x) != 1 || in.prm.w < 0.5) { discard; }
  return vec4f(0.07, 0.05, 0.1, 1.0);
}`;
    d.pipe = meshPipe({ tag: 'toon', code });
    d.hull = meshPipe({ tag: 'toon', code, vs: 'vsHull', fs: 'fsHull', cull: 'front' });
    d.obj(ME.ground(30), { color: [0.82, 0.8, 0.74] });
    d.obj(ME.sphere(), { pos: [-1.8, 1, 0.2], color: [1.0, 0.55, 0.25], params: [0, 0, 0, 1] });
    d.obj(ME.torus(), { pos: [1.6, 1.05, 0], rot: [1.2, 0.4, 0], scale: 0.95, color: [0.3, 0.78, 0.8], params: [0, 0, 0, 1] });
    d.obj(ME.rock(1), { pos: [0, 0.9, -2.2], scale: 1.0, color: [0.95, 0.5, 0.65], params: [0, 0, 0, 1] });
  },
  update(d, t) { orbitLight(d, t, 0.6, 0.3); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, [d.pipe, { pipe: d.hull, filter: (o) => o.params[3] > 0.5 }]); },
});

// ---------------------------------------------------------------- 04
DEMOS.push({
  id: 'fresnel-rim', cat: 'shading', title: 'Fresnel / Rim Lighting', tagline: '浅い角度ほど反射が強くなる',
  covers: ['Fresnel', 'Rim Lighting'],
  variants: ['OFF', 'Fresnel反射（Schlick）', 'Rim Light', 'Fresnel Glow'], def: [0, 1],
  controls: [
    { label: '指数', key: 'p0.x', min: 1, max: 8, step: 0.1, value: 5 },
    { label: 'F0', key: 'p0.y', min: 0, max: 0.5, step: 0.01, value: 0.04 },
  ],
  cam: { dist: 8, pitch: 0.16, target: [0, 1, 0] },
  desc: `<p><b>Fresnel</b>効果では、表面を正面から見ると反射が弱く、かすめる角度で見るほど強くなる。Schlick近似 F = F0 + (1−F0)(1−N·V)⁵ が定番で、非金属のF0は約0.04。床の奥（浅い角度）だけが空を映すのはこのため。</p>
  <p><b>Rim Light</b>は同じ (1−N·V)ⁿ 項を、反射ではなく輪郭の加算光として使う演出。発光色にすると、バリアやホログラムでよく使う<b>Fresnel Glow</b>になる。</p>`,
  prompt: 'Add Schlick Fresnel (F0 + (1-F0)*pow(1-NdotV, 5)) to blend in environment reflections; for stylized rim light, add color * pow(1-NdotV, power).',
  goes: ['pbr', 'toon-cel', 'dissolve'],
  setup(d) {
    d.pipe = meshPipe({ tag: 'fres', code: /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos); let H = normalize(L + V);
  let m = sideMode(in.pos.x); let col = in.col.rgb; let nl = max(dot(N, L), 0.0); let nv = max(dot(N, V), 0.0);
  let fr = pow(1.0 - nv, F.p0.x);
  var c = col * (0.06 + nl * 0.9) + vec3f(pow(max(dot(N, H), 0.0), 64.0) * 0.5 * step(0.0, dot(N, L)));
  if (m == 1) { let k = F.p0.y + (1.0 - F.p0.y) * fr; c = mix(c, sky(reflect(-V, N)), k); }
  else if (m == 2) { c += vec3f(1.0, 0.85, 0.6) * fr * 1.2; }
  else if (m == 3) { c = c * 0.25 + vec3f(0.2, 0.75, 1.0) * fr * 2.0; }
  return vec4f(toSRGB(aces(c * 1.2)), 1.0);
}` });
    d.obj(ME.ground(80), { color: [0.05, 0.05, 0.06] });
    d.obj(ME.sphere(), { pos: [-1.8, 1, 0], color: [0.12, 0.14, 0.2] });
    d.obj(ME.torus(), { pos: [1.7, 1.05, 0], rot: [1.0, 0.2, 0], scale: 0.95, color: [0.5, 0.12, 0.1] });
    d.obj(ME.rock(2), { pos: [0, 0.8, -2.4], scale: 0.9, color: [0.3, 0.3, 0.32] });
  },
  update(d, t) { orbitLight(d, t, 0.5, 0.25); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe); },
});

// ---------------------------------------------------------------- 05
DEMOS.push({
  id: 'sss', cat: 'shading', title: 'Subsurface Scattering', tagline: '光が内部で散って、裏側までにじむ',
  covers: ['Subsurface Scattering', 'Wrapped Lighting'],
  variants: ['Lambert', 'Wrapped Lighting', 'SSS近似（Wrap＋透過）'], def: [0, 2],
  controls: [
    { label: 'Wrap量', key: 'p0.x', min: 0, max: 1, step: 0.01, value: 0.55 },
    { label: '透過強度', key: 'p0.y', min: 0, max: 3, step: 0.05, value: 1.4 },
  ],
  cam: { dist: 7, pitch: 0.22, target: [0, 1.1, 0] }, spin: 0.05,
  desc: `<p>皮膚、ろう、葉のような素材では、光が表面の下で散乱し、明暗の境界が柔らかく赤みを帯びる。リアルタイムでは<b>Wrapped Lighting</b>（(N·L + w)/(1 + w)、赤チャンネルほどwを大きくする）で境界のにじみを作り、背面からの<b>透過項</b> pow(V·−(L + N·δ), p) × 厚み で、耳や指が光に透ける感じを足すのが軽量な近似。</p>
  <p>逆光（光源がオブジェクトの向こう側）で比べると差が大きい。薄い形状（リング、平たい板）ほど透過が強くなるように、厚みをマテリアル値で持たせている。</p>`,
  prompt: 'Approximate subsurface scattering with per-channel wrapped diffuse (wrap = k*vec3(1,0.5,0.32)) plus a back-light transmission term pow(saturate(dot(V, -(L + N*0.35))), 3) * thickness, tinted red.',
  goes: ['lighting-models', 'pbr'],
  setup(d) {
    d.pipe = meshPipe({ tag: 'sss', code: /* wgsl */`
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let N = normalize(in.nrm); let L = F.lightDir.xyz; let V = normalize(F.camPos.xyz - in.wpos); let H = normalize(L + V);
  let m = sideMode(in.pos.x); let col = in.col.rgb; let ndl = dot(N, L);
  let spec = pow(max(dot(N, H), 0.0), 40.0) * 0.25 * step(0.0, ndl);
  var diff = vec3f(max(ndl, 0.0));
  var trans = vec3f(0.0);
  if (m >= 1 && in.prm.z < 0.5) { let w = F.p0.x * vec3f(1.0, 0.5, 0.32); diff = clamp((vec3f(ndl) + w) / (1.0 + w), vec3f(0.0), vec3f(1.0)); }
  if (m == 2) { let Ld = normalize(L + N * 0.35); let t = pow(clamp(dot(V, -Ld), 0.0, 1.0), 3.0) * F.p0.y * in.prm.x; trans = vec3f(1.0, 0.28, 0.12) * t; }
  let c = col * (diff * 1.4 + vec3f(0.05, 0.055, 0.07)) + trans * 2.0 + spec;
  return vec4f(toSRGB(aces(c)), 1.0);
}` });
    const skin = [0.95, 0.7, 0.58];
    d.obj(ME.ground(30), { color: [0.1, 0.1, 0.11], params: [0, 0, 1, 0] });
    d.obj(ME.sphere(), { pos: [-1.9, 1.1, 0], scale: 1.05, color: skin, params: [0.35, 0, 0, 0] });
    d.obj(ME.thinTorus(), { pos: [0.1, 1.2, 0.2], rot: [1.45, 0, 0], scale: 0.95, color: skin, params: [1, 0, 0, 0] });
    d.obj(ME.sphere(), { pos: [2.0, 1.4, 0], rot: [0, 0.5, 0.2], scale: [0.9, 1.3, 0.22], color: skin, params: [1, 0, 0, 0] });
  },
  update(d, t) {
    const y = d.cam.yaw, f = [Math.sin(y), 0, Math.cos(y)], s = [Math.cos(y), 0, -Math.sin(y)], k = Math.sin(t * 0.6) * 1.1;
    d.light.dir = V3.norm([-f[0] + s[0] * k, 0.35, -f[2] + s[2] * k]);
  },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe, [0.02, 0.02, 0.03, 1]); },
});

// ---------------------------------------------------------------- 06
DEMOS.push({
  id: 'parallax', cat: 'texture', title: 'Normal / Parallax / POM', tagline: '平面のまま凹凸と奥行きを偽装する',
  covers: ['Texture Mapping', 'Normal Mapping', 'Bump Mapping', 'Parallax Mapping', 'Parallax Occlusion Mapping'],
  variants: ['テクスチャのみ', 'Normal Mapping', 'Parallax Mapping', 'POM'], def: [1, 3],
  controls: [
    { label: '高さスケール', key: 'p0.x', min: 0, max: 0.12, step: 0.002, value: 0.05 },
    { label: 'POMステップ数', key: 'p0.y', min: 4, max: 64, step: 1, value: 32 },
  ],
  cam: { dist: 5.5, pitch: 0.42, target: [0, 0, 0], fov: 55 }, spin: 0.08,
  desc: `<p>ポリゴンは平面1枚のまま。<b>Normal Mapping</b>はピクセルごとの法線だけを差し替えて陰影を作るが、輪郭や奥行きは平らなまま。<b>Parallax Mapping</b>は視線方向に応じて高さの分だけUVをずらし、凹凸の手前・奥のずれを出す（1回の補正なので急な段差では崩れる）。</p>
  <p><b>POM(Parallax Occlusion Mapping)</b>は、視線レイを高さマップの中で数十ステップ進めて交点を探すので、レンガがはっきり手前に出て、目地を隠す遮蔽まで再現できる。浅い角度で比べるとわかりやすい。ステップ数が少ないと縞状のアーティファクトが出る。</p>`,
  prompt: 'Use parallax occlusion mapping: march the tangent-space view ray through the height map in N linear steps (more at grazing angles), then interpolate between the last two samples; sample with textureSampleGrad using the original UV derivatives.',
  goes: ['triplanar', 'lighting-models'],
  setup(d) {
    d.texL = BGL(['t', 's']); d.texBG = BG(d.texL, [getBrickTex(), S.rep]);
    d.pipe = meshPipe({ tag: 'pom', extra: d.texL, code: /* wgsl */`
@group(2) @binding(0) var tex: texture_2d<f32>;
@group(2) @binding(1) var smp: sampler;
fn hgt(uv: vec2f, dx: vec2f, dy: vec2f) -> f32 { return textureSampleGrad(tex, smp, uv, dx, dy).a; }
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let m = sideMode(in.pos.x);
  let uv0 = in.uv; let dx = dpdx(uv0); let dy = dpdy(uv0);
  let V = normalize(F.camPos.xyz - in.wpos); let Vt = vec3f(V.x, V.z, V.y);
  let sc = F.p0.x;
  var uv = uv0;
  if (m == 2) { let dd = 1.0 - hgt(uv0, dx, dy); uv = uv0 - Vt.xy * dd * sc; }
  else if (m == 3) {
    let n = F.p0.y; let layer = 1.0 / n; let delta = -Vt.xy / max(Vt.z, 0.08) * sc * layer;
    var cur = uv0; var depth = 0.0; var hd = 1.0 - hgt(cur, dx, dy);
    for (var i = 0; i < 96; i++) { if (f32(i) >= n || depth >= hd) { break; } cur += delta; depth += layer; hd = 1.0 - hgt(cur, dx, dy); }
    let prev = cur - delta; let after = hd - depth; let before = (1.0 - hgt(prev, dx, dy)) - (depth - layer);
    let w = after / (after - before + 1e-5); uv = mix(cur, prev, clamp(w, 0.0, 1.0));
  }
  let s = textureSampleGrad(tex, smp, uv, dx, dy);
  var N = vec3f(0.0, 1.0, 0.0);
  if (m >= 1) {
    let e = 1.5 / 512.0; let k = 9.0;
    let hL = hgt(uv - vec2f(e, 0.0), dx, dy); let hR = hgt(uv + vec2f(e, 0.0), dx, dy);
    let hD = hgt(uv - vec2f(0.0, e), dx, dy); let hU = hgt(uv + vec2f(0.0, e), dx, dy);
    N = normalize(vec3f(-(hR - hL) * k, 1.0, -(hU - hD) * k));
  }
  let L = F.lightDir.xyz; let H = normalize(L + V); let nl = max(dot(N, L), 0.0);
  let c = s.rgb * (0.07 + nl * 1.15) + vec3f(pow(max(dot(N, H), 0.0), 32.0) * 0.12);
  return vec4f(toSRGB(c), 1.0);
}` });
    d.obj(gpuMesh('pomplane', () => Mesh.plane(14, 14, 3.5)), {});
  },
  update(d, t) { orbitLight(d, t, 0.38, 0.4); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe, [0.035, 0.035, 0.05, 1], d.texBG); },
});

// ---------------------------------------------------------------- 07
DEMOS.push({
  id: 'triplanar', cat: 'texture', title: 'Triplanar Mapping', tagline: 'UVなしで3方向から投影して混ぜる',
  covers: ['Triplanar Mapping'],
  variants: ['上面投影（XZ）のみ', 'Triplanar'], def: [0, 1],
  controls: [
    { label: 'ブレンドの鋭さ', key: 'p0.x', min: 1, max: 16, step: 0.5, value: 4 },
    { label: 'タイリング', key: 'p0.y', min: 0.1, max: 1, step: 0.01, value: 0.35 },
  ],
  debug: ['通常', 'ブレンド重み（RGB=XYZ）'],
  cam: { dist: 9, pitch: 0.35, target: [0.3, 1.0, 0.5] },
  desc: `<p>地形や岩のようにUV展開しにくいメッシュには、ワールド座標をそのままUVにして、X・Y・Zの3軸方向からテクスチャを投影する。法線の各成分の絶対値をn乗した重みで3枚を混ぜると、どの面も引き伸ばされない。</p>
  <p>左は上からの投影だけなので、崖の側面でテクスチャが縦に伸びる。重みの指数を上げると境界がはっきりし、下げると広い範囲で混ざって二重に見える。サンプル数が3倍になるのがコスト。</p>`,
  prompt: 'Texture with triplanar mapping in world space: sample on the YZ, XZ and XY planes and blend with weights pow(abs(N), sharpness) normalized to sum 1.',
  goes: ['parallax'],
  setup(d) {
    d.texL = BGL(['t', 's']); d.texBG = BG(d.texL, [getBrickTex(), S.rep]);
    d.pipe = meshPipe({ tag: 'tri', extra: d.texL, code: /* wgsl */`
@group(2) @binding(0) var tex: texture_2d<f32>;
@group(2) @binding(1) var smp: sampler;
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let m = sideMode(in.pos.x); let N = normalize(in.nrm); let p = in.wpos * F.p0.y;
  let cx = textureSample(tex, smp, p.zy).rgb; let cy = textureSample(tex, smp, p.xz).rgb; let cz = textureSample(tex, smp, p.xy).rgb;
  var w = pow(abs(N), vec3f(F.p0.x)); w = w / (w.x + w.y + w.z);
  var alb = cy;
  if (m == 1) { alb = cx * w.x + cy * w.y + cz * w.z; if (F.dbg.x > 0.5) { alb = w; } }
  let nl = max(dot(N, F.lightDir.xyz), 0.0);
  return vec4f(toSRGB(alb * (0.14 + nl * 1.0)), 1.0);
}` });
    d.obj(ME.ground(30), {});
    d.obj(ME.rock(3), { pos: [-2.2, 1.2, 0], scale: 1.5 });
    d.obj(ME.box(), { pos: [1.8, 1.6, -0.8], rot: [0, 0.5, 0], scale: [1.8, 3.2, 1.6] });
    d.obj(ME.sphere(), { pos: [0.1, 0.9, 2.1], scale: 0.9 });
    d.obj(ME.rock(4), { pos: [2.8, 0.55, 2.2], scale: 0.8 });
  },
  update(d, t) { d.light.dir = V3.norm([0.6, 0.7, 0.4]); },
  resize: depthResize,
  render(d, enc, view) { forwardPass(d, enc, view, d.pipe, [0.035, 0.035, 0.05, 1], d.texBG); },
});
