#!/bin/bash
# Altitude film build: gameplay capture -> timings -> picture -> score + effects -> mix -> captions.
#   ./build.sh capture           record real gameplay from the local build (needs `npm run build && npm run preview` on :4317)
#   ./build.sh draft [workers]   1080p30, no voice: estimated timings -> out/altitude-draft-1080p.mp4
#   ./build.sh voice [workers]   1080p30 with the ElevenLabs voice (PAID API, tts11.py) -> out/altitude-demo-1080p.mp4
# Needs: node + Playwright, Chrome, ffmpeg, numpy (~/.demo-video-tts/.venv). Only `voice` calls a paid API.
# Fonts in assets/fonts: Hedvig Letters Serif and Inter, both SIL OFL 1.1. Score and effects are synthesised (audio.py).
set -e
cd "$(dirname "$0")"
PY=~/.demo-video-tts/.venv/bin/python
MODE=${1:-draft}; WK=${2:-4}
[ -e node_modules ] || ln -s ../node_modules node_modules
if [ "$MODE" = capture ]; then
  rm -rf clips/run clips/board
  node capture/capture-game.mjs run http://localhost:4317/ run
  node capture/capture-game.mjs board http://localhost:4317/ board
  exit 0
fi
python3 make_narration.py
python3 prep.py
if [ "$MODE" = draft ]; then
  rm -f vo/*.wav
  python3 estimate_vo.py
else
  $PY tts11.py              # PAID: ElevenLabs. Cached per line in vo11/lines.
  $PY whisper_check.py
fi
mkdir -p out
node -e "
const { chromium } = require('@playwright/test'); const fs = require('fs'); const path = require('path');
(async () => { const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('file://' + path.resolve('film.html')); await p.evaluate(() => window.READY);
for (const [k, f] of [['TIMELINE','timeline'],['EVENTS','events'],['DIEGETIC','diegetic']]) fs.writeFileSync('out/'+f+'.json', JSON.stringify(await p.evaluate((k) => window[k], k), null, 1));
await b.close(); })();"
$PY audio.py
node render4k.mjs "$WK" 1
python3 mix.py out/video-1080p.mp4 "out/altitude-$([ "$MODE" = draft ] && echo draft || echo demo)-1080p.mp4"
python3 srt.py
echo BUILD-DONE
