# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — Terminal Report

Canonical guards, abstract exclusion and executed protection coverage.

## Entry / qualification subject

- ENTRY_HEAD=0d7f698b600c16730477c5cf0e2f5311902b6972
- ENTRY_TREE=e692978596e194748e651648b04c13554c2bebb4
- (Prompt's expected c2ebaab5…/74671c44… predate the local rebase; predecessor blobs reconciled by content.)
- QUALIFICATION_SUBJECT_HEAD=f9477707123c28924703d034d15abe3a491d7c93
- QUALIFICATION_SUBJECT_TREE=f5ceb57e0bbc4513fdbc9c0b2e715bc0f4ce3abf
- SOURCE_COMMIT_1=bacfd5477fdf33fb0c2d65a69b1dce79db0d6d7c (registry, producer, P09 sidecar, gate, tests)
- SOURCE_COMMIT_2=f9477707123c28924703d034d15abe3a491d7c93 (producer binds witness-emitted event bytes)

## Delivered source (this ACT)

- `tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.ts` (new): registered three-obligation
  producer/validator spec table (witness suite, real config, exact suite totals, required cases, required named
  assertions, event env/role, required effects, governing source digests, scope statements).
- `tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.produce.ts` (new): fresh-owned output
  dir, run-id whitelist, expected HEAD/TREE, tracked-clean + frozen-model checks, per-suite
  `vitest --config … --reporter=json --outputFile`, raw report/log/event digests, detail + receipt, fail closed.
- `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts`: additive
  test-only RP-14 effect observer sidecar (`AA01C3C4C1_RP14_EFFECT_OUT`), no assertion relaxation.
- `tools/formal-verification/gate/vtk-qualify.ts`: structural preflight (contract/registrations/ownership/
  dispositions, ZERO executed credit; `coveredFamilyList` default `[]`), canonical non-mutant record validation
  (`validateAa01NonMutantRecords`), concrete-kill extraction (`aa01AcceptedConcreteKills`), evidence-derived
  coverage (`deriveAa01ExecutedCoverage` / `assertAa01ExecutedCoverage`), final adjudication requiring validated
  records + concrete kills and failing closed on absence.
- `tools/formal-verification/verification/aa01c3c4.production-mutants.ts`: non-mutant protection subphase for
  full-roster runs.
- `tools/formal-verification/gate/vtk-qualify.test.ts`: bounded RED/GREEN set; 133 cases total (128 baseline).

## Fresh W1 execution (committed tracked-clean subject)

- Attempt 1 (`c7c2run1`, `w1-nonmutant-run1`): FAILED closed with ARTIFACT_PREEXISTING on the witness-emitted
  event artifacts; partial output preserved. Cause repaired in source commit 2 (`f9477707`).
- Attempt 2 (`c7c2run2`, `w1-nonmutant-run2`): exit 0, `AA01C3C4C1_NON_MUTANT_RECORDS=PASS`; 3 records:
  - RP-08-PENDING-CONSERVATION → VERIFIED_ACTUAL_GUARD (M08), suite 12 total, RP08-1/RP08-2 passed.
  - RP-14-FRESH-OCCURRENCE-ADMISSIBLE → VERIFIED_ACTUAL_GUARD (M20b), suite 13 total, A09-10/11/12 passed.
  - RP-03-BLOCKED-ASK-SEPARATE → ABSTRACT_ONLY_EXCLUSION (M03,M13,M21), suite 51 total, 11 required cases passed.

## Scoped canonical replay + rehashed controls (`w1-replay.log`)

- 3/3 actual records accepted through `validateAa01NonMutantRecords` with independently supplied subject.
- Credited families: M03,M08,M13,M20b,M21 (5 of 23). Fresh concrete kills: 0.
- Partial-evidence adjudication: REJECTED at `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY` (18 missing).
- 8 rehashed contradiction/omission controls (owned copies): all rejected at the named boundary
  (`AA01_NON_MUTANT_EFFECT`, `AA01_NON_MUTANT_REPORT`, `AA01_NON_MUTANT_DETAIL`).

## Source gates (committed subject, tracked clean)

- `bun test tools/formal-verification/gate/vtk-qualify.test.ts` → 133 pass / 0 fail.
- `apps/vscode` lint (biome + proto-lint) → exit 0.
- `apps/vscode` check-types (protos + tsc + compat + webview) → exit 0.
- `bun run verify:repository-hygiene` → PASS (20703 tracked paths, 0 ephemeral root fixtures).

## Scope / status

- No new product behaviour, no formal-model change (SHA-256 `31a00ddc…` conserved), no full mutation rerun,
  no six-SP integration. Parent AA01 remains D6. LIVE_STATUS=NOT_LIVE. No VSIX built or installed.
