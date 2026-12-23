# W3 — Dafny successor model, proof audit, mutation campaign, executed correspondence

## Model identity (includes the frozen predecessor byte-exact by `include`)
- NEW: `tools/formal-verification/verification/aa0511c4.bounded-transform-eligibility.dfy`
  includes `aa0511c1.context-correspondence.dfy` (unchanged), which includes
  `aa0510.repository-inspection-workflow.dfy` (unchanged).
- Fresh pinned verify (dafny 4.11.0): **36 verified, 0 errors** (`w3/formal-verify.log`, EXIT=0).
- Proof audit / static no-bypass (`w3/no-bypass-audit.log`): NO_BYPASS_MATCHES across the C4 model,
  the C1 model and the AA-05-10 kernel (no assume / axiom / verify false / admit / trustMe).

## Contract roster → obligation mapping (C4 model)
- E1 eligibility gate is the incumbent `settings.actions.readFiles`:
  `E1_InspectJsonEligibilityGate`
- E1/E2 authorization independent of labels and documentation:
  `E2_LabelIsNeverAuthority`, `E2_DocumentedReadClassWithoutAuthorityRefuses`
- E3 missing/revoked/expired/foreign/protection failure stays fail-closed:
  `E3_CustodyFailureStaysClosed`
- E4 occurrence and terminal identity; publications vs RAW PHASE WRITES vs distinct committed waits;
  no extra admissions or terminals: `E4_EligibleOccurrenceAddsNoPublication`,
  `E4_IneligibleOccurrenceConservesCard`, `E4_RawWritesAreNotCommitedWaits`,
  `E4_NoExtraAdmissions`
- E5 non-target decisions, legitimate consent and containment unaffected:
  `E5_NonTargetDecisionsUnaffected`, `E5_TransformEligibilityGrantsNoResourceAuthority`,
  `E5_TransformDoesNotAuthorizeShell`
- E6 bounded schema/output/processing/disclosure and truthful error/truncation:
  `E6_OutputIndependentOfEligibility`, `E6_ResourceFieldRefused`, `E6_MalformedIsHonest`,
  `E6_TruncationIsHonest`, `E6_NoAcquisitionClaim`
- E7 complete equivalent workflow and measurable interaction accounting including setup;
  no fabricated improvement: `E7_NoImprovementClaimOnIncompleteOrUnprotected`,
  `E7_SetupIsCounted`, `E7_PreparationIsNotCompletion`
- E8 historical context counterfactual/unobservable classification preserved:
  `E8_CounterfactualStaysCounterfactual`, `E8_UnobservableStaysUnobservable`

## Non-vacuity witnesses (14 model methods)
`Witness_AuthorizedBoundedTransformDomain`, `Witness_PermissionDisabledRefuses`,
`Witness_LegitimateRefusalPreserved`, `Witness_MalformedInputIsHonest`,
`Witness_OversizedOrResourceFieldRefused`, `Witness_ForeignOwnerRefuses`,
`Witness_ReplayIsNoOp`, `Witness_NonTargetDecisionPreserved`,
`Witness_EqualCompletedOutput`, `Witness_UnobservedWaitsAreNotClaimed`,
`Witness_MeasuredPairedImprovement`, `Witness_PreparationIsNotMeasuredImprovement`,
`Witness_CounterfactualStaysCounterfactual`.

## Executed semantic mutation campaign (`w3/mutants.log`, 9/9 REJECTED, restore clean)
| Mutant | Obligation attacked | Result |
|---|---|---|
| m1-metadata-as-authority | read-class label decides instead of settings | REJECTED (exit 4, 6 errors) |
| m2-invalid-scope | unclassified tool becomes eligible | REJECTED (exit 4, 1 error) |
| m3-missing-permission | eligibility ignores absent readFiles | REJECTED (exit 4, 3 errors) |
| m4-identity-replay | duplicate occurrence reprocessed | REJECTED (exit 4, 2 errors) |
| m5-output-depends-on-eligibility | material output becomes eligibility-dependent | REJECTED (exit 4, 2 errors) |
| m6-terminal-measurement-conflation | raw phase writes become committed waits | REJECTED (exit 4, 1 error) |
| m7-fabricated-improvement | improvement no longer requires completion | REJECTED (exit 4, 2 errors) |
| m8-protection-loss | custody failure can still read | REJECTED (exit 4, 5 errors) |
| m9-historical-promotion | counterfactual claimed correlated | REJECTED (exit 4, 1 error) |
Restore: unmutated model re-verified clean (36 verified, 0 errors).

## Frozen predecessor correspondence re-executed on this exact subject
- `dafny translate js --include-runtime aa0511c1.correspondence-harness.dfy` → EXIT=0, 1 verified.
- Executed by node (NODE_PATH=tools/formal-verification/node_modules) → `w3/oracle-rows.txt` (40 rows).
- Observed rows re-produced from the frozen C1 custody roster + real production kernel over inert
  fixtures + independent contract implementation → `w3/observed-rows.json` (40 rows).
- Comparator `aa0511c1.correspondence-check.ts` → `w3/correspondence-receipt.json`:
  40/40 required keys, 0 missing / 0 extra / 0 duplicates / 0 mismatches;
  perturbation controls **10/10 DETECTED**; verdict `AA0511C1_CORRESPONDENCE=PASS`.

## Honest limits
- Proofs establish declared model properties only; they do not prove OS enforcement or past-incident
  authorization.
- MODEL-ONLY fields (Occ.decisionAgrees / Occ.evidenceComplete; decisionRecordPresent) are reported
  separately and never counted as production matches.
- No C4-specific new oracle rows beyond the re-executed C1 campaign were added this cycle; the C4
  observed-row producer/comparator of the new contract seam is NOT_CONCLUDED (see terminal report).
