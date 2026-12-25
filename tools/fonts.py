"""Cuts Noto Sans KR, JP and SC (variable, SIL OFL) down to the letters the film uses: from 10 to 18 MB each to a tenth of a megabyte.
Run it again whenever a sentence in src/lang changes; it also says which English sentences a language lacks.
    python3 tools/fonts.py folder-with-NotoSansKR/JP/SC.ttf        needs: pip install fonttools brotli"""
import io, re, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
ROOT = Path(__file__).resolve().parent.parent; SRC = Path(sys.argv[1]); OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'assets'; LANG = Path(sys.argv[3]) if len(sys.argv) > 3 else ROOT / 'src/lang'
def cut(font, text, out, axis=(300, 500)):
    f = TTFont(SRC / font); o = subset.Options(); o.layout_features = ['kern', 'palt', 'locl', 'ccmp']; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(text=text); s.subset(f); b = io.BytesIO(); f.save(b); b.seek(0); f = instantiateVariableFont(TTFont(b), {'wght': axis}); f.flavor = 'woff2'; f.save(out); have = set(f.getBestCmap()); lack = {c for c in text if ord(c) > 0x2e7f and ord(c) not in have}
    print(f'{out.name}: {len(have)} letters, {out.stat().st_size / 1024:.0f} KB' + (f', MISSING {"".join(sorted(lack))}' if lack else ''))
text = {}
for code, font in (('ko', 'KR'), ('ja', 'JP'), ('zh', 'SC')):
    t = (LANG / f'{code}.js').read_text(); text[code] = t; cut(f'NotoSans{font}.ttf', ''.join(sorted({c for c in t if ord(c) > 0x7e and c != '\u200b'})), OUT / f'noto-{font.lower()}.woff2')
cut('NotoSansKR.ttf', '한국어', OUT / 'names-kr.woff2', (400, 500)); cut('NotoSansJP.ttf', '日本語中文', OUT / 'names-jp.woff2', (400, 500))
keys = {c: re.findall(r"(?:^|, )\s*'((?:[^'\\]|\\.)*)': '", t, re.M) for c, t in text.items()}
for a in keys:
    for b in keys:
        if d := set(keys[a]) - set(keys[b]): print(f'in {a} but not in {b}:', d)
    if len(keys[a]) != len(set(keys[a])): print(a, 'has a sentence twice:', {k for k in keys[a] if keys[a].count(k) > 1})
