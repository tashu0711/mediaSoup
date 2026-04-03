#!/usr/bin/env bash
# extractFrames.sh — Extract JPEG frames from videos A, B, C using FFmpeg
# Run from project root: bash scripts/extractFrames.sh
#
# Output: frames/A/frame0001.jpg, frames/B/frame0001.jpg, frames/C/frame0001.jpg
# FPS: 30 (matches loopEngine DEFAULT_FPS)

set -e

VIDEOS_DIR="./videos"
FRAMES_DIR="./frames"
FPS=30

for VIDEO_NAME in A B C; do
  INPUT="$VIDEOS_DIR/${VIDEO_NAME}.mp4"
  OUTPUT_DIR="$FRAMES_DIR/${VIDEO_NAME}"

  if [ ! -f "$INPUT" ]; then
    echo "[SKIP] $INPUT not found — place your video files in $VIDEOS_DIR/"
    continue
  fi

  echo "[extractFrames] Processing $INPUT → $OUTPUT_DIR at ${FPS}fps..."
  mkdir -p "$OUTPUT_DIR"

  ffmpeg -i "$INPUT" \
    -vf "fps=${FPS},scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2" \
    -q:v 3 \
    "$OUTPUT_DIR/frame%04d.jpg" \
    -y -loglevel warning

  COUNT=$(ls "$OUTPUT_DIR" | wc -l)
  echo "[extractFrames] Done — $COUNT frames extracted for video $VIDEO_NAME"
done

echo ""
echo "All done! Frames are in $FRAMES_DIR/"
echo "Now start the backend: cd backend && npm start"
