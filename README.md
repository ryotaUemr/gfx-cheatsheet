# Graphics Cheat Sheet

ゲームグラフィックスの用語を、**WebGPUの実シェーダーで動くデモ**で覚えるチートシート。
各項目は、左右比較できるライブデモ、日本語の解説、AIにそのまま貼れる英語のプロンプト用1行を持つ。

- 現在：v0.1（15デモ / ロードマップ89項目中34項目をカバー）
- 動作環境：WebGPU対応ブラウザ（Chrome / Edge 113以降、Safari 26以降）

## 使い方（開発）

```bash
pip install -r requirements.txt
python tools/build.py              # dist/index.html を生成
python -m http.server -d dist      # http://localhost:8000 で確認（file:// では WebGPU は動かない）
python tools/check.py              # 全デモをヘッドレスChromeで描画し shots/ に保存。エラーで exit 1
python tools/check.py ssgi,ao      # 指定デモのみ
```

構成とデモの追加手順は [AGENTS.md](AGENTS.md) を参照。

## 公開

- `main` への push で GitHub Pages に自動デプロイ（Settings → Pages → Source を「GitHub Actions」にしておく）。
- PRごとに `check` ワークフローが全デモを描画し、スクリーンショットを artifact「shots」に保存する。
