#!/bin/bash
# The whole soundtrack in one go: ./build.sh        (after a re-timed camera first: node cues.mjs, and node seen.mjs PORT seen.json for the motion of the picture)
# Needs python with numpy, scipy, numba (PY=...), ffmpeg, 8 GB of memory and about 8 GB of disk; two minutes on ten cores once the recordings are there.
set -euo pipefail; cd "$(dirname "$0")"; PY=${PY:-python3}; mkdir -p lib out
if [ ! -f index_sf.json ]; then $PY sounds.py; [ -f lib/MuseScore_General.sf2 ] || { echo 'lib/MuseScore_General.sf2 is missing, see sounds.py'; exit 1; }; $PY lib.py; $PY octave.py; $PY sf2.py; $PY speak.py; fi
$PY clash.py; $PY render.py music; $PY render.py sfx; [ -f fxgain.json ] || { $PY mix.py out/film.wav; $PY -c 'import masked; masked.solve()'; }; $PY mix.py out/film.wav; $PY void.py out/void.wav
ffmpeg -y -hide_banner -loglevel error -i out/film.wav -c:a libmp3lame -b:a 192k -map_metadata -1 score.mp3
ffmpeg -y -hide_banner -loglevel error -i out/void.wav -c:a libmp3lame -b:a 128k -map_metadata -1 void.mp3
ffmpeg -y -hide_banner -loglevel error -i score.mp3 -c:a pcm_s16le out/back.wav; $PY check.py out/back.wav
echo 'copy score.mp3 and void.mp3 into assets/'
