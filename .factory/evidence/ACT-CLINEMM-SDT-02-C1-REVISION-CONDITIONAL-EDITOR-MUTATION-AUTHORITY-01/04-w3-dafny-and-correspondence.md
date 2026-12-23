# W3 — Dafny formal qualification + correspondence + negative control

## Model

`tools/formal-verification/verification/sdt02c1.revision-conditional-editor-mutation.dfy`
(self-contained; additive; no frozen model changed).

- Pure relation mirrors the TS production code:
  `Decide` = `decideRevisionConditionalAdmission`,
  `Classify` = `classifyRevisionConditionalOutcome`, plus a lifecycle `Step`/`Run`.
- The **receiving-side guarded-host premise** is an explicit external premise
  (`GuardedHost: e.hostAccepted ==> !e.versionMovedAtEffect`), proved by the
  installed-host source proof (see 02-w0-host-contract.md), NOT by Dafny.
- No `assume` / `axiom` / `verify false` shortcuts.

### Theorems

| Id | Lemmas | Property |
| --- | --- | --- |
| F1 | F1_AdmittedConservesAuthority | subject + authority conservation on admission |
| F2 | F2_ExactRevisionConditionalAdmission, F2_StaleNeverAdmitted | exact revision-conditional admission; never substitute current version |
| F3 | F3_AdmittedProposalValidated | validated bounded proposal |
| F4 | F4_StepPreservesInv, F4_RunFromPreservesInv, F4_RunPreservesInv, F4_TerminalAbsorption, F4_LateCancelConservesCommit, F4_AtMostOneDispatch | single admission / late-event conservation |
| F5 | F5_RefusalNoMutation, F5_PreEffectCancelNoMutation | nonmutation of pre-effect rejection/cancel |
| F6 | F6_CommittedImpliesAccepted, F6_NoOpImpliesAccepted, F6_AmbiguousNotProof | terminal truth |
| F7 | F7_NoDiskWrite, F7_LogicalEffectNeverSaves | buffer/disk nonconflation |

Nonvacuous witnesses (positive admission + every terminal): WitnessValidCommittedEdit,
WitnessValidNoOp, WitnessChangedRevisionBeforeEffect, WitnessSameUriDifferentIncarnation,
WitnessRefusedAuthority, WitnessInvalidProposal, WitnessCancelledBeforeDispatch,
WitnessDuplicateSubmission, WitnessLateCancelAfterCommit, WitnessAmbiguousAcknowledgement,
WitnessGuardedHostRejectsMovedVersion.

### Verify result

- Dafny **4.11.0** (`/run/current-system/sw/bin/dafny verify`): **43 verified, 0 errors**, exit 0.
  Log: `w3-dafny-verify.log`.

## Correspondence (executed)

- Oracle: `tools/formal-verification/verification/sdt02c1.correspondence-harness.dfy`
  compiled+run (`dafny run --target:py`) → 98 `SDT02C1_ROW` rows over the full
  admission boolean space (32), two refusal rows, and the full effect-observation
  space (64). Saved: `w2/oracle-rows.txt`.
- Observed: `w2/observed-rows-emitter.ts` imports the REAL production decision
  code (`apps/vscode/src/sdk/revision-conditional-editor-mutation.ts`), emits
  98 `SDT02C1_OBS` rows. Saved: `w2/observed-rows.txt`.
- Comparator `w2/compare-rows.py --selftest` → **CORRESPONDENCE_PASS**,
  oracle_rows=98 observed_rows=98 matched=98 problems=0,
  SELFTEST_ALL_REJECTED=True (7 sensitivity mutations rejected: missing/extra/
  duplicate row, admission mismatch, outcome mismatch, stale-vs-indeterminate,
  malformed). Receipt: `w2/correspondence-receipt.json`.

## Isolated negative mutation control

`apps/vscode/src/sdk/sdt02c1.correspondence-mismatch.mutation.ts` (named
`*.mutation.ts`, NOT in the default GREEN suite). It compares the verified
oracle row (`admitted=false|refusal=stale_revision`) against a DISPOSABLE copy
of the pure decision that IGNORES the expected revision. Executed:
exit 1, `CORRESPONDENCE_MISMATCH_DETECTED oracle=admitted=false|refusal=stale_revision mutant=admitted=true|refusal=none production=admitted=false|refusal=stale_revision`
— the correspondence gate is discriminating. No live host authorization changed.
