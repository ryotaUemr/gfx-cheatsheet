"""src/ を連結して dist/index.html を作る。順序: core.js → changelog.js → demos/*.js（ファイル名順）→ ui.js"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
src = root / 'src'
parts = [src / 'core.js', src / 'changelog.js', *sorted((src / 'demos').glob('*.js')), src / 'ui.js']
js = '\n'.join(f'// ---- {p.relative_to(root)} ----\n' + p.read_text(encoding='utf-8') for p in parts)
html = (src / 'template.html').read_text(encoding='utf-8').replace('/*__JS__*/', js)
out = root / 'dist' / 'index.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'built {out.relative_to(root)} ({len(html):,} bytes, {len(parts) - 3} demo files)')
