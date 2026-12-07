#!/bin/bash
# Render, finish, encode and poster every shot (or the shots given as arguments).
# Needs ROOM_WORK set and room.blend already built. Frames are resumable: rerun to continue.
set -e
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.0/blender.exe}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${ROOM_OUT:-$HERE/../../../public/cutscenes/room}"
SAMPLES="${SAMPLES:-64}"
mkdir -p "$OUT"
SHOTS="${@:-phone drip wide desk clock floor window bed}"
for s in $SHOTS; do
  echo "== $s render $(date +%T)"
  # a killed render leaves empty placeholder frames behind; drop them so they get rendered again
  find "$ROOM_WORK/frames/$s" -size 0 -name '*.png' -delete 2>/dev/null || true
  "$B" --background --python "$HERE/shot.py" -- "$s" anim "$SAMPLES" > "$ROOM_WORK/log_$s.txt" 2>&1
  echo "== $s post $(date +%T)"
  rm -rf "$ROOM_WORK/post/$s"
  python "$HERE/post.py" "$ROOM_WORK/frames/$s" "$ROOM_WORK/post/$s"
  echo "== $s encode $(date +%T)"
  "$B" --background --factory-startup --python "$HERE/encode.py" -- "$ROOM_WORK/post/$s" "$OUT/$s.mp4" "${CRF:-HIGH}" > "$ROOM_WORK/enc_$s.txt" 2>&1
  python - "$ROOM_WORK/post/$s" "$OUT/$s.jpg" <<'EOF'
import sys, glob
from PIL import Image
f = sorted(glob.glob(sys.argv[1] + '/*.png'))
Image.open(f[int(len(f) * 0.6)]).convert('RGB').save(sys.argv[2], quality=90)
EOF
  ls -la "$OUT/$s.mp4"
done
echo "== all done $(date +%T)"
