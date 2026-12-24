# ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01

- ACT_ID: ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01
- TERMINAL_DISPOSITION: D2 CQ06_C2_C2_C1_ESPC_COHORT_RESUME_PARTIAL
- ACTUAL_REPOSITORY_ROOT: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
- ORIGIN: git@github.com:s1onique/clinemm.git ; BRANCH: main
- ENTRY_HEAD: d2adcf65d7a3dbc20674fb619dc1202be3c20dd2 ; ENTRY_TREE: c6e3c4656e463d30a0e837b6a58db78aabd5fad9
- SEALED_PARENT_RED_MANIFEST: .factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-ESPC-MANDATORY-COHORT-ENROLLMENT-01/SHA256SUMS verified 2/2 OK from repo root (gc2-red-probe.ts, gc2-red-probe.baseline.log). CUSTODY: clean tracked/staged tree at entry, no stashes, single worktree, no conflicting Git op. ACTUAL_DRIFT: NONE (load-bearing guard source unchanged vs parent baseline; committed RED reused).
- W1 commit: fde80b8217c6a1721e166d8f7e79c25eaabb47b8 (tree b39a09c8536f4c2ef45fb9c0f86a7f73e4965a43)

## W1 — four guard defects corrected (DONE, committed, executable evidence)
tools/formal-verification/status/proof-coverage.ts + proof-coverage.test.ts:
- G-C2-05 GREEN: fatal whole-revision census conditions (POPULATION_UNOBSERVABLE, POPULATION_EMPTY,
  NO_ACTIVE_PROOF_POPULATION, PROOF_INPUT_UNCLASSIFIED, CONSUMING_SCOPE_AMBIGUOUS) refused at the
  mandatory cohort boundary (COHORT_CENSUS_FATAL). Classified pending out-of-cohort canonical
  families stay pending; full-population verdict stays false.
- G-C2-06 GREEN: required input with inputDigest===null refused (COHORT_REQUIRED_INPUT_UNREADABLE).
  CONSUMING_SCOPE_AMBIGUOUS refined via isOwnershipRole() so shared gate-harness support across
  scopes (harness_vtk03, harness_vtk06) is not an alias/ownership conflict.
- G-C2-07 GREEN: COHORT_MEMBER_DUPLICATE, COHORT_ROUTE_AMBIGUOUS (no arbitrary first-match),
  COHORT_SUBJECT_SCOPE_CONFLICT, COHORT_PHASE_ROSTER_MALFORMED.
- G-C2-08 GREEN: deriveRouteAuthority intersected with supportedRouteRoster() by
  subjectId::selectorKind::selectorValue; the six legacy gate-target-receipt-text registrations
  are refused (pending unsupported CQ routes), not enrolled.

Executable evidence (unmodified sealed parent probe + guard tests):
- gc2-green-probe.log: G-C2-05 ok=false (COHORT_CENSUS_FATAL PROOF_INPUT_UNCLASSIFIED);
  G-C2-06 ok=false (COHORT_REQUIRED_INPUT_UNREADABLE); G-C2-07 ok=false (COHORT_MEMBER_DUPLICATE);
  G-C2-08 derivedSupportedCount=8 == selectiveRosterCount=8, mismatch=false.
- w1-proof-coverage-test.log: 19 pass / 0 fail (includes roster conservation assertion).

## W2/W3/W4 — NOT COMPLETE (honest partial)
- W2 route enrollment: NOT done. No typed ESPC composed registration/route was added to
  registrations.ts / supportedRouteRoster(); ESPC-02 (parent + F02 + F08) is not yet selectable
  through the incumbent selective route, and no accepted receipt for ESPC exists.
- W3 CI cohort: NOT done. ci-qualification.ts --mode check still observes only the incumbent
  renewal scope (verified PASS/REUSE_CURRENT, exit 0); the two-family mandatory cohort is not wired.
- W4 fresh accepted CURRENT receipts: NOT done. Only raw Dafny model verification was executed at
  the working tree; it is NOT an accepted CURRENT receipt.

## Fresh Dafny model verification (genuine, pinned toolchain; not an accepted receipt)
Pinned nix shell: nix develop --offline path:./tools/formal-verification → Dafny 4.11.0,
Z3 4.16.0, Node 22.22.3.
- espc02.epistemic-progress-authority.dfy: 43 verified, 0 errors, exit 0 (dafny-parent-verify.log)
- espc02c1.bounded-observation-history.dfy: 55 verified, 0 errors, exit 0 (dafny-f02-verify.log)
- espc02c1.terminal-absorption.dfy: 42 verified, 0 errors, exit 0 (dafny-f08-verify.log)
These are fresh at HEAD fde80b821 + these logs; correspondence/mutant/ESR-01/host witnesses for a
composed receipt were NOT re-executed in this ACT.

## Incumbent renewal status (observed)
- ci-qualification.ts --mode check --ref HEAD: exit 0, PASS, REUSE_CURRENT.
- freshness-status.ts --ref HEAD --strict --require RENEWAL_BUDGET_PROOF_RECEIPT: exit 1 with
  INPUT_CHANGED (sdk-interaction-coordinator.ts, sdk-tool-policies.ts, gate/kernels.ts,
  gate/vtk-qualify.ts, package-lock.json) — needs causal inspection before W4 reuse/requalification.

## PRODUCTION_RUNTIME_DELTA: NONE (only dev-only status tooling + tests + evidence changed)

## REMAINING GAPS / REPLAY
1. Add typed ESPC composed registration + roster route (registrations.ts / supportedRouteRoster /
   freshness receipt parse + acceptance), then an accepted-index entry.
2. Reconcile the renewal-budget freshness-status strict INPUT_CHANGED vs ci-qualification PASS.
3. Execute the composed ESPC selective qualification via the incumbent route
   (--execute --select <subjectId> --limit 1 --receipt-dir .factory/evidence/<THIS-ACT-ROOT>),
   capturing genuine parent/F02/F08 phases; commit accepted receipt + index delta.
4. Extend ci-qualification.ts --mode check to the exact two-family cohort using the corrected guard.
5. Final gates: freshness-status --ref HEAD --strict --require <cohort IDs> exit 0;
   ci-qualification.ts --mode check --ref HEAD exit 0 reporting the bounded cohort.
