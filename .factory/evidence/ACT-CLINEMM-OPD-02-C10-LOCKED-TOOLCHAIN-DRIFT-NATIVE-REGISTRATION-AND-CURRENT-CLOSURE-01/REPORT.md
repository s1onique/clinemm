# ACT-CLINEMM-OPD-02-C10 — PARTIAL DELIVERY REPORT (explicitly NOT a final D1 seal)

**Disposition: D2 — `OPD02_C10_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`.**
This report is a PARTIAL delivery. It is **not** a final D1 seal, it does **not**
attest the root item, and it claims **no** CURRENT. Two independent lanes are
genuinely blocked on external prerequisites; three lanes are settled with real
executed evidence.

## Settled lanes (evidence committed, source committed)

| Item | Result |
| --- | --- |
| `c10-w0-custody` | actual custody observed: HEAD `4d40b36750e557b81aef657889b9fe1f8255d04f`, tree `247e173219be4fe21314cbf7dfd13545737a3a93`, origin `git@github.com:s1onique/clinemm.git`, branch `main`; porcelain = exactly one foreign untracked CTX evidence root; no in-progress git state; one protected stash and four prunable foreign worktrees left untouched; C9 manifest verified 5/5 OK; frozen input byte identities recorded; fresh acyclic C10 DAG installed and read back |
| `c10-env-locked-deps` | **ALREADY_RESTORED** — no `npm ci`, no install, no manifest/lock change. Pinned shell offline (fresh `XDG_CACHE_HOME`) reports dafny 4.11.0 / z3 4.16.0 / node v22.22.3 / npm 10.9.8; `bignumber.js` 9.3.1 resolves; `lemmascript` 0.6.21 is honestly CLI-only (bin `lsc.js` present and loadable); real out-of-repo scratch Dafny-harness build exit 0 and pinned-Node driver run exit 0 (2149 raw bytes, sha prefix `9cd5d3cb654c`) |
| `c10-proof-audit` | fresh per-file pinned Dafny verify AND audit over the 4-file transitive closure: 47/0, 4/0, 17/0, 1/0 verified and 0 audit findings each; assumption scan 0 constructs; CTX local relation models also 114/45/4/3 verified with 0 findings; proof mutants 12/12 killed with clean re-verified baseline; 21 adverse modules each rejected with exactly 1 error (adjudicated as 21 adverse dispositions, not 21 semantic kills) |
| `c10-registration` | typed subject `opd02c10.canonical-adversarial-gate` enrolled (34 registrations, 1 enrolled, 22 bound inputs, disposition NOT_QUALIFIED), adapter in the closed family set (ten), independent validator recomputing digests/bytes/rosters, campaign entrypoint that refuses with 8 typed phase refusals, and 15 passing local controls including the rejection corpus; ONE non-qualifying positive fixture that publishes nothing |
| `c10-native-env` | incumbent `preflightPinnedEnvironment` returned `ok true`, `selectedEnvironment "pinned-nix-flake:tools/formal-verification/flake.lock"`, `reasons []`; the C9 `PINNED_ENVIRONMENT_NOT_RESOLVED` is not reproduced; no incumbent change needed |

## Blocked lanes (exact typed prerequisites, no workaround attempted)

**`c10-drift-executable` (2 blockers)**

1. The frozen C9 drift runner refuses a non-empty `git status --porcelain`
   (`opd02c7.trusted-invocation.ts:189`) before collection. On the authorized
   checkout the porcelain is non-empty **solely** because of the foreign
   untracked CTX owner evidence root, which C10 must not modify, add or commit.
   Observed on clean committed bytes: `c9_dispatch=REFUSED:REFUSED_PRE_COLLECTION`,
   `C9_REFUSAL DIRTY_CLOSURE_REFUSED`, `c9_compare_dispatches=0`,
   `c9_compared_rows=0`, `c9_compared_fields=0`, so both fresh-rerun arms stay RED
   and `c9drift_FAILURES=2`, `c9drift_ALL_PASS=false`. The other 12 of the 14
   frozen arms are GREEN, and the real build/run steps are exit 0.
2. The authorized detached qualification worktree of the same committed subject
   (`/private/tmp/c10-qual-wt-4d40b36`, clean porcelain) got past module
   resolution only after provisioning gitignored workspace outputs, and then the
   policy-oracle stage refused: `C9_POLICY_ORACLE_ADMISSION:STEP_NOT_CLEAN:build:3`,
   `STEP_NOT_CLEAN:run:1`, `ROW_LINE_COUNT:0!=56`, `ORACLE_MISSING_BEGIN_MARKER`.
   A root workspace install there is not authorized, and the cleanliness
   predicate must not be weakened.

**`c10-ctx-consume` (2 blockers)**

1. The current authoritative owner is a legitimately versioned successor
   (`ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01`).
   Its evidence root exists (foreign untracked) with a valid segment plan and one
   completed attempt per segment: `ctx01c5ValidatePlanCoverage` ok, all 5 segments
   `ok true` through `ctx01c6ValidateSegmentEvidenceFromDisk` (8/8/8/8/6 artefacts
   re-read and re-hashed), aggregate ok, total 14, detected 14.
2. The incumbent **consuming** route refuses that evidence on the current
   closure: `PLAN_ID_MISMATCH`, `COMMIT_MISMATCH`, `TREE_MISMATCH`,
   `CLOSURE_MISMATCH`, `CLOSURE_BEFORE/AFTER_MISMATCH`, `NO_COMPLETED_ATTEMPT`
   for every segment plus `AGGREGATE:SEGMENT_ABSENT` and
   `AGGREGATE:AGGREGATE_MISSING M01..M14`. The owner must deliver a plan and
   manifests admitted for the exact current closure; C10 must not produce them.

## Not reached (depended on the blocked lanes)

`c10-executable-mutants`, `c10-integrated-native`, `c10-accept-current`,
`c10-final-seal`, and the two host gates (`repository-hygiene`,
`extension-typecheck`). No native scoped PASS, no accepted receipt ID, no
literal CURRENT, no host-gate VERIFIED claim is made.

## Invariants held

`PRODUCTION_DELTA=NONE`, `EXISTING_FORMAL_MODEL_DELTA=NONE`, `TWL_DELTA=NONE`,
`DEDICATED_TESTBED=NONE`. No frozen model, C7/C8/C9 byte or production source was
edited; no push, packaging, install or live work. Evidence classes are stated
honestly (PURE_ABSTRACT_SPECIFICATION for the proof relation, SYNTHETIC_REAL /
REAL_PRODUCTION_SEAM for executed controls, never LIVE).
