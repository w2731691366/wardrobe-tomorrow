#!/usr/bin/env python3
"""Build the offline single-file HTML and the PWA ZIP for wardrobe-pwa."""
import os, base64, zipfile, re

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = '/sdcard/Download/DSH-Go'
os.makedirs(OUT, exist_ok=True)

html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
css = open(os.path.join(ROOT, 'styles.css'), encoding='utf-8').read()
js = open(os.path.join(ROOT, 'app.js'), encoding='utf-8').read()

# Inline CSS
html = re.sub(r'<link[^>]*href=["\']styles\.css["\'][^>]*>',
              lambda m: '<style>\n' + css + '\n</style>', html)
# Inline JS (app.js is the only script)
html = re.sub(r'<script[^>]*src=["\']app\.js["\'][^>]*></script>',
              lambda m: '<script>\n' + js + '\n</script>', html)
# Inline icons as data URIs
for icon in ['icon-180.png', 'icon-192.png', 'icon-512.png']:
    p = os.path.join(ROOT, icon)
    b64 = base64.b64encode(open(p, 'rb').read()).decode()
    html = html.replace(icon, 'data:image/png;base64,' + b64)

# Remove PWA-only tags from the offline copy (service worker + manifest)
html = re.sub(r'<link[^>]*manifest[^>]*>', '', html)

offline_path = os.path.join(OUT, '电子衣橱-明日穿搭-离线版.html')
open(offline_path, 'w', encoding='utf-8').write(html)
print('offline html:', len(html), 'bytes ->', offline_path)

# Update README to reflect Open-Meteo
readme = open(os.path.join(ROOT, 'README-明日穿搭.md'), encoding='utf-8').read()
readme = readme.replace('和风天气', 'Open-Meteo').replace('QWeather', 'Open-Meteo')
readme = re.sub(r'(?m)^.*[Kk]ey.*$', '', readme)
readme += '\n\n## 天气\n\n使用 Open-Meteo 免费天气服务（免注册、免 Key），同时支持今日天气与明日预报（daily[1]）。\n'
open(os.path.join(ROOT, 'README-明日穿搭.md'), 'w', encoding='utf-8').write(readme)

# ZIP the PWA source
zip_path = os.path.join(OUT, 'wardrobe-pwa-明日穿搭.zip')
files = ['app.js', 'index.html', 'styles.css', 'manifest.webmanifest',
         'sw.js', 'icon-180.png', 'icon-192.png', 'icon-512.png',
         'README-明日穿搭.md']
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(os.path.join(ROOT, f), f)
print('zip:', os.path.getsize(zip_path), 'bytes ->', zip_path)
