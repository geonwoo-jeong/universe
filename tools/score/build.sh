#!/bin/bash
# The whole score in one go: ./build.sh [cues.json]      (after a re-timed camera first: node cues.mjs [path/to/journey.js])
# Needs python with numpy, scipy, numba (PY=...), ffmpeg, about 500 MB of disk; roughly five minutes on eight cores.
# BALANCE=0 keeps the faders as they are and skips the second render.
set -euo pipefail; cd "$(dirname "$0")"
PY=${PY:-../py/v/bin/python}; CUES=${1:-cues.json}; [ "$CUES" -ef cues.json ] || cp "$CUES" cues.json
# the .wav files stay; the next build overwrites them
$PY compose.py cues.json film.wav void.wav
if [ "${BALANCE:-1}" != 0 ]; then $PY balance.py film.wav; $PY compose.py cues.json film.wav -; fi
$PY analyse.py film.wav film.png
ffmpeg -y -hide_banner -loglevel error -i film.wav -c:a libmp3lame -b:a 192k -map_metadata -1 score.mp3
ffmpeg -y -hide_banner -loglevel error -i void.wav -c:a libmp3lame -b:a 128k -map_metadata -1 void.mp3
echo '--- the mix'; $PY check.py film.wav | tee check.log && ok=1 || ok=0
echo '--- the mp3, decoded again'; ffmpeg -y -hide_banner -loglevel error -i score.mp3 -c:a pcm_s16le back.wav; $PY check.py back.wav score.mp3 > check_mp3.log && ok2=1 || ok2=0; grep -E 'LATE|pulsar|dBFS|LUFS|OK|PROBLEMS' check_mp3.log
ls -l score.mp3 void.mp3; [ $ok$ok2 = 11 ] && echo BUILD OK || { echo BUILD HAS PROBLEMS; exit 1; }
