# 03 — W4 Dafny composition, correspondence and negative controls

## Model

* File: `tools/formal-verification/verification/sdt02c2.native-formatter-composition.dfy`
  (sha256 in `SHA256SUMS`). It `include`s the frozen C1-C2 model
  (`sdt02c1c2.revision-conditional-source-closure.dfy`), which includes the C1-C1 lifecycle
  model — so the 98 / 117 / 24-delta lineage is CONSERVED; predecessor models are not
  rewritten.
* Dafny 4.11.0.

## Mandatory obligations implemented

| ID | Realization |
| --- | --- |
| F1 | Exact UTF-16 code-unit encoding `Enc` (`%256`/`//256` LE bytes), `Dec` left-inverse, `DecEnc` + `F1_EncodingInjective`; positive astral-pair witness; negative witness distinct U+D800 / U+D801; cites inherited C2-F1 registry binding. |
| F2 | `DecideF` over `FObs` (`FEdits`/`FNoEdits`/`FNoResult`/`FObsCancelled`/`FFailed`) and `FRefusal`; lemmas `ProviderUnavailableNeverAdmits`, `NoEditsNeverAdmits`, `GatesAndValidityRequired`, `AdmittedRequiresAll`, `PositiveAdmissionPossible`. |
| F3 | `FEffectAdmitted`: `NewerRevisionIsRefused`, `NoAuthorityNoEffect`, `UnchangedRevisionAdmitted`. |
| F4 | `FLife`/`FEvent`/`FStep`/`FRun`: `F4_AtMostOnce` (providerRequests ≤ 1, mutationDispatches ≤ 1), `TerminalAbsorbsLateEvents`, `NoBlindRedispatch`, `IndependentOperationAdmissible`. |
| F5 | `MapRefusal` + `ProviderNoResultIsNotFormatted`, `NoEditsDistinctFromNoResult`, `AdapterOutcomeConserved`, `CancellationBeforeEffectDiffersFromIndeterminate`. |
| F6 | Scope/nonmutation conservation citing `C1F7_RunNeverWritesDisk`, `C2F1_DifferentPlanConflicts`. |

## Dafny verify / audit

| Gate | Command | Result |
| --- | --- | --- |
| verify | `dafny verify tools/formal-verification/verification/sdt02c2.native-formatter-composition.dfy` | **34 verified, 0 errors**, exit 0 (`w4/dafny-verify.log`) |
| audit | `dafny audit ...sdt02c2.native-formatter-composition.dfy` | **0 findings**, exit 0 (`w4/dafny-audit.log`) |
| version | `dafny --version` | 4.11.0 (`w4/dafny-version.txt`) |

Assumptions stated explicitly: inherited `GuardedHostPremise`; provider identity UNKNOWN;
SHA-256 collision-resistance assumed (no cryptographic injectivity claimed). No
`assume`/`axiom`/`verify false` shortcut (audit 0).

## Correspondence

* Oracle harness: `tools/formal-verification/verification/sdt02c2.correspondence-harness.dfy`
  → `w4/oracle-rows-c2.txt` (22 `SDT02C2_*` rows: 4 ENC, 11 ADM, 7 RMO).
* Production observed-rows emitter `w4/observed-rows-emitter.ts` calls the REAL
  `planIdentityKey`, `decideNativeFormatterAdmission`, `composeNativeFormatterRefusalOutcome`
  → `w4/observed-rows-c2.txt`.
* Result: **EXACT match, 22/22 rows** (`ORACLE_OBSERVED_22_EXACT_MATCH`; `observed-only.txt`
  / `oracle-only.txt` empty).
* Predecessor denominators preserved: C1 98 rows, C1-C1 117 rows, C1-C2 24-delta lineage all
  retained (frozen models included unchanged).

## Isolated negative controls (each mutates a DISPOSABLE copy, not live authorization; each exits 1)

| Control | Mutant | Result |
| --- | --- | --- |
| nc1 | `w4/nc1-encoding-utf8.mutant.ts` — old UTF-8 hashing collapses U+D800/U+D801 | `NC1_DEFECT_REPRODUCED`, exit 1 (`w4/nc1.log`) |
| nc2 | `w4/nc2-baseline-recapture.mutant.ts` — recapture live revision overwrites newer operator text | `NC2_DEFECT_REPRODUCED`, exit 1 (`w4/nc2.log`) |
| nc3 | `w4/nc3-false-success-promotion.mutant.ts` — promotes provider-absent/no-edits to committed/no_op | `NC3_DEFECT_REPRODUCED`, exit 1 (`w4/nc3.log`) |

## Incumbent formal/CQ registration

Not required by current policy for these models: the proof-coverage census guard
(`tools/formal-verification/status/proof-coverage.ts`) has **no caller** in any mandatory
gate (`bun run verify:repository-hygiene` / extension typecheck / Dafny verify/audit), and
the predecessor `sdt02c1c2` models are tracked unregistered while both host gates pass.
No second CQ infrastructure project was created; no registration edit was made.
