"""ビルド → ヘッドレスChrome（SwiftShaderのWebGPU）で全デモを描画 → shots/ にPNGと一覧画像を保存。
WGSLのコンパイルエラー・GPU検証エラー・JS例外が1つでもあれば終了コード1。
使い方: python tools/check.py [demo-id,demo-id,...] [--frames N] [--chrome PATH]
必要: pip install playwright pillow / Google Chrome（または playwright install chromium）"""
import argparse, asyncio, functools, http.server, pathlib, shutil, subprocess, sys, threading
root = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('ids', nargs='?', default='')
ap.add_argument('--frames', type=int, default=4)
ap.add_argument('--chrome', default=shutil.which('google-chrome') or shutil.which('chrome') or '')
a = ap.parse_args()
subprocess.run([sys.executable, str(root / 'tools' / 'build.py')], check=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
H = functools.partial(Quiet, directory=str(root / 'dist'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/index.html'
shots = root / 'shots'; shots.mkdir(exist_ok=True)
ARGS = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--no-sandbox']

async def main():
    from playwright.async_api import async_playwright
    bad = []
    async with async_playwright() as p:
        kw = {'executable_path': a.chrome} if a.chrome else {}
        b = await p.chromium.launch(args=ARGS, **kw)
        pg = await b.new_page(viewport={'width': 1100, 'height': 900})
        def on_console(m):
            t = m.text
            if m.type == 'error' and '404' not in t: bad.append(t)
        pg.on('console', on_console)
        pg.on('pageerror', lambda e: bad.append(f'pageerror: {e}'))
        await pg.add_init_script('window.__freeze = true')
        await pg.goto(url)
        await pg.wait_for_function('window.__ready === true || document.body.classList.contains("nogpu")', timeout=90000)
        if await pg.evaluate('document.body.classList.contains("nogpu")'):
            print('WebGPU adapter not available in this browser'); return 2
        ids = a.ids.split(',') if a.ids else await pg.evaluate('window.__demos.map(d => d.def.id)')
        allids = await pg.evaluate('[...document.querySelectorAll(".card")].map(c => c.id)')
        broken = await pg.evaluate('[...document.querySelectorAll(".card.bad")].map(c => c.id)')
        for i in broken: bad.append(f'{i}: setup failed')
        for i in ids:
            el = await pg.query_selector(f'#{i} .stage')
            if not el: bad.append(f'{i}: not found'); continue
            await el.scroll_into_view_if_needed()
            r = await pg.evaluate(f"window.__renderOne('{i}', {a.frames})")
            await pg.wait_for_timeout(120)
            await el.screenshot(path=str(shots / f'{i}.png'))
            print(f'{i:20s} {r}')
        await pg.wait_for_timeout(300)
        await b.close()
    try:
        from PIL import Image
        files = [shots / f'{i}.png' for i in ids if (shots / f'{i}.png').exists()]
        cols, w, h = 3, 480, 270
        sheet = Image.new('RGB', (cols * w, ((len(files) + cols - 1) // cols) * h), (20, 20, 24))
        for k, f in enumerate(files): sheet.paste(Image.open(f).convert('RGB').resize((w, h)), ((k % cols) * w, (k // cols) * h))
        sheet.save(shots / '_contact_sheet.png'); print(f'contact sheet: shots/_contact_sheet.png ({len(files)} demos / {len(allids)} cards)')
    except ImportError:
        pass
    for x in bad: print('ERROR', x)
    return 1 if bad else 0

sys.exit(asyncio.run(main()))
