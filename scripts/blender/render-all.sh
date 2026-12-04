#!/usr/bin/env bash
# Re-runs the whole V5 offline pipeline: export, AO bakes, stills, clips, environment maps, encode.
#
#   BLENDER_PY=/path/to/python-with-bpy scripts/blender/render-all.sh [stage ...]
#
# Stages (default: all, in this order): export ao stills clips env sheets
# Environment:
#   BLENDER_PY      Python with the bpy module (Blender 5.1 tested). Required.
#   WORK            scratch folder for the dump, PNG frames and checks (default: $TMPDIR/portfolio-v5)
#   SCALE           resolution scale, 1 = 2400x1350 / 1080x1350 stills and 1280x720 clips (default 1)
#   STILL_SAMPLES   Cycles samples for stills (default 256, adaptive, OIDN)
#   CLIP_SAMPLES    Cycles samples per clip frame (default 24, adaptive, OIDN)
#   STILLS, CLIPS, AO   space-separated exhibit lists (dump names; wing-report is published as "wing")
#   THREADS         Cycles CPU threads (default 2, so the machine stays usable)
#   SHEETS_DIR      where the contact sheets go (default: $WORK/sheets)
# Renders run under nice -n 10 with THREADS threads; finished clip frames are skipped, so a stopped run resumes.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PY="${BLENDER_PY:?set BLENDER_PY to a Python that can import bpy}"
WORK="${WORK:-${TMPDIR:-/tmp}/portfolio-v5}"
SCALE="${SCALE:-1}"
STILL_SAMPLES="${STILL_SAMPLES:-256}"
CLIP_SAMPLES="${CLIP_SAMPLES:-24}"
STILLS="${STILLS:-car engine wing-report arm gripper building}"
CLIPS="${CLIPS:-car engine wing-report arm gripper building}"
AO="${AO:-wing-report wing car gearbox engine arm gripper building building-basement}"
SHEETS_DIR="${SHEETS_DIR:-$WORK/sheets}"
STAGES="${*:-export ao stills clips env sheets}"
R="$ROOT/scripts/blender/render_exhibit.py"
pub() { if [ "$1" = wing-report ]; then echo wing; else echo "$1"; fi; }
run() { nice -n 10 "$PY" "$R" --dump "$WORK/dump" --threads "${THREADS:-2}" "$@" 2>&1 | grep -E '^\[|Error|Traceback|assert' || true; }
has() { case " $STAGES " in *" $1 "*) return 0;; *) return 1;; esac; }
mkdir -p "$WORK"
log() { echo "[$(date +%H:%M:%S)] $*"; }

if has export; then log export; node "$ROOT/scripts/export-exhibits.mjs" --out "$WORK/dump"; fi

if has ao; then
  for e in $AO; do
    log "ao $e"
    run --exhibit "$e" --mode ao --out "$ROOT/public/models/v5"
    run --exhibit "$e" --mode aoview --ao-dir "$ROOT/public/models/v5" --out "$WORK/ao-check"
  done
  node "$ROOT/scripts/export-exhibits.mjs" --verify-ao "$ROOT/public/models/v5"
fi

if has stills; then
  for e in $STILLS; do
    log "still $e"
    run --exhibit "$e" --mode still --scale "$SCALE" --samples "$STILL_SAMPLES" --out "$WORK/stills"
    node "$ROOT/scripts/blender/encode.mjs" stills "$WORK/stills" "$(pub "$e")" "$e"
  done
fi

if has clips; then
  for e in $CLIPS; do
    log "clip $e"
    run --exhibit "$e" --mode clip --scale "$SCALE" --samples "$CLIP_SAMPLES" --out "$WORK/frames/$e"
    node "$ROOT/scripts/blender/encode.mjs" clip "$WORK/frames/$e" "$(pub "$e")" "$e"
  done
fi

if has env; then
  for m in graphite bone; do
    log "env $m"
    nice -n 10 "$PY" "$R" --mode env --mood "$m" --env-size 2048 --out "$ROOT/public/media/v5/env" 2>&1 | grep -E '^\[|Error|Traceback' || true
  done
fi

if has sheets; then
  log sheets
  D="$ROOT/public/media/v5/renders"
  node "$ROOT/scripts/blender/encode.mjs" sheet "$SHEETS_DIR/contact-sheet-desktop.jpg" $(for e in $STILLS; do echo "$D/$(pub "$e")-d.webp"; done)
  node "$ROOT/scripts/blender/encode.mjs" sheet "$SHEETS_DIR/contact-sheet-mobile.jpg" $(for e in $STILLS; do echo "$D/$(pub "$e")-m.webp"; done)
fi
log done
