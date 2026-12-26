# ACT-CLINEMM-AA-05-32 -- terminal report

ENTRY_HEAD=391ecc40b5e16f35a77033baaf7fc6abfca60da8
ENTRY_TREE=0e0e5124a3cf606fe07f61719b51023b1eeb5040
BRANCH=main
ORIGIN=git@github.com:s1onique/clinemm.git

CUSTODY: clean tracked tree at entry (0 porcelain lines), 2 pre-existing stashes
(daf01-wip; WIP on main b2bf0c6c1) preserved, 15 prunable unrelated worktrees, no
operation markers. No fetch/push/rebase/reset/switch/stash mutation. Predecessor
AA-05-31 ledger SHA-256
4cb237ff8ce73261481f2bada2d747b77589f0cc90ac0655675e45c84ab6c66d verified matching
the frozen seal.

DISPOSITION: D2 -- AA05_32_PARTIAL_EXACT_REOPEN_REQUIRED.
(The bounded corpus extension and the formal qualification are complete; the
real-seam EXECUTED correspondence could not be produced because the node/bun
toolchain is absent from this execution shell, so the Vitest witness could not
run. Exact reopen prerequisites are listed below.)

PRODUCTION_DELTA=NONE
AA0529_PUBLICATION=OPEN/PARKED
MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
LIVE_READINESS=UNKNOWN
NATIVE_ENFORCEMENT=NOT_EXECUTED
UX_IMPROVEMENT=UNMEASURED

W0 -- corpus 96 -> 98 (COMPLETE)
ACT-owned fail-closed append generator w0/append-occurrences.py verified the
predecessor digest/count/roster/per-cohort and refused on any mismatch. It
carried the 96 predecessor rows JSON-deep-equal in order, preserved the prior
excluded-support roster and required-freshness roster verbatim, and appended
W01/W02 once. Result: rows=98, per_cohort
{I7,J7,K25,L5,M5,N6,O5,P4,Q5,R9,S7,T3,U2,V6,W2} sum 98; 98 unique keys;
successor_sha256=3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727.
w_supporting_observations=3 (W-SUP-01/02/03). screenshot_digest=UNAVAILABLE;
capture_timestamp_label=UNAVAILABLE (never invented).

W3 -- formal qualification (COMPLETE, model-side)
- Model tools/formal-verification/verification/aa0532.execution-context-and-exact-output-retention.dfy
  (self-contained, additive). dafny verify -> 30 verified, 0 errors; no
  assume/axiom/extern/verify-false. dafny audit -> 0 findings. Covers F1..F7:
  append conservation; lookup != readiness/permission; effective-context
  equality with the LABEL-ONLY counterexample; authorized fixed check distinct
  from admission and attempt != start; exact-artifact claim restriction; write
  authority independence and no mutation on refusal; snapshot-scope distinction.
- Oracle tools/formal-verification/verification/aa0532.correspondence-harness.dfy
  (dafny run --target:py) emitted 19 AA0532_ROW rows (12 mandatory + 7 model-only).
- Semantic mutants w3/make-mutants.py: 11/11 KILLED_SEMANTIC
  (prefix_collision, lookup_as_readiness, label_only_context_equality,
  stale_observation_accepted, attempts_as_starts, readiness_as_admission,
  truncation_as_complete, count_only_as_content, reference_as_write_grant,
  refusal_as_mutation, snapshot_scope_confusion). BASE_RESTORED_GREEN=True,
  BASE_DIGEST_UNCHANGED=True, BASE_SHA256=2b0c8b391c8b0f3da1a48e6e218dd0949622b8a893d6ce260bb3b37790523857.
- Correspondence w3/compare-rows.py: CORRESPONDENCE_FAIL oracle_rows=19
  observed_rows=0 matched_rows=0 model_only_rows=7 mismatch=12 -- all 12 mandatory
  observed rows are MISSING.

W1 -- execution-context real-seam witness (AUTHORED, NOT EXECUTED)
apps/vscode/src/sdk/aa0532.execution-context-and-exact-output-retention.witness.test.ts
drives the real consumer (deriveContextBoundToolchainReadiness), the real
provider (createHostToolchainReadinessObservationProvider) and the real producer
(createToolchainVerificationProducer) for W1-A..W1-F (6 mandatory keys). It could
NOT be executed: `bun`, `bunx` and `node` are ABSENT from this shell
(command-not-found; readiness UNKNOWN). No observed rows were produced and no
native child was launched.

W2 -- exact output retention (NOT OBSERVED)
No W2 real-seam witness was authored/executed in this ACT. The W2 material
objective is UNOBSERVED. Classified OPEN.

GATES: NOT RUN. `node`/`tsc` are absent from this shell, so the canonical
extension typecheck and repository-hygiene gates could not be executed on a
committed subject; the two host-verification children remain unsatisfied and are
recorded as blocked, not failed.

EXACT REOPEN PREREQUISITES (D2)
1. A shell with the repo Toolchain (node >= 22 / Bun 1.4.2) available, so the
   Vitest witness can execute and emit AA0532_OBS rows, then re-run
   compare-rows.py to CORRESPONDENCE_PASS.
2. A W2 real-seam witness for W2-A..W2-F (command admission read vs redirect,
   stdout/stderr/completeness, exact-byte identity, authorized export
   (expected OPEN), mutation authority, snapshot scope); these need an admitted
   containment backend for disposable fixture command execution
   (CONTAINMENT_UNAVAILABLE was reported by this shell).
3. The canonical repository-hygiene and extension-typecheck gates on the
   committed subject.
