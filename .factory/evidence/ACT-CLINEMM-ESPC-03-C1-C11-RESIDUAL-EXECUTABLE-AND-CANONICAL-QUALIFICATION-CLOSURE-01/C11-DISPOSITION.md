# ACT-CLINEMM-ESPC-03-C1-C11 — DISPOSITION (D2, bounded partial)

ACT: ACT-CLINEMM-ESPC-03-C1-C11-RESIDUAL-EXECUTABLE-AND-CANONICAL-QUALIFICATION-CLOSURE-01
Subject: espc02.epistemic-progress-authority
Date: 2026-12-26

Disposition: **ESPC03_C1_C11_BOUNDED_PARTIAL_QUALIFICATION_GAP (D2)**.
The ACT root is BLOCKED and UNATTESTED. No D1 claim is made.

PRODUCTION_DELTA = NONE. FORMAL_MODEL_DELTA = NONE. All three .dfy model bytes
unchanged (C10 refinement conserved):

- espc02.epistemic-progress-authority.dfy sha256 bbaaa8713f2d771ce6edc24eeedcc121c12f59eadd65e0fb9dc2824c17075c65
- espc02c1.bounded-observation-history.dfy sha256 27bfada113604651a2a6ef76d4d5b0f5335c10bb090b4986ab8e151b793756ee
- espc02c1.terminal-absorption.dfy sha256 407951448e41c085078b3a3d22834be5bb7002ba349b3b61a8b5053bd68a7c79

## W0 — custody (complete)

| item | observed |
| --- | --- |
| repo | s1onique/clinemm, origin git@github.com:s1onique/clinemm.git |
| branch | main |
| ENTRY HEAD | 6cf01101254dbd60e39ad60df65c86a7b3f71538 |
| ENTRY tree | 64e6171c32eb686e29073ede62bceb0091e6fdc6 |
| dirt | none at ENTRY |
| protected stash | stash@{0} SEP01-baseline-vscode, untouched |
| foreign worktrees | four prunable, untouched |

Pinned toolchain admitted offline via
`XDG_CACHE_HOME=/tmp/c11-nix-cache nix develop --offline --no-write-lock-file path:./tools/formal-verification`:
dafny 4.11.0, z3 4.16.0, node v22.22.3; bun = host /opt/homebrew/bin/bun (1.3.14, NOT a flake pin).
Baseline parent verify: 113 verified, 0 errors (~6s). Audit: "Dafny auditor completed with 0 findings".

## W1 — mutation execution (COMPLETE, GREEN)

Parent espc02.parent-mutants.ts: 11/11 failedAsIntended (driver exit 0).
Receipt w1/parent-mutants.json, log w1/parent-mutants.log.

| mutant | exit | intended named lemma |
| --- | --- | --- |
| M1-admit-unsupported-evidence | 4 | F01_AuthoritySafety |
| M2-duplicate-buys-credit | 4 | F01_NoCreditWithoutEvidence |
| M3-unlimited-grace | 4 | F04_SingleStepBounds |
| M4-terminal-below-threshold-or-with-authority | 4 | F08_TerminationRequiresThresholdAndExhaustion |
| M5-erase-admitted-evidence | 4 | F02_ObservationConservation |
| M6-empty-history-guard-restored | 4 | F05b_FirstObservationAdmitted |
| MF01-independent-cause-removed | 4 | P05_IndependentReconnaissanceTerminatesBelowThreshold |
| MF02-inject-preserves-overbound | 4 | F04_InjectionSingleStep |
| MG01-migrated-authority-as-legacy-minauthority | 4 | P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses |
| MG02-migrated-admission-excludes-actual-charge | 4 | P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses |
| MG03-exhausted-advance-resets-overbound | 4 | P06_PotentialDecreases |

Child espc02c1.mutants.ts: 3/3 failedAsIntended (driver exit 0).
Receipt w1/child-mutants.json, log w1/child-mutants.log.
F02-M1-omit-eviction (TruncateTail/errors), F08-M-T1-bypass-continuation-guards
(Decide(o,p)==Continue/errors), F08-M-T2-dispatch-after-applied-terminal
(AutonomousDispatchAdmitted/errors), all exit=4 genuine semantic.

### Driver/classifier-ONLY defects repaired (no model/production delta)
1. espc02.parent-mutants.ts MF01 anchor ambiguity (RED): C10 added
   ModeAppliedTerminal duplicating the bare independent-branch block
   (occurrences=2). Intended lemma targets legacy AppliedTerminal (trailing
   CorrectiveAvailable(s,p)). Widened anchor with that unique trailing context
   (occurrences=1); mutates ONLY the intended guard. GREEN at
   P05_IndependentReconnaissanceTerminatesBelowThreshold.
2. vtk_rid.mutation-classifier.ts (RED): MG02 emits 3 DISTINCT primary semantic
   errors all referencing the SAME Related location (1550:58); classifier treated
   the repeated related-location as a duplicate primary (INCONCLUSIVE). Fixed:
   related locations no longer enter the duplicate-identity set; duplicate PRIMARY
   detection unchanged. Classifier tests 20 pass / 0 fail.

## W3 — registration repairs (PARTIAL)

- F01 DONE: MODEL_PHASES.PARENT_MODEL.historicVerified 99 -> 113 (source-confirmed
  drift; C10 pinned verify reports 113). ESPC02_EXPECTED_MODEL_VERIFIED export
  conserved; F02/F08 remain 58/47 (218 total).
- F02 DONE: runModelPhase runs ordered `dafny verify <model>` then `dafny audit
  <model>` (executionCount=2), writing separate verify `.log` and `.audit.log`
  artifacts. parseDafnyAuditSummary added; phase FAILS unless audit exit 0 AND
  parsed findings explicitly 0. Receipt parser model artifact population now
  `.log`+`.audit.log`; expectedCounts model=2; receiver requires
  actual.auditFindings===0 and actual.auditExit===0. Tests 60 pass / 0 fail
  (artifactCount 19 -> 22 = +3 audit logs).
- F03 NOT DONE: WITNESS_CLOSURE_ENTRIES still four original entries;
  runSharedWitnesses still executes only the two shared tests (16); R23 VS Code
  producer/consumer tests not bound into SHARED_WITNESSES; receipt artifact
  population still shared-only.
- F04 NOT DONE: ESPC02_EXECUTION_OWNER_ACT_ID and
  SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT still name the older CQ owner/root; the
  exact C11 destination is not yet bound in the allowlist.

## W2 — residual correspondence/witnesses (NOT DONE)
Residual R/G witnesses (R21a/b, R22a/b, R23a-e, R24/Q07, R04, G01-G08) and the
M1-M7/P01-P07/R21-R24/G01-G08 crosswalk are not extended or executed fresh.

## W4 — canonical selective execution (NOT DONE)
No canonical nine-phase selective run against an accepted-CURRENT receipt at a
committed qualifying subject; freshness-status/selective-requalify --execute not run.

## W5 — host gates / seal / publication (NOT DONE)
No fresh repository-hygiene / extension-typecheck on a committed qualifying
subject; no sealed SHA256SUMS; no accepted-index publication; no strict
post-publication CURRENT re-read.

## Working-tree delta (ACT-owned tooling/test only; NOT committed)
- tools/formal-verification/verification/espc02.parent-mutants.ts (MF01 anchor)
- tools/formal-verification/verification/vtk_rid.mutation-classifier.ts (related-location)
- tools/formal-verification/verification/espc02.composed.campaign.ts (F01, F02)
- tools/formal-verification/status/espc02.composed.receipt.ts (F02)
- tools/formal-verification/status/espc02.composed.receipt.test.ts (F02 fixtures)
- .factory/evidence/ACT-CLINEMM-ESPC-03-C1-C11-.../ (this ACT's own evidence)

No VSIX build, install, dogfood, push, or stash/worktree operation performed.

LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT
VSIX_BUILD=NOT_EXECUTED
INSTALL=NOT_EXECUTED
LIVE_DOGFOOD=OPERATOR_PENDING

