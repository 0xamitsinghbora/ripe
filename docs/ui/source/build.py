import sys, subprocess, glob, pathlib
here = pathlib.Path(__file__).parent
name, title, intro = sys.argv[1], sys.argv[2], sys.argv[3]
css = (here / 'kit.css').read_text(encoding='utf-8')
kit = (here / 'kit.js').read_text(encoding='utf-8')
sec = (here / f'{name}.js').read_text(encoding='utf-8')
html = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>{css}</style></head><body><div class="head"><h1>{title}</h1><p>{intro}</p></div><div class="grid" id="g"></div>
<script>{{
{kit}
{sec}
document.getElementById('g').innerHTML = screens.map((x,i) => `<div><p class="cap"><i>${{String(i+1).padStart(2,'0')}}</i>${{x.t}}</p><div class="phone">${{x.html}}</div><div class="why">${{x.why}}</div></div>`).join('');
document.title = screens.length + '';
}}</script></body></html>'''
out = here / f'{name}.html'
out.write_text(html, encoding='utf-8', newline='\n')
n = sec.count('\nS(') + (1 if sec.startswith('S(') else 0)
rows = -(-n // 5)
EXTRA = int(sys.argv[4]) if len(sys.argv) > 4 else 110
H = 200 + rows * (60 + 844 + EXTRA) + 40
W = 40 + 5 * 390 + 4 * 40 + 40
sh = glob.glob(r'C:/Users/rog/AppData/Local/ms-playwright/chromium_headless_shell-1259/*/chrome-headless-shell.exe')[0]
png = here / f'{name}.png'
subprocess.run([sh, f'--screenshot={png}', f'--window-size={W},{H}', '--virtual-time-budget=8000', '--hide-scrollbars', out.as_uri()], capture_output=True)
print(name, n, 'screens', W, 'x', H)
