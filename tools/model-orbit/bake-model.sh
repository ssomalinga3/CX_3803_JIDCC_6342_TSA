#!/usr/bin/env bash
# Bake a 3D model shown in the mobile feature sheet: boilerhouse or springhouse.
#
#   tools/model-orbit/bake-model.sh boilerhouse                      # full quality, Metal GPU
#   SCALE=0.25 SAMPLES=64 tools/model-orbit/bake-model.sh springhouse  # quick preview
#   BAKE_GROUPS=jacket tools/model-orbit/bake-model.sh boilerhouse   # rebake one group, reuse the rest
#   DEVICE=CPU tools/model-orbit/bake-model.sh boilerhouse           # CPU (much slower)
#   AO_STRENGTH=0.7 ...                                              # deeper contact shadows (0 = none)
#
# Each step runs in a fresh Blender process: baking several groups in one
# session can crash Blender. Override BLENDER if Blender 5.3 is not in
# /Applications. The first GPU run compiles Cycles kernels for a few minutes.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
data="${DATA_ROOT:-$root/data}" # override to bake from another checkout's captures
blender="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
model="${1:-}"
# The source .blend files are kept locally with the RTAB-Map captures (not committed).
# Group keys come from the collection names in bake_model.py's GROUPS.
case "$model" in
  boilerhouse)
    source_blend="$data/rtab-map/boiler/cascade-springs-boiler.blend"
    hide="Backdrop"
    all_groups=(jacket firebox services equipment cutaway) ;;
  springhouse)
    source_blend="$data/rtab-map/springhouse/cascade-springs-springhouse-water-loop.blend"
    # Every light enabled for rendering is baked, as in an F12 render (the
    # viewport may hide some). For a moodier look without the three large
    # presentation lights:
    #   LIGHTS_OFF="Soft afternoon key,Open sky fill,Soft canopy rim"
    lights_off="${LIGHTS_OFF-}"
    hide="Matte ground • presentation only${lights_off:+,$lights_off}"
    # The animated water is exported separately as morph targets; the light
    # bake leaves it out. Keys per second for each water mesh (by name):
    water="Spring water · animated"
    water_rates="pool=1,basin=2,outlet=4,throat=4,beads=6"
    # The file's scene camera is a close-up of the water; use the full view.
    camera="Springhouse · three-quarter preview"
    poster_aspect=1.25 # the file renders square for the water close-up
    all_groups=(building roof walls steps terrain) ;;
  *)
    echo "Usage: $0 boilerhouse|springhouse" >&2
    exit 2 ;;
esac
script="$root/tools/model-orbit/bake_model.py"
out="$root/mobile/assets/models"
parts="$root/.work/$model-bake" # ignored by git; kept for partial rebakes
# Not GROUPS: that is a built-in shell variable.
read -r -a groups <<<"${BAKE_GROUPS:-${all_groups[*]}}"
settings=(--samples "${SAMPLES:-256}" --size-scale "${SCALE:-1}" --device "${DEVICE:-GPU}"
  --ao-strength "${AO_STRENGTH:-0.5}" --gloss-strength "${GLOSS_STRENGTH:-0.2}"
  --copy-inset "${COPY_INSET:-0}" --hide "$hide" --hide-collections "${water:-}")
mkdir -p "$parts"

started=$SECONDS
step=0
total=$((${#groups[@]} + 2))
if [[ -n ${water:-} ]]; then total=$((total + 1)); fi
clock() { printf '%d:%02d:%02d' $(($1 / 3600)) $(($1 % 3600 / 60)) $(($1 % 60)); }
# Blender prints nothing while a bake runs, so after HEARTBEAT seconds of
# silence (default 30) a status line says which phase is still working. This
# only polls a small log file; it does not slow the bake.
heartbeat="${HEARTBEAT:-30}"
phases=(prepare light ao denoise roughness reflections export)
run() {
  step=$((step + 1))
  local name=$1 log="$parts/step.log" step_start=$SECONDS quiet_since=$SECONDS shown=0 pid
  echo "== Step $step/$total: $name (total elapsed $(clock $((SECONDS - started))))"
  shift
  : >"$log"
  rm -f "$log.status"
  # --python-exit-code makes a failing script fail the step.
  {
    set +e # record Blender's own exit status, even a crash
    "$blender" -b --python-exit-code 1 "$@" 2>&1 | grep --line-buffered -E '^BAKE|Error|Traceback' >"$log"
    echo "${PIPESTATUS[0]}" >"$log.status"
  } &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    sleep 2
    local lines
    lines=$(wc -l <"$log" | tr -d ' ')
    if ((lines > shown)); then
      tail -n "+$((shown + 1))" "$log" | head -n "$((lines - shown))"
      shown=$lines
      quiet_since=$SECONDS
    elif ((SECONDS - quiet_since >= heartbeat)); then
      # Phases report when they finish, so the working phase is the next one.
      local done_phases phase
      done_phases=$(grep -c '^BAKE [0-9]' "$log" || true)
      phase=${phases[$done_phases]:-working}
      [[ $name == poster || $name == merge || $name == water ]] && phase=$name
      echo "   … $name: $phase still running · step $(clock $((SECONDS - step_start))) · total $(clock $((SECONDS - started)))"
      quiet_since=$SECONDS
    fi
  done
  wait "$pid" || true
  tail -n "+$((shown + 1))" "$log"
  local status
  status=$(cat "$log.status" 2>/dev/null || echo 1)
  if [[ $status != 0 ]] || grep -qE 'Error|Traceback' "$log"; then
    echo "Step failed (Blender exit code $status). Completed parts are kept in $parts." >&2
    exit 1
  fi
}

echo "Baking $model (${groups[*]}) on ${DEVICE:-GPU} with ${SAMPLES:-256} samples."
echo "A first GPU run compiles Cycles kernels for a few minutes before progress appears."
# The poster leaves the water out (like the light bake): it appears once the
# 3D view has loaded, starting from the beginning of its loop.
run "poster" "$source_blend" --python "$script" -- --poster-only \
  --poster "$out/$model-poster.webp" --meta "$parts/meta.json" "${settings[@]}" \
  ${camera:+--camera "$camera"} ${poster_aspect:+--poster-aspect "$poster_aspect"}
if [[ -n ${water:-} ]]; then
  run "water" "$source_blend" --python "$script" -- --water "$water" \
    --water-rates "$water_rates" --out "$out/$model-water.glb" --meta "$parts/meta.json" \
    --hide "$hide"
fi
for group in "${groups[@]}"; do
  run "$group" "$source_blend" --python "$script" -- --groups "$group" \
    --out "$parts/$group.glb" "${settings[@]}"
done
missing=()
for group in "${all_groups[@]}"; do [[ -f "$parts/$group.glb" ]] || missing+=("$group"); done
if ((${#missing[@]})); then
  echo "Not merging: no baked part yet for ${missing[*]}." >&2
  exit 1
fi
run "merge" --factory-startup --python "$script" -- --merge "$parts" \
  --meta "$parts/meta.json" --out "$out/$model.glb"
echo "Done in $(clock $((SECONDS - started)))."
