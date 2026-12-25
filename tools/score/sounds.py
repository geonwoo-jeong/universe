"""Fetches the recorded instruments (3 GB) into lib/: 2,015 files of VSCO 2 CE and VCSL, Versilian Studios, CC0. The choir, MuseScore_General.sf2 (MIT), goes into lib/ by hand: https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/"""
import os, urllib.request, urllib.parse; from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
def get(p):
    out = f'{HERE}/lib/{p}'; lib, rest = p.split('/', 1)
    if os.path.exists(out): return 0
    os.makedirs(os.path.dirname(out), exist_ok=True); urllib.request.urlretrieve(f'https://raw.githubusercontent.com/sgossner/{lib}/master/{urllib.parse.quote(rest)}', out + '.part'); os.replace(out + '.part', out); return 1
with ThreadPoolExecutor(12) as ex: print(sum(ex.map(get, open(HERE + '/samples.txt').read().splitlines())), 'files fetched')
