#!/usr/bin/env bash
# Bake the boilerhouse model shown in the mobile feature sheet.
#
#   tools/model-orbit/bake-boilerhouse.sh                   # full quality, Metal GPU
#   SCALE=0.25 SAMPLES=64 tools/model-orbit/bake-boilerhouse.sh  # quick preview
#   BAKE_GROUPS=jacket tools/model-orbit/bake-boilerhouse.sh  # rebake one group, reuse the rest
#   DEVICE=CPU tools/model-orbit/bake-boilerhouse.sh        # CPU (much slower)
#   AO_STRENGTH=0.7 ...                                     # deeper contact shadows (0 = none)
#
# Each step runs in a fresh Blender process: baking several groups in one
# session can crash Blender. Override BLENDER if Blender 5.3 is not in
# /Applications. The first GPU run compiles Cycles kernels for a few minutes.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
blender="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
source_blend="$root/data/rtab-map/boiler/cascade-springs-boiler.blend"
script="$root/tools/model-orbit/bake_model.py"
out="$root/mobile/assets/models"
parts="$root/.work/boilerhouse-bake" # ignored by git; kept for partial rebakes
all_groups=(jacket firebox services equipment cutaway)
# Not GROUPS: that is a built-in shell variable.
read -r -a groups <<<"${BAKE_GROUPS:-${all_groups[*]}}"
settings=(--samples "${SAMPLES:-256}" --size-scale "${SCALE:-1}" --device "${DEVICE:-GPU}"
  --ao-strength "${AO_STRENGTH:-0.5}" --gloss-strength "${GLOSS_STRENGTH:-0.2}"
  --copy-inset "${COPY_INSET:-0}")
mkdir -p "$parts"

started=$SECONDS
step=0
total=$((${#groups[@]} + 2))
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
      [[ $name == poster || $name == merge ]] && phase=$name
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

echo "Baking ${groups[*]} on ${DEVICE:-GPU} with ${SAMPLES:-256} samples."
echo "A first GPU run compiles Cycles kernels for a few minutes before progress appears."
run "poster" "$source_blend" --python "$script" -- --poster-only \
  --poster "$out/boilerhouse-poster.webp" --meta "$parts/meta.json" "${settings[@]}"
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
  --meta "$parts/meta.json" --out "$out/boilerhouse.glb"
echo "Done in $(clock $((SECONDS - started)))."
