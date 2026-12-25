# ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01 — terminal report

ENTRY_HEAD=8bd85603c72e08ff6bb04a84e816e92a288f5fed
ENTRY_TREE=f6761af603b8c5d38659d3136a18fe6b1fe35d80
QUALIFYING_HEAD=8bef415710e2cc1f5f6f1e72b51a3601736d884e
QUALIFYING_TREE=c754918ad684a4efe3248bba93ab64a1755fbed3
FINAL_HEAD=(evidence-only successor commit; see w4/final-head.txt and the root attestation account)
FINAL_TREE=(see w4/final-head.txt)

CUSTODY: origin git@github.com:s1onique/clinemm.git, branch main, clean tracked
tree at entry, zero stashes, single worktree, no MERGE/REBASE/BISECT/CHERRY_PICK
markers. Predecessor AA-05-27 ledger sha256 d25bb006d7d3b57dfcac7b5be433631a9ddf18a8002389ae1de81302608107ce
verified unchanged; AA-05-27-C1 evidence verified present.

CORPUS 88 → 90: ACT-owned fail-closed append generator (w0/append-occurrences.py)
refuses mismatched digest/count/roster/per-cohort, key collisions and
non-conservation. It conserved the 88 predecessor rows byte-for-byte (JSON
deep-equal, first 88 rows), appended distinct U01/U02 exactly once → 90 unique
rows, per_cohort {I7,J7,K25,L5,M5,N6,O5,P4,Q5,R9,S7,T3,U2} sum 90.
required_freshness_subject_ids preserved equal to predecessor. Preceding
excluded-support roster preserved VERBATIM under
excluded_from_positive_denominator.preceding_roster_preserved; new U support
roster added separately (U-SUP-01/02/03, count 3). Successor digest
b925dc3e635f3f95fc93d8db8112ad1eaa1e74f942c79ec54a60d2e28bdc8e20. No other
cohort outcome recalculated. AA-05-27 predecessor bytes unchanged.

U01/U02 SUB-OBJECTIVE SCOREBOARD (full detail in w1/scoreboard.md):
- U01 custody facts: DELIVERED (u2-clean/u2-dirty/u2-detached via inspect_git).
- U01 exact porcelain count + literal text: OPEN (u2-clean hasPorcelainLineCount=false,
  hasRawPorcelainText=false — inspect_git emits booleans + stash/worktree COUNT only).
- U01 durable publication to E: OPEN (u5-nopublisher — evidenceLocations are
  OBSERVATION roots; inspect_task_evidence is read-only and rejects path/write).
- U01 authority: BOUNDARY (u3-observation, u4-grant — observation never implies mutation).
- U02 prior clean vs current clean: BOUNDARY (u2-clean + model-only m-prior-clean-not-current).
- U02 workspace write feasibility: OPEN (u5-nopublisher); cleanliness-after-write:
  BOUNDARY (u2-dirty admitted write dirties; u6-readonly read-only stays clean).
- U02 authority (refusal ≠ alternate-route authorization): BOUNDARY (u6-readonly +
  model-only m-refusal-not-new-destination).
- Historical artifact/terminal/governing-decision identity: UNAVAILABLE_FROM_TRACE.

PRODUCTION_DELTA=NONE. No incumbent authorized artifact publisher exists; the
publication objective is classified OPEN. No new authority, no parallel publisher,
no shell auto-approval change, no editor bypass, no data-directory carveout, no
new grant, no global HOME/tmp permission, no feature switch/activation change, no
dogfood-profile change. Bounded successor proposal (NOT implemented here): a
host-owned, closed-purpose, task/subject-bound receipt publisher with explicit
mutation permission and no arbitrary byte/path/overwrite semantics.

AUTHORITY BOUNDARIES: inspect_git = read-only custody (no file created);
evidenceLocations = verifier OBSERVATION roots only, never mutation grants; a
semantic attestation is not a host verification receipt; a digest is not proof of
content truth; file existence / intent / semantic assertion never mint a verified
receipt; a prior refusal is never authorization for an alternate destination.

PROOF / AUDIT / MUTANTS (Dafny 4.11.0):
- Model tools/formal-verification/verification/aa0529.session-evidence-publication-workload.dfy:
  dafny verify → 69 verified, 0 errors; dafny audit → 0 findings; no assume/axiom/
  verify-false/extern. Model sha256 aede4423a3f5af9068164050ff456ddc443ec27b1eac5b228aa01823910d5cf7.
- Oracle tools/formal-verification/verification/aa0529.correspondence-harness.dfy:
  dafny verify → 3 verified, 0 errors; dafny run --target:py emits 24 AA0529_ROW rows.
- Mutants (w2/make-mutants.py, isolated temp copies): 9 one-site semantic mutants,
  one per U1–U7 incl. the six named (observation-implies-write U3, foreign grant
  U4, failed-write-as-published U5, file-existence-as-receipt U5,
  prior-clean-as-current U6, denied-request-fallback-as-admitted U6) →
  MUTANTS_TOTAL=9 MUTANTS_REJECTED=9 MUTANTS_FAILED=0, all semantic verification
  failures (no parse errors/timeouts); BASE_RESTORED_GREEN=True.

DIRECT CORRESPONDENCE (w2/compare-rows.py, frozen REQUIRED_ROWS + MODEL_ONLY_KEYS):
- Baseline: CORRESPONDENCE_PASS — oracle_rows=23 observed_rows=12 matched_rows=12
  model_only_rows=11 observed_only=0 mismatches=[]; oracle_sha256=987aa1a1...,
  observed_sha256=2721fd46....
- Negative perturbations: 12 controls, ALL rejected (SELFTEST_ALL_REJECTED=True):
  missing/extra/duplicate/malformed row, mismatched value, false write grant,
  wrong owner/identity, false publication with unchanged output facts, false
  clean-after-write, model-only promoted to observed, fabricated observation.
  (Negative-control count 12, reported separately from the positive baseline.)
- MODEL_ONLY rows are reported separately and never used to satisfy a mandatory row.

SHORT GATES (on the committed QUALIFYING subject 8bef4157 / c754918a):
- repository-hygiene: PASS (REPO_HYGIENE_EXIT=0) — w3/repository-hygiene.log.
- extension-typecheck (apps/vscode tsc --noEmit): TSC_EXIT=0 — w3/extension-typecheck.log.
- focused lint (biome on the new witness): LINT_EXIT=0 — w3/focused-lint.log.
- focused regressions (aa0529 real-seam witness): 12 passed (12) REGRESSIONS_EXIT=0
  — w3/focused-regressions.log.

MANIFEST: SHA256SUMS generated and verified over the committed ACT evidence.

LEDGER SETTLEMENT: children repository-hygiene + extension-typecheck are
host-verification obligations (request_verification on the committed working copy);
root is semantic_attestation (attest_completion) after the children settle. No
outstanding mandatory obligations.

MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
UX_IMPROVEMENT=UNMEASURED

No claim of 90 approvals, 90 completed objectives, native sandbox policy, native
read-only enforcement, live replay, or approval reduction. Two screenshots = two
new pending cards, not two proven approvals or two measured waits. Stop at bounded
source qualification.

