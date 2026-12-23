# W3 Dafny successor model, oracle and executable correspondence

## Model (reuses the frozen predecessor byte-exact by `include`)
- `tools/formal-verification/verification/aa0511c1.context-correspondence.dfy`
  includes `aa0510.repository-inspection-workflow.dfy` unchanged (frozen predecessor, byte-exact custody).
- Fresh verification: 46 verified, 0 errors (`w3/formal-verify.log`, EXIT=0).
- Harness `aa0511c1.correspondence-harness.dfy`: 1 verified, 0 errors (`w3/harness-verify.log`, EXIT=0).

## Theorem roster -> obligation mapping
- C1 Context identity and provenance: `C1_ContextIdentityAndProvenance`
- C2 Counterfactual separation: `C2_ResultAgreementIsNotEquivalence`, `C2_MissingContextIsNeverPromoted`, `C2_CounterfactualIsNeverHistorical`
- C3 Roster conservation: `C3_RosterConservation`, `C3_LabelMembership`, `C3_NoDoubleCounting`, `C3_UnresolvedRemainExplicit`
- F1/F2 no authority; identity associated: `F1_InspectionConfersNoAuthority`, `F1_DiagnosticsDoNotAlterDecisions`, `F2_IdentityRemainsAssociated`
- F3 revocation/expiry/owner/replay + terminal accounting: `F3_RevokedStaysUnreadable`, `F3_ExpiredEpochStaysUnreadable`, `F3_OwnerInvalidationStaysUnreadable`, `F3_ReplayIsANoOp`, `F3_TerminalAccounting`
- F4 scope/protection: `F4_ScopeAndProtectionConserved`, `F4_MissingProtectionIsNotAvailable`
- F5 bounded truthful results: `F5_InheritedKernelIsTruthfulAndBounded`, `F5_MalformedInputIsTruthfulError`, `F5_TruncationIsTruthful`
- F6 bounds; untrusted evidence is data: `F6_InadmissibleInputIsRefused`, `F6_UntrustedEvidenceIsNotAuthority`
- F7 no additional shell/network/filesystem authority: `F7_NoAdditionalAuthorityOrEffect`
- F8 cardinality and interaction accounting incl. setup: `F8_NoReductionOnMissingOrIncomparable`, `F8_SetupInteractionsAreCounted`, `F8_NoReductionWhenAuthorityOrProtectionDiffers`
- F9 evidence truthfulness; proof != OS enforcement: `F9_ModelNeverClaimsOsEnforcement`, `F9_UnavailableContextNeverBecomesCorrelated`
- Non-vacuity witnesses (methods): `Witness_MatchingContextIsCorrelated`, `Witness_MismatchedContextIsCounterfactualOnly`, `Witness_UnavailableContextIsUnavailable`, `Witness_LegitimateRefusalIsPreserved`, `Witness_RetainedNecessaryInteraction`, `Witness_EquivalentCompleteWorkflowImproves`, `Witness_TruthfulFailure`, `Witness_BoundedOutput`

## Proof audit / static no-bypass
- `w3/no-bypass-audit.log`: 0 matches for assume/axiom/verify false in model, harness and included predecessor.

## Executed sensitivity / mutation campaign (`w3/mutants.log`, 8/8 rejected)
- m1-context-conflation -> exit 4 (5 errors)
- m2-unsupported-certainty -> exit 4 (3 errors)
- m3-fabricated-row -> exit 4 (1 error)
- m4-protection-loss -> exit 4 (1 error)
- m5-terminal-cardinality -> exit 4 (2 errors)
- m6-omitted-setup -> exit 4 (1 error)
- m7-non-equivalent-output -> exit 4 (1 error)
- m8-fabricated-reduction -> exit 4 (2 errors)
- Restore: the unmutated model re-verified clean (46 verified, 0 errors; `w3/formal-verify.log`).

## Compiled oracle + executed correspondence
- backend: `dafny translate js --include-runtime` (`w3/oracle-translate.log`), executed by node v22.22.3
  with NODE_PATH=tools/formal-verification/node_modules (needed for bignumber.js); `w3/oracle-rows.txt` (40 rows).
- observed rows: `aa0511c1.correspondence-observe.ts` -> `w3/observed-rows.json` (40 rows) from three
  independent seams: custody roster (25 keys), real production structured-data-inspection kernel over
  inert fixtures (7 rows), independent contract implementation (5 witness + 3 interaction rows).
- comparator `aa0511c1.correspondence-check.ts` -> `w3/correspondence-receipt.json`:
  40/40 required keys, 0 missing / 0 extra / 0 duplicates / 0 mismatches; perturbation controls 10/10 DETECTED
  (occurrence identity, context label, evidence class, outcome promotion, oracle conflation,
  output status, output truncation, interaction improvement, roster coverage gap, duplicate occurrence).
- verdict AA0511C1_CORRESPONDENCE=PASS.

## Honest limits
- Formal verification establishes properties of the declared contract only.
- Executable correspondence is over held evidence + inert fixtures; it is not LIVE and not OS enforcement.
- MODEL-ONLY dimensions: Occ.decisionAgrees / Occ.evidenceComplete are model inputs; the
  occurrence decision record is observed separately as decisionRecordPresent, never as an oracle field.
