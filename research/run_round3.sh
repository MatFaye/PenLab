#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
D=$(realpath "$1")
BASE=$(realpath "${2:-engine-52.cjs}")
sha256sum -c final.sha256
sha256sum -c round3-protocol.sha256
for ver in final previous; do
  args=()
  if [ "$ver" = previous ]; then args=("$BASE"); fi
  pids=()
  for i in 0 1 2; do
    PART=$i PARTS=3 node --max-old-space-size=16 round3.cjs "$D/inputs" "${args[@]}" > "$D/$ver-$i.jsonl" &
    pids+=("$!")
  done
  for j in "${pids[@]}"; do wait "$j"; done
  LC_ALL=C sort "$D/$ver-"{0,1,2}.jsonl > "round3-$ver.jsonl"
  test "$(wc -l < "round3-$ver.jsonl")" = 200
  sha256sum "round3-$ver.jsonl" > "round3-$ver.sha256"
  echo "$ver predictions sealed"
done
