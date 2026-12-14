# AGENTS.md — Graphics Cheat Sheet

ゲームグラフィックス技術のチートシート。各項目が **WebGPUの実シェーダーで動くデモ** と、日本語の解説、英語のプロンプト用1行（prompt bit）を持つ。
出力は **外部依存なしの単一HTML**（`dist/index.html`）。Claude と Codex が同じリポジトリを交互に編集する。

## 作業ルール（必読）

1. **1タスク = 1ブランチ = 1PR**。`main` へ直接 push しない。ブランチ名は `codex/<内容>` または `claude/<内容>`。
2. 複数のエージェントが同時に同じ作業をしない。依頼された範囲だけ変更する。
3. PRを出す前に **`python tools/check.py` を必ず通す**（終了コード0）。出力された `shots/_contact_sheet.png` を自分で見て、追加・変更したデモが意図どおりに描画されているか確認する。PRの説明に、変更したデモのスクリーンショットを添付する。
4. 既存デモの見た目や挙動を変えるときは、PRの説明に「変更前後」を書く。
5. 単一HTMLの方針を崩さない：外部ライブラリ、CDN、画像ファイルは使わない（テクスチャは手続き生成するか、JSでCPU生成する）。
6. ハードウェアレイトレーシング前提の手法は対象外。WebGPUにないステージ（Geometry Shader / Tessellation）は計算シェーダーやCPUで再現し、解説でその旨を明記する。

## ファイル構成

```
src/
  core.js          数学、メッシュ生成、WebGPUヘルパー、WGSL共通部（PRELUDE）、Demoクラス
  changelog.js     版と更新履歴（先頭が最新）
  demos/*.js       デモ定義。ファイル名順に連結される（番号付きの名前で末尾に追加する）
  ui.js            ページ組み立て、カテゴリ、ROADMAP（全項目）、操作、描画ループ
  template.html    HTMLとCSS。/*__JS__*/ の位置にJSを埋め込む
tools/build.py     src → dist/index.html
tools/check.py     ビルド → ヘッドレスChrome（SwiftShader）で全デモを描画 → shots/ に保存。エラーがあれば exit 1
.github/workflows  check.yml（PRで描画チェック。shots をartifactに保存）, pages.yml（mainをGitHub Pagesへ公開）
```

ローカル確認：`python tools/build.py` → `dist/index.html` を `python -m http.server -d dist` で開く（WebGPUは file:// では動かない）。

## デモの追加手順

1. `src/demos/` に新しいファイルを作る（例：`040_gi.js`）。既存ファイルの途中に挟まない（ページ上の通し番号は登録順で決まる）。
2. `DEMOS.push({...})` で定義する。テンプレート：

```js
DEMOS.push({
  id: 'ibl',                         // URLアンカー。英小文字とハイフン
  cat: 'gi',                         // shading | texture | shadow | gi | post | fx | geo
  title: 'IBL',                      // 見出し
  tagline: '環境マップで周囲の光を受ける', // ひとこと
  covers: ['IBL'],                   // ui.js の ROADMAP の項目名と完全一致させる（ロードマップに●が付く）
  added: '0.2',                      // この版で追加したデモに付ける（NEWバッジ）
  variants: ['OFF', 'IBL'],          // 左右のプルダウンで選ぶ手法
  def: [0, 1],                       // 初期の左・右
  controls: [                        // スライダー等。key は p0.x〜p2.w, dbg.x（シェーダーの F.p0 など）
    { label: '強度', key: 'p0.x', min: 0, max: 2, step: 0.01, value: 1 },
    { type: 'check', label: '回転', key: 'p0.y', value: 1 },
    { type: 'select', label: '解像度', key: 'p1.x', options: [['512', 512]], value: 512, onchange: (d, v) => {} },
  ],
  debug: ['通常', '中間バッファ'],    // 任意。F.dbg.x に 0,1,... が入る
  cam: { dist: 8, pitch: 0.3, target: [0, 1, 0] }, // 任意。sway: [中心yaw, 振幅, 速さ] で往復
  desc: `<p>…</p>`,                  // 日本語HTML。略語は初出で「略語(Full Name)」
  prompt: '…',                       // 英語1文。AIにそのまま貼れる具体的な指示
  goes: ['pbr'],                     // 関連デモのid
  setup(d) { /* パイプライン作成、d.obj(...) でオブジェクト追加 */ },
  update(d, t, dt) { /* ライト・オブジェクトのアニメーション */ },
  preRender(d) { /* カメラ確定後に必要な計算（CSMの分割など）*/ },
  resize(d, w, h) { /* 解像度依存テクスチャの作り直し。最低限 depthResize */ },
  render(d, enc, view) { /* パスを積む。view はキャンバスのテクスチャ */ },
});
```

3. 左右比較はシェーダー内の `sideMode(in.pos.x)` で分岐する（ピクセルのx座標がハンドルより左なら左のvariant番号を返す）。**全パスで同じ分岐を使う**こと。
4. `ui.js` の `ROADMAP` に該当項目が無ければ追加する。
5. `src/changelog.js` の先頭の版に変更内容を書く（新しい版を始めるときは先頭に要素を足す）。
6. `python tools/check.py` → スクリーンショットを確認。

## フレームワークの要点（core.js）

- **Frame uniform**（`@group(0)`、`F`）：`viewProj, view, proj, invProj, invViewProj, prevViewProj, lightVP[6], camPos, lightDir(xyz=光へ向かう方向, w=強度), lightColor, res(w,h,1/w,1/h), misc(time, split_px, modeL, modeR), p0, p1, p2, dbg, splits, jitter`。JS側の `Demo.frameArray()` とレイアウトが一致している。変更するときは両方を直す。
- **Obj uniform**（`@group(1)`、`O`、dynamic offset 256）：`model, nmat（逆転置）, color, params`。`d.obj(mesh, {pos, rot, scale, color, params, shadow})` で追加し、動かすときは値を変えてから `d.writeObj(i)`。
- **パイプライン**：`meshPipe({code, fs, vs, targets, extra, cull, samples, blend})`。頂点は pos3 / nrm3 / uv2。追加のバインドグループは `@group(2)`。`fsPipe({code, fs, targets, extra})` はフルスクリーン三角形で、追加のバインドグループは `@group(1)`。
- **バインドグループ**：`BGL(['t','td','tda','s','sc','u'])` / `BG(layout, [texture|view|sampler|buffer])`。
- **WGSL共通関数**（PRELUDE）：`hash12/13, vnoise, fbm, toSRGB, aces, sky, skyAmb, basis, D_GGX, G_Smith, F_Schlick, pbrDirect, envApprox, viewPosFromDepth, worldPosFromDepth, projUV, viewToWorldDir, poisson(i)`。
- **シャドウ**：`makeShadow(size, layers)`、`lightMatrix(dir, center, radius, snapRes)`、`renderShadow(enc, d, sm, layer)`（`d.lightVP[layer]` を使う）。`demos/030_fx_gi.js` の `SHADOW_FN()` が3×3 PCFのWGSL。
- **メッシュ**：`ME.ground(size, uvScale) / sphere / torus / thinTorus / box / cyl / rock(seed)`。新しい形状は `Mesh.*` で生成し、`gpuMesh(name, fn)` でキャッシュする。
- **テクスチャ**：`getBrickTex()`（rgb=アルベド、a=高さ、ミップ付き）。サンプラは `S.lin`（クランプ）、`S.rep`（リピート＋異方性）、`S.cmp`（比較）。
- **時間方向の手法**：`d.histValid` を見て履歴をリセットする（`antialiasing` と `ssgi` が実例）。`d.frameNo` はフレーム番号。
- 出力は、各デモの最終パスで `toSRGB(aces(c))` か `toSRGB(c)` を通し、キャンバス（bgra8unorm）に書く。

## 文章のルール

- 解説（desc）：日本語、2段落以内。何をしているか → 左右のどこを見ると違いがわかるか → 実務上の注意点（コスト、アーティファクト）。
- 略語は初出で `略語(Full Name)`。例：`SSAO(Screen-Space Ambient Occlusion)`。
- prompt bit：英語1文。手法名＋具体的なパラメータや手順（例：`GGX NDF, Smith-Schlick geometry, F0=mix(0.04, albedo, metallic)`）。
- 見た目：背景は暗色。初期状態の左右比較で違いがひと目でわかるように、シーン、カメラ、デフォルト値を調整する。

## 版

- `src/changelog.js` の先頭が現在の版。その版で追加したデモには `added: '<版>'` を付ける。NEWバッジは2つ目以降の版から表示される。
- claude.ai上の公開ページは、Claudeが `main` をビルドして更新する。GitHub Pagesは `pages.yml` が自動で更新する。
