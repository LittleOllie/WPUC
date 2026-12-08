#!/usr/bin/env bash
# One-time: remove bottom-right Grok mark from hero MP4s (requires ffmpeg).
# Usage: ./scripts/strip-grok-watermark-hero-videos.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMG="$ROOT/site/src/assets/images"
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Install ffmpeg first (e.g. brew install ffmpeg), then re-run this script."
  exit 1
fi
for name in dad-flex ollie-flex; do
  in="$IMG/${name}.mp4"
  out="$IMG/${name}.clean.mp4"
  # Tune w/h/x/y after: ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$in"
  read -r W H < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$in")
  # Bottom-right logo ~14% width × 12% height (adjust if needed)
  dw=$((W * 14 / 100))
  dh=$((H * 12 / 100))
  x=$((W - dw - W * 2 / 100))
  y=$((H - dh - H * 2 / 100))
  ffmpeg -y -i "$in" -vf "delogo=x=${x}:y=${y}:w=${dw}:h=${dh}:show=0" -c:a copy "$out"
  mv "$out" "$in"
  echo "Cleaned $in (delogo ${dw}x${dh} at ${x},${y})"
done