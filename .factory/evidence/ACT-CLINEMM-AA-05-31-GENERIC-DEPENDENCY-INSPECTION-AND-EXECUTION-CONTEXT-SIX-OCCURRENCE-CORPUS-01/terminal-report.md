# ACT-CLINEMM-AA-05-31 — terminal report

ENTRY_HEAD=a53db0ffa52a6e301602b7fca482a66d254e5272
ENTRY_TREE=94fe6ccce394245150427075c6d8e59fe66a1457
QUALIFYING_HEAD=8ba3cec6a3b34016bdb810d171e5a9955ddd552f
QUALIFYING_TREE=056591b56d890107c1d4ab3728ec1d90254de5d6
FINAL_HEAD=(evidence-only successor commit; see w3 and the root attestation account)

CUSTODY: origin git@github.com:s1onique/clinemm.git, branch main, clean tracked
tree at entry (0 porcelain lines incl. untracked), one pre-existing stash
(stash@{0}: SEP01-baseline-vscode), 4 prunable unrelated worktrees, one
.git/AUTO_MERGE marker (content 94fe6ccc...). Predecessor AA-05-29 ledger sha256
b925dc3e635f3f95fc93d8db8112ad1eaa1e74f942c79ec54a60d2e28bdc8e20 verified
unchanged. AA-05-30 and IHA-01 have no evidence dir / ACT doc in this checkout
(discovered status: absent locally — distinct ACTs, not altered). No fetch/push/
switch/merge/reset/stash change.

CORPUS 90 → 96: ACT-owned fail-closed append generator (w0/append-occurrences.py)
verified predecessor digest/count/roster/per-cohort, refused collisions, copied the
90 predecessor rows JSON-deep-equal in original order, preserved the prior
excluded-support roster verbatim, added the new V support roster separately
(V-SUP-01..06, count 6). Appended exactly V01..V06 once → 96 unique rows,
per_cohort {I7,J7,K25,L5,M5,N6,O5,P4,Q5,R9,S7,T3,U2,V6} sum 96. Successor digest
4cb237ff8ce73261481f2bada2d747b77589f0cc90ac0655675e45c84ab6c66d. AA-05-29
predecessor bytes unchanged; AA-05-30 does not append/reset the denominator; the
IHA-00 session-store ls is not counted.

W1 — real-seam coverage (witness 24/24 GREEN):
apps/vscode/src/sdk/aa0531.generic-dependency-context.witness.test.ts drives REAL
incumbents (createVscodeExtraTools → repository-inspection-host → ClineIgnore
authority; deriveContextBoundToolchainReadiness + createHostToolchainReadiness
ObservationProvider) on an inert temp repo. 24 AA0531_OBS rows in
w1/observed-rows.txt. Scoreboard w1/scoreboard.md classifies all six occurrences;
every objective is DELIVERED by an incumbent authorized mechanism or honestly
BOUNDARY/OPEN needing separate authority. PRODUCTION_DELTA=NONE. No new tool, no
tool-specific exception, no auto-approval widening, no dependency-search carveout,
no shell whitelist, no catalog expansion.

W2 — proof / audit / correspondence / mutants (Dafny 4.11.0):
- Model tools/formal-verification/verification/aa0531.generic-dependency-context-
  workload.dfy (sha256 6f0bb227e5fb8da482c5abe05ee9239310e5fb1a0d96a2d2d4cb5e0aa205ca37):
  dafny verify → 50 verified, 0 errors; no assume/axiom/verify-false. Covers
  V-F1..V-F6 (append conservation, bounded-inventory truthfulness, declared vs
  installed vs executable separation, exact bounded match/completeness, trusted
  observation only under matching tool/context/freshness, verification/recovery
  authority conservation).
- Oracle tools/formal-verification/verification/aa0531.correspondence-harness.dfy
  (sha256 ae5509851ced12cf78631d85ba57bd22df872fa1f7b2570bb86420e0ec8d1750):
  dafny verify → 1 verified, 0 errors; dafny run --target:py emits 31 AA0531_ROW
  rows (24 mandatory + 7 model-only).
- Strict comparator w2/compare-rows.py: CORRESPONDENCE_PASS oracle_rows=31
  observed_rows=24 matched_rows=24 model_only_rows=7 mismatch=0; receipt.json
  written (oracle sha256 a4ba4560..., observed sha256 cd14ef0c...).
- Negative controls w2/selftest.log: 13 controls ALL rejected
  (SELFTEST_ALL_REJECTED=True): baseline_ok, missing_row, extra_row,
  duplicate_row, malformed_row, mismatched_value, changed_completeness,
  changed_root_authority, changed_dependency_provenance, changed_readiness,
  illegal_launch_counter, model_only_promoted, fabricated_observation.
- Semantic mutants w2/make-mutants.py (isolated temp copies): MUTANTS_TOTAL=18
  MUTANTS_KILLED=18 MUTANTS_FAILED=0 — all KILLED_SEMANTIC (no parse/timeout), one+
  per V-F1..V-F6 plus the named discriminators (duplicate append, supporting
  counts, missing-as-complete, protected alternative root, symlink expands
  authority, declared-is-installed, truncated-as-complete, wrong-key match,
  untrusted/stale/wrong-context observation, no-observation-available,
  unknown-inferred-unavailable, unknown-authorizes-launch,
  registration-confers-external-read, readiness-is-admission).
  BASE_RESTORED_GREEN=True, model digest unchanged before/after.
- MODEL_ONLY rows are reported separately and never satisfy a mandatory row.

W3 — short gates on the committed QUALIFYING subject 8ba3cec6 / 056591b5:
- repository-hygiene: PASS (REPO_HYGIENE_EXIT=0) — w3/repository-hygiene.log.
- extension-typecheck (apps/vscode tsc --noEmit): TSC_EXIT=0 — w3/extension-typecheck.log.
- focused lint (biome on the new witness): LINT_EXIT=0 — w3/focused-lint.log.
- focused regressions (aa0531 witness): 24 passed (24) REGRESSIONS_EXIT=0 —
  w3/focused-regressions.log.

MANIFEST: SHA256SUMS over the committed ACT evidence.
