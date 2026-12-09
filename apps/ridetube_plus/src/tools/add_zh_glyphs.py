#!/usr/bin/env python3
# Added 2026-12-09 in a local fork of RideTube (Music): README.md, This fork.
# python3 tools/add_zh_glyphs.py .   (needs Pillow and kit/tools/.font-cache/NotoSansSC.ttf, never committed)
# Add the zh-CN catalog's missing characters to the fork's ridetube-zh-CN.json. The atlas's existing glyphs stay byte for
# byte (this Pillow rounds advances differently from the one that baked them, so a full rebake would move every glyph):
# the new ones are drawn with upstream idrive7-apps kit/tools/bake_cjk.py's font and axis (Noto Sans SC, wght 500, its
# pinned SHA-256) and packed in new rows under the old atlas.
import base64, hashlib, importlib.util, json, sys, zlib
from pathlib import Path
from PIL import Image
ROOT = Path(sys.argv[1]); HERE = ROOT / 'kit/tools'
font = HERE / '.font-cache' / 'NotoSansSC.ttf'
assert hashlib.sha256(font.read_bytes()).hexdigest() == 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da'
spec = importlib.util.spec_from_file_location('bake_fonts', HERE / 'bake_fonts.py'); baker = importlib.util.module_from_spec(spec); spec.loader.exec_module(baker)
baker.FONTDIR = str(font.parent)
out = ROOT / 'kit/localization/fonts/ridetube-zh-CN.json'
data = json.loads(out.read_text(encoding='utf-8')); old = data['sizes'][0]
words = json.loads((ROOT / 'kit/runtime/locales/zh-CN.json').read_text(encoding='utf-8'))
need = sorted(set(c for c in ''.join(words.values()) if ord(c) > 0x2e7f and str(ord(c)) not in old['glyphs']))
print('missing', ''.join(need))
if not need: raise SystemExit(0)
new = baker.bake(font.name, (500,), old['size'], ''.join(need))
W, H0 = old['atlasW'], old['atlasH']
assert new['atlasW'] == W
na = Image.frombytes('L', (W, new['atlasH']), zlib.decompress(base64.b64decode(new['alpha'])))
oa = Image.frombytes('L', (W, H0), zlib.decompress(base64.b64decode(old['alpha'])))
H = H0 + new['atlasH']
assert H <= 2048, H
atlas = Image.new('L', (W, H), 0); atlas.paste(oa, (0, 0)); atlas.paste(na, (0, H0))
glyphs = dict(old['glyphs'])
for code, g in new['glyphs'].items():
    glyphs[str(code)] = [g[0], g[1] + H0 if g[3] else 0] + g[2:]
sz = dict(old, atlasH=H, alpha=base64.b64encode(zlib.compress(atlas.tobytes(), 9)).decode(), glyphs=glyphs)
# the old glyphs: the same metrics and pixels
A = atlas.tobytes()
for c, g in old['glyphs'].items():
    assert glyphs[c] == g
    x, y, w, h = g[:4]
    for r in range(h): assert A[(y + r) * W + x:(y + r) * W + x + w] == oa.tobytes()[(y + r) * W + x:(y + r) * W + x + w]
cache_key = hashlib.sha256(json.dumps(sz, separators=(',', ':')).encode()).hexdigest()[:16]
out.write_text(json.dumps({'family': 'cjk', 'source': data['source'], 'cacheKey': cache_key, 'sizes': [sz]}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print('written: %d glyphs (was %d), %dx%d, cacheKey %s' % (len(glyphs), len(old['glyphs']), W, H, cache_key))
