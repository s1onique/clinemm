# ALM-05 C8 W3b — frozen keyed correspondence manifest, D/E/R/T collectors, independent validator + adverse controls

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Item: `c8-correspondence-implementation`
Source commit: `c950b215f`
Test command: `~/.bun/bin/bun test tools/formal-verification/status/alm05.correspondence.validator.test.ts`
Result: **20 pass / 0 fail** (78 expect() calls)

## Delivered source

| Path | Role |
| --- | --- |
| `tools/formal-verification/verification/alm05.correspondence.manifest.ts` | FROZEN keyed machine-readable manifest: 22 Q keys (Q01..Q17 incl. Q03b/Q05b/Q05c/Q06b/Q06c), the 13 D subkeys verbatim, the 12 oracle columns, the frozen expected oracle fields per subkey, the 11 Elm refusal tags, per-key arm applicability + expected comparable facts, the frozen input roster. Separate CONTRACT — not a result. |
| `tools/formal-verification/verification/alm05.correspondence.collectors.ts` | FAIL-CLOSED D/E/R/T collectors: `collectAlm05DCorrespondence` (parses the actual oracle stdout; rejects non-zero exit, missing/duplicate/malformed/unknown subkey), `extractAlm05ElmRefusalReasonTags` + `extractAlm05TsHostPolicyRefusalReasons` + `collectAlm05ECorrespondence` (Elm authority vs TS projection, both ways), `collectAlm05ObservedRows` (R/T observation ingest, digest-bound). |
| `tools/formal-verification/status/alm05.correspondence.validator.ts` | INDEPENDENT comparator (V): accepts only from recorded structure — exact one row per required (arm,key); rejects missing / duplicate / foreign / stale / swapped / field-mismatch / fabricated-acceptance; D semantic guards `no_start_claim_unsound`, `forged_marker`, `false_refusal_class`. |
| `tools/formal-verification/status/alm05.correspondence.validator.test.ts` | SYNTHETIC contract-shaped positive + 15 independent adverse negative controls + collector fail-closed controls (all GREEN). |

## Positive controls (SYNTHETIC fixture — NOT accepted evidence)

- Manifest freeze: 22 Q keys present, unique; 13 D subkeys; 13 keys carry a D arm.
- SYNTHETIC positive: `buildAlm05ExpectedIndex()` rows validate with `reasons === []`, `accepted === true`.
- D collector on the ACTUAL committed C7 oracle stdout (`.../ACT-CLINEMM-ALM-05-C7-.../w3/oracle-rows-py.txt`, exit 0):
  13 rows, arms `{D}` only, Q01 `resultClass=POLICY_REFUSED`, `executed=not_executed`, `discpatch` etc. as emitted.
- E collector on the ACTUAL committed sources (`apps/vscode/elm/learn-decision-authority/src/Domain.elm`,
  `sdk/packages/shared/src/llms/tools.ts`): `vocabularyEqual=true`, `elmTagCount=11`; extracted Elm tag set ==
  the frozen `ALM05_ELM_REFUSAL_REASON_TAGS` (both directions).
- Joint positive: ACTUAL D rows + ACTUAL E row + SYNTHETIC R/T observations validate with zero reasons.

## Adverse negative controls — each refused for its INTENDED cause

| Control | Reason emitted |
| --- | --- |
| missing required row | `missing_row:R:Q01` |
| duplicate (arm,key) row | `duplicate_row:R:Q01` |
| foreign arm row (E:Q01 — not applicable) | `foreign_row:E:Q01` |
| foreign key row (R:Q99) | `foreign_row:R:Q99` |
| stale source digest | `stale_row:R:Q01` |
| swapped facts (Q01 carries Q02's) | `swapped_row:R:Q01<-R:Q02` |
| incorrect single fact | `field_mismatch:R:Q01` |
| fabricated acceptance metadata `{verified:true}` | `fabricated_acceptance:R:Q01` |
| unsound no-start claim (D Q06 executed=not_executed, dispatch=unknown) | `no_start_claim_unsound:D:Q06` |
| forged marker (POLICY_REFUSED w/o policy_refused presentation) | `forged_marker:D:Q01` |
| false refusal class (OPERATOR_DECLINED w/ policy_refused presentation) | `false_refusal_class:D:Q02` |
| invented equivalence (Q09 equivalenceClassifier=text_equality) | `field_mismatch:R:Q09` |
| unauthorized fallback executed (Q10) | `field_mismatch:R:Q10` |
| D collector: exit 3 / missing subkey / duplicate subkey | `oracle_exit_nonzero:3`, `oracle_missing_subkey:Q06_unknown_dispatch`, `oracle_duplicate_subkey:Q01_host_pre_dispatch_refusal` |
| E collector: renamed Elm tag | `vocabulary_missing_in_ts:hard_deny_renamed`, `vocabulary_missing_in_elm:hard_deny`, `vocabularyEqual=false` |

## Honest limitations

- The positive base is a SYNTHETIC, contract-shaped fixture and is NOT accepted evidence; it cannot
  manufacture native acceptance.
- The D/E arms use the ACTUAL committed C7 artifacts here; the FINAL joined D/E/R/V/T run on the final
  committed input roster is `c8-correspondence-run` (not claimed here).
- R/T facts in this implementation's tests are synthetic shapes; their real observation capture and
  the final comparable match/mismatch counts belong to `c8-correspondence-run`.
- No oracle output is imported into any runtime arm; the Elm authority stays the owner of the vocabulary.
- A fixed extractor defect was found and corrected during this item: the Elm `refusalReasonTag`
  declaration spans two column-0 lines (`refusalReasonTag :` then `refusalReasonTag reason =`), so the
  Extractor now skips column-0 definition lines and starts at the first indented `case` block.
