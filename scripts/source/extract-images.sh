#!/usr/bin/env bash
# Extracts the embedded images from the four project reports with pdfimages (poppler-utils).
# Usage: scripts/source/extract-images.sh <folder-with-report-PDFs> <images_root>
# The PDFs are only read. Matching is by file name, as the reports were uploaded.
set -euo pipefail
SRC="${1:?folder with the report PDFs}"; OUT="${2:?output folder}"
command -v pdfimages >/dev/null || { echo "pdfimages not found: install poppler-utils (brew install poppler, apt install poppler-utils)"; exit 1; }
declare -A MAP=( [uav]="*Research_Proposal_Report*.pdf" [rc]="*MACHINE_DESIGN_REPORT*.pdf" [grip]="*Adaptive_Grippers*.pdf" [eng]="*Air_Compressed_Engine*.pdf" )
for k in "${!MAP[@]}"; do
  f=$(find "$SRC" -maxdepth 1 -iname "${MAP[$k]}" | head -1)
  if [ -z "$f" ]; then echo "skip $k: no file matching ${MAP[$k]}"; continue; fi
  mkdir -p "$OUT/$k"; pdfimages -p -png "$f" "$OUT/$k/i"; echo "$k: $(ls "$OUT/$k" | wc -l) images from $(basename "$f")"
done
