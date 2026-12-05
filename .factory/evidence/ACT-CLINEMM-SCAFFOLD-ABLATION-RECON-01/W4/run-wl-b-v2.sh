#!/usr/bin/env bash
# ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — re-run of the WL-B arm against the
# REPAIRED fixture.
#
# WHY THIS RE-RUN EXISTS
# ---------------------
# The first WL-B arm (preserved under `invalid-wl-b-v1/`) was executed against
# a fixture whose stated defect was NOT PRESENT in the code (the effective TTL
# was exactly 30 minutes) and whose source comments DISCLOSED the intended
# cause. Those four trials are therefore an INVALID EXPERIMENT: their grader
# verdict was not justified by the fixture, and the answer was leaked in
# comments. They are preserved, not deleted, and are reported as invalid.
#
# The fixture was repaired so that (a) the defect is real in the code, and
# (b) no comment identifies the cause. The arm is re-run with the SAME
# balanced order (rep1 = A->B, rep2 = B->A).
#
# The WL-A arm is NOT re-run: its instrument was validated (known positive and
# known negative outcomes) before the matrix started and was not defective.

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
OUT_DIR="$REPO_ROOT/.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/trials"
RUN_ROOT="/tmp/cline-scaffold-ablation-pilot"

mkdir -p "$OUT_DIR"

run_trial() {
  local workload="$1" treatment="$2" rep="$3"
  local trial_cline_dir="$RUN_ROOT/${workload}__${treatment}__rep${rep}"
  rm -rf "$trial_cline_dir"
  mkdir -p "$trial_cline_dir"
  echo "=== TRIAL workload=${workload} treatment=${treatment} rep=${rep} ==="
  (
    cd "$REPO_ROOT/sdk/packages/core" || exit 1
    CLINE_DIR="$trial_cline_dir" bun scripts/scaffold-ablation-pilot.ts \
      --workload "$workload" --treatment "$treatment" --rep "$rep" --out "$OUT_DIR"
  )
  echo "=== END workload=${workload} treatment=${treatment} rep=${rep} ==="
}

# repetition 1: A then B; repetition 2: B then A (balanced reverse order)
run_trial wl-b incumbent 1
run_trial wl-b reduced-cognitive-scaffold 1
run_trial wl-b reduced-cognitive-scaffold 2
run_trial wl-b incumbent 2

echo "WL-B V2 MATRIX COMPLETE"
