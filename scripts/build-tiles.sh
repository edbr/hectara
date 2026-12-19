#!/bin/bash
set -euo pipefail
layer=${1:?states, municipalities or saopaulo}
input=${2:?IBGE zip or GeoSampa directory}
case "$layer" in
  states) zoom=(-Z0 -z6); directory=public/tiles ;;
  municipalities) zoom=(-Z6 -z10); directory=public/tiles ;;
  saopaulo) zoom=(-Z14 -z16 -d14 -D12 --no-tiny-polygon-reduction); directory=local-tiles ;;
  *) echo "Unsupported layer" >&2; exit 1 ;;
esac
mkdir -p "$directory"
work=$(mktemp -d "$directory/.build-XXXXXX")
uv run --no-project --python 3.12 --with 'numpy>=2' --with shapely --with pyshp --with pyproj python scripts/to-lines.py "$layer" "$input" |
  tippecanoe -q -P -pf -pk -l "$layer" "${zoom[@]}" -o "$work/$layer.pmtiles"
pmtiles verify "$work/$layer.pmtiles"
mv "$work/$layer.pmtiles" "$directory/"
rmdir "$work"
