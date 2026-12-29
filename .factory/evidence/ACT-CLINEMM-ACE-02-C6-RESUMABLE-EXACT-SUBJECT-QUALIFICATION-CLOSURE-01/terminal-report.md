# ACT-CLINEMM-ACE-02-C6 — terminal report

**Disposition: D2 — ACE02_C6_BOUNDED_EXECUTABLE_QUALIFICATION_RESIDUAL**

SOURCE_QUALIFICATION=OPEN. PRODUCTION_DELTA=NONE. CORPUS_DELTA=NONE.
EXISTING_COMMITTED_FORMAL_MODEL_DELTA=NONE.

## 1. Admission and custody

| Fact | Value |
| --- | --- |
| checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| branch | `main` |
| admitted HEAD (C5) | `18111a372276e6695e9def4d7f266508008c87e7` |
| admitted tree (C5) | `c9f03326fa254d47515d8c5a4e9511132e6e663f` |
| C5 comparator sha256 | `5c5394449b226855a11ef7f73aa5234a8057cf98a2a0671accf79c4bca0ba357` (unchanged at C6 end) |
| admitted C5 draft harness sha256 | `dea152da3dcd8a949ac82e38552cef193775a42b1b04725ab0c4bfafc14a2fd8` (modified under explicit C6 authority) |
| protected stash | `stash@{0}` (`SEP01-baseline-vscode`) preserved, unmanipulated |
| foreign worktrees | 4 pre-existing prunable worktrees preserved |

No reset, checkout, clean, stash manipulation or push was issued.

## 2. Committed C6 increments

| Commit | Content |
| --- | --- |
| `06228c3d5151b00d7f57a5d1aa0ef5ccc9f646b0` | W1a: L2 lemma body correction + `risk_v2_structured_strengthen` provenance (distinct constructor, rendering, invariants L10-L13) |
| `aa1ed4a672a159172e124dc10c4b4e6a32373a71` | W1b: additive C6 qualifying admission entrypoint, control fixture child, controls runner |
| `097d10d430ddec21df7c46f7d4c088fa1dda9071` | W1b: condition-level empty-roster ablation site |
| `799c5c715ed7ac2572a74d688560a852a518ed17` | W1b: guard-cluster ablation for the redundant empty-roster guards |
| `438b7be69cd68f577a1a502302ab59ae478e61d8` | W3b: genuine C5/C6 semantic mutation campaign (11 mutants) |
| `6f53aa0e781331a7c9da9cf2c7dce96f735d82a0` | W2: compiled-oracle runner + declared-schema manifest derivation |

Working HEAD at report time: `6f53aa0e781331a7c9da9cf2c7dce96f735d82a0`, tree `940459dd08d565a09746536b887453fa0463014a`.

## 3. R1 — receipt admission (CLOSED, attested)

RED (unchanged C5, qualifying mode, isolated invalid fixtures): `normalPass=true`,
`admissionErrors=0`, `expected=6`, `matched=6`, `mismatched=0`, exit 0 — reproduced for the
substituted child executable, the empty source roster and the relabeled historical
selfqualification fixture.

GREEN/controls: `w1/admission/admission-controls.json` — 17 controls, `allExpectationsMet=true`,
legitimate fixture exit 0, every invalid copy rejected with its own intended first admission error.

Necessity: `ablate-executable-identity` and `ablate-argv-identity` are single-site necessary
(ablated exit 0, byte-identical restore, restored exit 1). The empty-source-roster rejection is
doubly guarded and is reported honestly as a guard **cluster** (neither single site suffices) —
ablated exit 0, restored exit 1. `allAblationsNecessary=true`.

## 4. R2 — formal (verify / audit / mutation CLOSED)

- `dafny verify tools/formal-verification/verification/ace02c5.correspondence-harness.dfy`
  -> **15 verified, 0 errors, exit 0**.
- `dafny audit` on the same file -> **0 findings**.
- Frozen C2 mutants renewed (`w3-c2-mutants-renewal.json`): **13/13 killed**, baseline 40
  verified, `restoreByteIdentical=true`.
- New C5/C6 mutants (`w3-c6-mutants.json`): **11/11 killed**, survived 0, invalid 0,
  baseline/post-restore 15 verified, `restoreByteIdentical=true`.
- No `assume` / `axiom` / `verify-false` in the harness.

## 5. R3 — capture and compiled oracle (RESIDUAL)

Executed:
- `dafny run --target:py tools/formal-verification/verification/ace02c5.correspondence-harness.dfy`
  -> exit 0, signal null, measured emission count **16**, rows sha256
  `bf778c1ca67a7a3899caa64d9efc7b485aedbbd702847911a720aea7039e39f9`
  (`w2/c6-oracle.receipt.json`, `w2/c6-oracle.rows.jsonl`).
- Manifest derived from the DECLARED schema (`w2/manifest-derivation.json`):
  `declaredFields 107` + `runtimeOnlyFieldsDeclared 6` = **declaredEntryCount 113**,
  **declaredKeyCount 24**, `oracleOnlyIgnored 6`; alias vocabulary canonicalised
  (`boolean->bool`, `number->int`).
- Gap measured with the unchanged C5 comparator in DIAGNOSTIC mode
  (`w2/gap-diagnostic.verdict.json`): `expected 113`, `admittedRuntimeEntries 113`,
  `admittedOracleEntries 16`, `matched 3`, `mismatched 0`, `admissionErrors 34`.

**Precise residual.** The compiled oracle is missing **110 of the 113** declared entries and
emits **13 undeclared** ones. Oracle-on-declared intersection is exactly
`Q2_quote_token.decisionTypedEvidence`, `Q2_faithful_positive.decision`,
`Q2_faithful_positive.source`. The oracle keys/field names currently emitted
(`Q2_promotion_positive`, `Q2_hard_floor_withheld`, `branchParserProven`,
`branchStructureCaused`, `branchModeAllOpaque`, `sourceTypedEvidence`,
`dispositionTypedEvidence`, ...) do not match the declared schema. Per-family
expected/matched: `N02/Q2` 17/3; every other family 0 matched.

The runtime side (retained C4 captures) already covers the derived denominator exactly
(113 admitted), so the whole remaining c6-capture gap is harness `Main` projection coverage
plus key/field-name alignment. That extension is unstarted.

## 6. R4 — correspondence, gates and seal (NOT REACHED)

Not executed: fresh runtime children bound to a C6 qualifying subject, the C6 qualifying
entrypoint over the real panel, actual-panel intended-cause controls, focused ACE-02/C1-C4
and C5/C6 regressions, scoped Biome, the host-verified `repository-hygiene` and
`extension-typecheck` gates, and the final seal. No correspondence verdict exists.

## 7. Honest evidence classification

- `verify` / `audit` receipts are actual tool executions on the committed harness bytes.
- Mutation kills are actual `dafny verify` child failures whose diagnostics name the intended
  lemma range; no survivor and no invalid companion was recorded.
- The admission controls run on **explicitly invalid control fixtures**: machinery evidence,
  not production correspondence.
- `EFFECTIVENESS` is inherited/reconfirmed only for the existing C2/C4 synthetic-real F01
  experiment, whose premises are unchanged; no new effectiveness campaign was run.
- `LIVE=NOT_OBSERVED`, `MODEL_ADOPTION=NOT_OBSERVED`, `INSTALLED_ARTIFACT=UNBOUND`,
  `OS_STARTS=NOT_OBSERVED`, `WAIT_REDUCTION=NOT_MEASURED`.

## 8. Reopen conditions for the residual

1. Extend `ace02c5.correspondence-harness.dfy` `Main` to emit the 113 derived declared
   entries with the declared key and field names, then re-run verify, audit and the C6
   mutant campaign (the harness bytes change).
2. Re-run the compiled oracle; require oracle-on-declared = 113 with zero extras.
3. Produce fresh runtime children (AgentRuntime -> SdkInteractionCoordinator -> approval
   callback -> `run_commands` -> CommandJobManager) covering N01, N06/Q3, N08,
   N02/P02/P04/Q1/Q2/N10, F02 both arms, F04, F03 and reconfirmed F01, bound to the C6
   qualifying subject.
4. Run the C6 qualifying entrypoint over the real panel plus the actual-panel
   intended-cause controls, then the gates and seal.

