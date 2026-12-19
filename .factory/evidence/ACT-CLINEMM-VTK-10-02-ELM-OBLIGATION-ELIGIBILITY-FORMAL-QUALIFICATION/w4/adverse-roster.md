# W4 — Adverse discrimination roster (FROZEN before execution)

Runner: `tools/formal-verification/verification/vtk10.elm-eligibility.adverse.ts`.
All mutations are applied to ISOLATED, disposable copies (mkdtemp scratch). The
authoritative checkout, the checked-in model/spec/census, the production Elm
sources and the deployed artifact are NEVER modified.

Two separate populations are reported independently (never merged):

## Population 1 — proof-model mutation (expected semantic verification failure)

Each mutant is a textual mutation of the GENERATED representation model
(`vtk10.elm-obligation-eligibility.model.dfy`) in scratch; the discriminator is
`dafny verify vtk10.elm-obligation-eligibility.spec.dfy` (which includes the
mutant). Expected totals: **12 controls**, all SEMANTIC_KILLED.

| ID | Behavioral deviation | Mutation | Expected discriminator |
| --- | --- | --- | --- |
| A1 | Omitted dependency requirement | drop the dependency guard from `eligibilityRefusal` | T1 / T2 / T10 |
| A2 | ANY substituted for ALL | refuse only when ALL deps unresolved | T1 / T2 |
| A3 | Decomposed classified as terminal | `hasTerminalDisposition` adds `Decomposed` | T6 / T5 / bridge |
| A4a | Wrong open-state membership (omission) | `isOpen` drops `AwaitingVerification` | T1 / T2 / T10 |
| A4b | Wrong open-state membership (extra) | `isOpen` adds `Verified` | T1 / T2 / T10 |
| A5 | Missing reference treated as resolved | filter `Nothing` branch `true`→`false` | T7 / T10 |
| A6 | Wrong identity lookup | `findItem` matches on `!=` | T3 / T10 |
| A7 | Applicability removed from resolution | `applicabilityApplies` returns `true` | T9 / T6 / T10 |
| A8 | Order/duplicate sensitivity (order) | filter drops the recursive accumulation | T1 / T5 |
| A9 | Suspension check omitted | `eligibilityRefusal` suspension guard forced `false` | T1 / T10 |
| A10 | Blocked-nonempty condition omitted | blocker guard drops the `|blockers| != 0` conjunct | T1 / T2 / T10 |
| A11 | Refusal precedence changed | dependency guard moved BEFORE blocked guard | T10 |

## Population 2 — source-binding negative controls (NOT mathematical kills)

Isolated scratch adapter layout with copied Elm sources. Expected totals:
**5 controls**. S1–S4 establish rejection of mismatched source or unsupported
forms; S5 establishes that a deliberate semantic change in a re-pinned COPY of
the source is detected by the verified specification (proof-level rejection).

| ID | Control | Expected outcome |
| --- | --- | --- |
| S1 | Pinned source byte changed, pin unchanged | adapter refuses `SOURCE_PIN_MISMATCH` |
| S2 | Re-pinned source with an unsupported form in the closure | adapter refuses `UNSUPPORTED_ELM_FORM` |
| S3 | Re-pinned source whose closure reaches the sibling `dependenciesSatisfied` | adapter refuses `CLOSURE_DRIFT` |
| S4 | Re-pinned source reading a non-projected field (`title`) | adapter refuses `PROJECTION_DRIFT` |
| S5 | Re-pinned source with `hasTerminalDisposition` including `Decomposed` | regenerated model fails `dafny verify` against the unchanged spec |

Counts are frozen: ADVERSE_EXPECTED=12, SOURCE_BINDING_NEGATIVE_EXPECTED=5.
