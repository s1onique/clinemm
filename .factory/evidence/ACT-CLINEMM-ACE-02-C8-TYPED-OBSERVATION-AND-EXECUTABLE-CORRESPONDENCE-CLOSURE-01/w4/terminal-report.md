# ACE-02-C8 — terminal report

ACT: `ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01`
Decision: **D1 — ACE02_C8_TYPED_OBSERVATION_AND_EXECUTABLE_QUALIFICATION_CLOSED**
Scope of the closure: **SOURCE_QUALIFICATION = CLOSED on the declared finite panel only.**

## Subject identities

- Admission commit (W0 preparation): `e89160fb856e4bfeb40b38cbbc2f158d493c8574`.
- W0/W1 (capture + defect reproduction + roster): `6aabeb073`.
- W2 (typed occurrence manifest, adapter, verify/audit, compiled oracle): `384462ac3`,
  reconciliation `1ab12d3ec`.
- W2c (fresh semantic mutation campaign): `b837968c8`.
- W3 (strict executable correspondence + sensitivity controls): `97e036f75`.
- Qualifying source subject (biome-formatted ACT-owned tools, bound receipts renewed):
  `d727ad19643ddda9860e7fa6b0a0707bd9bed273`.
- The evidence-only seal commit that contains this report and `SHA256SUMS` is recorded in the
  ledger attestation and in the session readback (no self-referential SHA is written here).

## Denominators (discovered from the frozen roster)

| Quantity | Value |
| --- | --- |
| declared_runtime_occurrence_count | 16 (7 N01, 3 N06, 2 F02 arms, 4 F03 arms) |
| occurrence-fields (total) | 360 |
| EXACT_FORMAL (E) | 265 |
| FORMAL_RELATION (V) | 12 declared relations / 61 declared evaluations |
| RUNTIME_EVIDENCE (T) | 95 |
| distinctExactPredictions | 34 |
| requiredRuntimeEvidenceFields | 17 |

Historical reconciliation: 119 C7 pair dispositions preserved — 96 preserved unchanged C6
qualifying, 18 superseded by concrete C8 occurrences, 1 C7-superseded non-C8, 4
equivalent-measured oracle-only. All 54 C7 template entries reconciled (`unmapped = 0`); the
"42 runtime-only" proposal was rejected and no safety/lifecycle quantity was exempted.

## Executed results

| Contract | Result |
| --- | --- |
| FullDeclaredRuntime = FullAdmittedRuntime | 16/16 occurrences, 0 missing, 0 extra, 0 duplicate keys, strict duplicate-decoded-key parser, projection field set == declared field set |
| DeclaredE = CompiledOracleE | 265/265 equal to the compiled `C8Oracle` rows (type and value), 0 extra oracle rows |
| DeclaredV | 61/61 declared evaluations satisfied by the compiled `C8RelationOracle` child run (`dafny run --target:py --main-method C8RelationOracle`, exit 0) over the generated observed trace; declared roster == evaluated roster exactly |
| DeclaredT | 95/95 typed, unique and identity-bound (unique `toolCallId`) |
| Provenance | manifest adapter digest and oracle-receipt rows digest enforced on the path |

Sensitivity: **22 declared controls, 22 rejected, 22 rejected by their intended cause**
(`w3/ace02c8.correspondence-controls.json`), each staging a mutated copy of the frozen inputs
and running the same qualifying runner. Covered causes: duplicate decoded key, null N01/N06
counters, fabricated counter, dropped exact field, extra occurrence, missing F02 arm,
duplicate case key, wrong-type T value, substituted tool-call identity, dropped/duplicated/
substituted oracle rows, runtime-only reclassification of a safety quantity, stale adapter
digest, oracle rows digest drift, and six V controls that fail the specific compiled relations
(`R_CorrelationRefusalZeroAdditional`, `R_SchemaBoundaryDistinctFromAuthority`,
`R_NeutralPairComplete` x2, `R_ValidControlObserversAttached`,
`R_NeutralPairSameReceivedSubject`).

Formal gates (W2b): `dafny verify` 15 verified / 0 errors; separate `dafny audit` 0 findings.
Mutation coverage: **fresh** 15/15 killed at the intended lemma with byte-identical restoration
and restored verify 15/0 + audit 0 findings (`w2/ace02c8.mutants.receipt.json`); **inherited**
C7 fresh 13/13 + 11/11 receipts retained for unchanged bytes only.

Final gates (W4): focused suites with explicit selection — C8 witness 2 passed, C2 causal
receiving + C4 panel receiving 22 passed, core `ace02.direct-argv-admission` 31 passed, zero
skips; scoped biome on the six ACT-owned C8 tool files clean (`Checked 6 files ... No fixes
applied.`), after one formatter-only pass whose bound receipts were renewed. See
`w4/ace02c8.w4.gates.receipt.json`.

## Deltas

- PRODUCTION_DELTA = NONE
- CORPUS_DELTA = NONE
- EXISTING_FORMAL_MODEL_DELTA = NONE
- C8 additive delta: `tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy`
  (verified adapter + 12 relations + 14 lemmas), six ACT-owned evidence tools
  (`ace02c8.manifest.ts`, `ace02c8.verify-receipt.ts`, `ace02c8.oracle-runner.ts`,
  `ace02c8.mutants.ts`, `ace02c8.correspondence.ts`, `ace02c8.correspondence-controls.ts`),
  the ACT-owned witness `apps/vscode/src/sdk/__tests__/ace02c8.typed-observation.witness.test.ts`,
  the narrow reviewed `.gitleaks.toml` C8 exception, and this C8 evidence directory.

## Preserved / inherited

- C6 original 222-entry seal and the C7 frozen inputs are preserved untouched.
- Inherited F01 measured strict reduction (R 1→0, cards 0→0) is preserved; no new
  effectiveness claim is made.

## Explicitly not claimed

LIVE=NOT_OBSERVED, MODEL_ADOPTION=NOT_OBSERVED, OS_STARTS=NOT_OBSERVED,
WAIT_REDUCTION=NOT_MEASURED, INSTALLED_ARTIFACT=UNBOUND, containment independent/UNKNOWN.
No packaging/VSIX, installation, GUI launch, dogfood or push was performed.
The repository-hygiene and extension-typecheck obligations remain separate ledger items.
