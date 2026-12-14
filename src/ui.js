// =====================================================================
//  Page / UI
// =====================================================================
const CATS = [
  { id: 'shading', name: 'ライティング・シェーディング', en: 'Lighting & Shading', desc: '物体の色と、光の当たり方を計算する。' },
  { id: 'texture', name: 'テクスチャ・マテリアル', en: 'Textures & Materials', desc: '3Dモデルの表面をどう表現するか。' },
  { id: 'shadow', name: 'シャドウ・遮蔽', en: 'Shadows & Occlusion', desc: '光が遮られてできる影と、接触部分の暗さ。' },
  { id: 'gi', name: 'グローバルイルミネーション', en: 'Global Illumination', desc: '光の跳ね返り（間接光）を近似する。' },
  { id: 'post', name: 'ポストプロセス', en: 'Post Processing', desc: '一度描いた画像を加工する。' },
  { id: 'fx', name: '特殊エフェクト', en: 'Special Effects', desc: '魔法・爆発・水・炎などの演出。' },
  { id: 'geo', name: 'ジオメトリ・頂点処理', en: 'Geometry & Vertices', desc: '形状や頂点そのものを操作する。' },
];
const ROADMAP = {
  shading: ['Lambert', 'Phong', 'Blinn-Phong', 'Toon Shading', 'Cel Shading', 'PBR', 'Cook-Torrance', 'Oren-Nayar', 'Minnaert', 'Fresnel', 'Rim Lighting', 'Subsurface Scattering', 'Anisotropic Shading', 'MatCap', 'Wrapped Lighting'],
  texture: ['Texture Mapping', 'Normal Mapping', 'Bump Mapping', 'Parallax Mapping', 'Parallax Occlusion Mapping', 'Displacement Mapping', 'Triplanar Mapping', 'Procedural Texture', 'Texture Blending', 'UV Animation', 'Detail Mapping'],
  shadow: ['Shadow Mapping', 'Cascaded Shadow Maps', 'PCF', 'Variance Shadow Mapping', 'Contact Shadows', 'SSAO', 'HBAO', 'GTAO', 'Blob Shadow'],
  gi: ['Hemisphere / Ambient', 'IBL', 'SH Light Probe', 'Lightmap', 'Reflection Probe', 'SSR', 'SSGI', 'VXGI', 'DDGI', 'Radiance Cascades'],
  post: ['Bloom', 'HDR', 'Tone Mapping', 'Color Grading', 'Gamma Correction', 'Vignette', 'Depth of Field', 'Motion Blur', 'Chromatic Aberration', 'Film Grain', 'FXAA', 'TAA', 'MSAA', 'Sharpen', 'Sobel Filter', 'Gaussian Blur', 'Pixelation', 'Posterization'],
  fx: ['Particle System', 'GPU Particles', 'Dissolve', 'Distortion', 'Refraction', 'Planar Reflection', 'Water Shader', 'Fire Shader', 'Smoke Shader', 'Heat Haze', 'Volumetric Fog', 'God Rays', 'Lightning Shader', 'Force Field', 'Flipbook Animation'],
  geo: ['Vertex Animation', 'Geometry Shader ※', 'Tessellation ※', 'GPU Instancing', 'Billboarding', 'Vertex Skinning', 'Morph Target', 'LOD', 'Frustum Culling', 'Occlusion Culling', 'Marching Cubes'],
};
const VERSION = CHANGELOG[0].v;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function buildPage() {
  const nav = document.querySelector('#nav .wrap'), main = document.getElementById('demos');
  const covered = new Map(); DEMOS.forEach((d, i) => (d.covers || []).forEach((c) => covered.set(c, i)));
  let n = 0;
  for (const cat of CATS) {
    const list = DEMOS.filter((d) => d.cat === cat.id);
    nav.insertAdjacentHTML('beforeend', `<a href="#cat-${cat.id}">${cat.name}<span>${ROADMAP[cat.id].filter((it) => covered.has(it)).length}/${ROADMAP[cat.id].length}</span></a>`);
    let html = `<section class="cat" id="cat-${cat.id}"><div class="cat-head"><h2>${cat.name}</h2><span class="en">${cat.en}</span><p>${cat.desc}</p></div>`;
    if (!list.length) html += `<div class="empty">このカテゴリのデモは次のフェーズで追加予定（${ROADMAP[cat.id].length}項目）</div>`;
    for (const d of list) {
      n++; d.no = String(DEMOS.indexOf(d) + 1).padStart(2, '0');
      const opts = d.variants.map((v, i) => `<option value="${i}">${esc(v)}</option>`).join('');
      const ctrls = (d.controls || []).map((c, ci) => {
        if (c.type === 'check') return `<label class="ck"><input type="checkbox" data-c="${ci}" ${c.value ? 'checked' : ''}>${c.label}</label>`;
        if (c.type === 'select') return `<label class="sel">${c.label}<select data-c="${ci}">${c.options.map(([l, v]) => `<option value="${v}" ${v === c.value ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
        return `<label class="rg"><span>${c.label}</span><input type="range" data-c="${ci}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.value}"><output>${fmtVal(c, c.value)}</output></label>`;
      }).join('');
      const dbg = d.debug ? `<label class="sel">表示<select data-dbg>${d.debug.map((l, i) => `<option value="${i}">${l}</option>`).join('')}</select></label>` : '';
      const goes = (d.goes || []).map((g) => { const t = DEMOS.find((x) => x.id === g); return t ? `<a href="#${g}">${t.title}</a>` : ''; }).join('');
      html += `<article class="card" id="${d.id}">
        <div class="hd"><span class="no">${d.no}</span><h3>${d.title}</h3>${isNew(d) ? '<span class="new">NEW</span>' : ''}<span class="tag">${d.tagline}</span></div>
        <div class="stage"><canvas></canvas>
          <div class="lab l"></div><div class="lab r"></div><div class="split"><i></i></div>
          <div class="hint">ドラッグで回転 ・ 中央のハンドルで比較位置を移動</div><div class="err"></div></div>
        <div class="ctl"><label class="sel side">左<select data-side="l">${opts}</select></label><label class="sel side">右<select data-side="r">${opts}</select></label>${dbg}${ctrls}
          <button class="spin" title="自動回転">⟳</button></div>
        <div class="body"><div class="desc">${d.desc}</div>
          <div class="prompt"><div class="ph"><span>prompt bit</span><button class="copy">copy</button></div><code>${esc(d.prompt)}</code></div>
          ${goes ? `<div class="goes"><span>Goes with</span>${goes}</div>` : ''}
          ${d.note ? `<div class="note">${d.note}</div>` : ''}</div>
      </article>`;
    }
    html += '</section>';
    main.insertAdjacentHTML('beforeend', html);
  }
  // roadmap
  const rm = document.getElementById('roadmap'); let total = 0, done = 0;
  for (const cat of CATS) {
    const items = ROADMAP[cat.id]; total += items.length;
    rm.insertAdjacentHTML('beforeend', `<div class="rm-cat"><h4>${cat.name}</h4><ul>${items.map((it) => { const di = covered.get(it); if (di !== undefined) done++; return di !== undefined ? `<li class="on"><a href="#${DEMOS[di].id}">${it}</a>${isNew(DEMOS[di]) ? '<i class="new">NEW</i>' : ''}<b>${DEMOS[di].no}</b></li>` : `<li>${it}</li>`; }).join('')}</ul></div>`);
  }
  document.getElementById('rm-count').textContent = `${done} / ${total} 項目をデモで実装済み`;
  document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', () => { navigator.clipboard?.writeText(b.closest('.prompt').querySelector('code').textContent); b.textContent = 'copied'; setTimeout(() => (b.textContent = 'copy'), 1200); }));
}
function isNew(d) { return CHANGELOG.length > 1 && (d.added || '0.1') === VERSION; }
function buildMeta() {
  document.querySelectorAll('[data-ver]').forEach((e) => (e.textContent = `v${VERSION}`));
  document.getElementById('changelog').innerHTML = CHANGELOG.map((c) => `<li><b>v${c.v}</b><time>${c.date}</time><ul>${c.items.map((i) => `<li>${i}</li>`).join('')}</ul></li>`).join('');
}
function fmtVal(c, v) { v = +v; if (c.fmt) return c.fmt(v); return Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(c.step < 0.01 ? 4 : c.step < 0.1 ? 2 : 1); }

function wireDemo(demo) {
  const el = demo.el, d = demo.def;
  const sl = el.querySelector('[data-side=l]'), sr = el.querySelector('[data-side=r]');
  const labL = el.querySelector('.lab.l'), labR = el.querySelector('.lab.r'), split = el.querySelector('.split');
  const upd = () => { labL.textContent = d.variants[demo.modeL]; labR.textContent = d.variants[demo.modeR]; split.style.left = `${demo.split * 100}%`; };
  sl.value = demo.modeL; sr.value = demo.modeR;
  sl.onchange = () => { demo.modeL = +sl.value; demo.histValid = false; upd(); };
  sr.onchange = () => { demo.modeR = +sr.value; demo.histValid = false; upd(); };
  el.querySelectorAll('[data-c]').forEach((inp) => {
    const c = d.controls[+inp.dataset.c];
    const set = () => { const v = c.type === 'check' ? (inp.checked ? 1 : 0) : +inp.value; demo.setParam(c.key, v); demo.histValid = false; const o = inp.parentElement.querySelector('output'); if (o) o.textContent = fmtVal(c, v); c.onchange && c.onchange(demo, v); };
    inp.addEventListener('input', set); inp.addEventListener('change', set);
    c._el = inp;
  });
  const dbg = el.querySelector('[data-dbg]'); if (dbg) dbg.onchange = () => { demo.P[12] = +dbg.value; };
  const spin = el.querySelector('.spin'); spin.classList.toggle('on', demo.cam.auto);
  spin.onclick = () => { demo.cam.auto = !demo.cam.auto; spin.classList.toggle('on', demo.cam.auto); };
  const stage = el.querySelector('.stage'); let mode = null, lx = 0, ly = 0;
  stage.addEventListener('pointerdown', (e) => {
    const r = stage.getBoundingClientRect(); const x = e.clientX - r.left;
    mode = Math.abs(x - demo.split * r.width) < 18 ? 'split' : 'orbit'; if (mode === 'orbit' && demo.cam.auto) { demo.cam.auto = false; spin.classList.remove('on'); } lx = e.clientX; ly = e.clientY; demo.dragging = true; stage.setPointerCapture(e.pointerId);
    el.querySelector('.hint').style.opacity = 0;
  });
  stage.addEventListener('pointermove', (e) => {
    if (!mode) return; const r = stage.getBoundingClientRect();
    if (mode === 'split') { demo.split = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); upd(); }
    else { demo.cam.yaw -= (e.clientX - lx) * 0.008; demo.cam.pitch = Math.min(demo.cam.maxPitch, Math.max(demo.cam.minPitch, demo.cam.pitch + (e.clientY - ly) * 0.006)); demo.histValid = demo.histValid && true; }
    lx = e.clientX; ly = e.clientY;
  });
  const end = () => { mode = null; demo.dragging = false; };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  upd(); demo.syncUI = () => { d.controls?.forEach((c) => { if (c._el && c.type === 'range') { const v = demo.getParam(c.key); c._el.value = v; const o = c._el.parentElement.querySelector('output'); if (o) o.textContent = fmtVal(c, v); } }); };
}

const ACTIVE = [];
async function main() {
  buildPage(); buildMeta();
  try { await initGPU(); }
  catch (e) { document.body.classList.add('nogpu'); document.getElementById('gpuwarn').textContent = `${e.message}。Chrome / Edge 113以降、または Safari 26以降で開いてください。`; return; }
  const io = new IntersectionObserver((ents) => ents.forEach((en) => { const dm = ACTIVE.find((x) => x.el === en.target); if (dm) dm.visible = en.isIntersecting; }), { rootMargin: '120px' });
  for (const def of DEMOS) {
    const el = document.getElementById(def.id);
    try {
      D.pushErrorScope('validation');
      const demo = new Demo(def, el); def.setup(demo); demo.finalize(); wireDemo(demo);
      const err = await D.popErrorScope(); if (err) throw new Error(err.message);
      ACTIVE.push(demo); io.observe(el);
    } catch (e) { console.error(def.id, e); el.querySelector('.err').textContent = 'エラー: ' + e.message; el.classList.add('bad'); }
  }
  window.__demos = ACTIVE; window.__ready = true;
  window.__renderOne = async (id, n = 1) => { const dm = ACTIVE.find((x) => x.def.id === id); if (!dm) return 'missing'; for (let i = 0; i < n; i++) { const enc = D.createCommandEncoder(); dm.tick(performance.now()); dm.render(enc); D.queue.submit([enc.finish()]); await D.queue.onSubmittedWorkDone(); } return 'ok'; };
  const loop = (now) => {
    if (!window.__freeze) renderAll(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function renderAll(now, all = false) {
  const enc = D.createCommandEncoder(); let any = false;
  for (const dm of ACTIVE) if (dm.visible || all) {
    try { dm.tick(now); dm.render(enc); any = true; } catch (e) { console.error(dm.def.id, e); dm.el.querySelector('.err').textContent = 'エラー: ' + e.message; dm.visible = false; }
  }
  if (any) D.queue.submit([enc.finish()]);
}
window.addEventListener('DOMContentLoaded', main);
