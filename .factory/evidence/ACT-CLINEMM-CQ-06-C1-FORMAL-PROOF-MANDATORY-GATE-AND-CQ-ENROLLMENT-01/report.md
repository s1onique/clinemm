# ACT-CLINEMM-CQ-06-C1 — formal proof mandatory gate and CQ enrollment

TERMINAL_DISPOSITION: D2 CQ06_C1_IMPLEMENTATION_OR_QUALIFICATION_PARTIAL

Subject: entry 70e08d6210213a5df286e4a6ed747a45dbb6ac8b / b3902d3ac4fb28f4d2d7b88185b03a81b7879f25.

## Implemented and verified (committed)

1. c391600e1 — W3 test-health causal repair (freshness-status.test.ts).
   - C03: isolating input added (documented LEGACY_INDEX_OVERRIDE, same pattern as Q05/C01/C02/C07);
     added C03L pinning LIVE index: accepted successor subject b0108faa… absent ⇒ baseline invalid,
     sourceFreshness stays CHANGED, typed reasons preserved (ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE,
     KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE, INPUT_CHANGED), applicability UNKNOWN — never STALE/CURRENT.
   - C05/IT3: isolating input added — evaluate the REAL VTK-10-02 MANIFEST + acceptance evidence against the
     immutable Git tree of the commit that recorded it (dynamic `git log -1`; no hardcoded SHA, no synthesized
     bytes). There the recorded digests match and the uncommitted compiled artifact is the only gap.
     Added C05L pinning LIVE HEAD drift (7 recorded inputs) as CHANGED, never compiled CURRENT.
   - Result: freshness-status.test.ts 44 pass / 0 fail (was 39/3). ci-qualification.test.ts 14/0 unchanged.

2. 440649ec4 — W1 canonical proof-coverage census guard (status/proof-coverage.ts + test).
   - discovery = whole tracked tree (`listBlobPaths(".")`); roles NEGATIVE_CONTROL / FROZEN_HISTORICAL /
     ACTIVE_MODEL / UNCLASSIFIED; fail-closed gap codes POPULATION_UNOBSERVABLE, POPULATION_EMPTY,
     NO_ACTIVE_PROOF_POPULATION, PROOF_INPUT_UNCLASSIFIED, PROOF_ROUTE_MISSING, CQ_ENROLLMENT_MISSING.
   - CQ edge derived from incumbent buildRegistrations(); family identity + duplicate reporting.
   - RED/GREEN: W1-03 RED (new canonical proof refused) / W1-04 GREEN (enrolled seam passes).
   - Result: 10 pass / 0 fail.

## Measured census at 440649ec4 (proof-coverage-summary.json)

trackedDfy 389 = ACTIVE_MODEL 174 + NEGATIVE_CONTROL 111 + FROZEN_HISTORICAL 104 + UNCLASSIFIED 0.
unroutedActive 152 (no referrer inside the bounded scan — scan was bounded to gate/kernels.ts for speed;
this count is NOT a claim that those proofs are orphaned). unenrolledActive 163 (no incumbent CQ subject/scope).
duplicateFamilyIds 64 (aliases reported, never double counted). ok=false with gaps PROOF_ROUTE_MISSING,
CQ_ENROLLMENT_MISSING — the real disconnect is measured, not hidden.

## NOT done (exact remaining obligations)

- W2: gate enrolment of the ACT-local families (AA-02..AA-05, HAA-04/05, DHP, CCC, CFP, SDT, ESPC, TDP, VCC,
  BRQ, VTK-CA) into the incumbent gate roster with executable selection; no Dafny proof re-execution was done.
- W4: aggregate fail-closed mandatory consumer (still the frozen single scope vtk-kernel.renewal-budget /
  RENEWAL_BUDGET_PROOF_RECEIPT); the workflow was not changed.
- W5: genuine Dafny qualification and accepted CURRENT receipts for every required scope at a final subject.
  ci-qualification --mode check still exits 1 (FAILED) for the frozen mandatory scope.
- G09: remote required-check enforcement remains LIVE_UNOBSERVABLE (ruleset 21037630 has only non_fast_forward;
  classic branch protection requires auth). OPERATOR_HANDOFF_REQUIRED.

EVIDENCE_KIND: EXECUTED (tests, status CLI, hygiene, typecheck) + STRUCTURAL. No synthetic evidence presented
as installed/live behaviour. No runtime/production delta (tools/formal-verification/status only).
