#!/usr/bin/env bash
# ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — the bounded pilot matrix runner.
#
# The matrix is:
#   2 workloads x 2 treatments x 2 repetitions x 1 model = 8 trials.
#
# The order is BALANCED per workload: repetition 1 runs A->B, repetition 2 runs
# B->A, so a warmup/order effect cannot be confounded with the treatment.
#
# Each trial runs in its own FRESH directory and its own FRESH CLINE_DIR, so
# no worktree mutation, conversation history, generated artefact, FWL write or
# provider conversation state can leak between trials.

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
OUT_DIR="${1:-$REPO_ROOT/.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/trials}"
RUN_ROOT="${CLINE_DIR_OVERRIDE:-/tmp/cline-scaffold-ablation-pilot}"

mkdir -p "$OUT_DIR"

run_trial() {
  local workload="$1" treatment="$2" rep="$3"
  local trial_cline_dir="$RUN_ROOT/${workload}__${treatment}__rep${rep}"
  rm -rf "$trial_cline_dir"
  mkdir -p "$trial_cline_dir"
  echo "=== TRIAL workload=$workload treatment=$treatment rep=$rep ==="
  (
    cd "$REPO_ROOT/sdk/packages/core" || exit 1
    CLINE_DIR="$trial_cline_dir" bun scripts/scaffold-ablation-pilot.ts \
      --workload "$workload" --treatment "$treatment" --rep "$rep" --out "$OUT_DIR"
  )
  echo "=== END workload=$workload treatment=$treatment rep=$rep ==="
}

for workload in wl-a wl-b; do
  # repetition 1: A then B
  run_trial "$workload" incumbent 1
  run_trial "$workload" reduced-cognitive-scaffold 1
  # repetition 2: B then A (balanced reverse order)
  run_trial "$workload" reduced-cognitive-scaffold 2
  run_trial "$workload" incumbent 2
done

echo "MATRIX COMPLETE"
