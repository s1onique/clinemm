# ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — W4 evidence reconciliation amendment

## 0. What this document is, and what it is not

This is an **amendment to the predecessor's qualification claims**. It does
**not** modify, re-write or "fix" the predecessor's frozen evidence. Every
artefact under `.factory/acts/ACT-CLINEMM-HEP-FOUNDATION-01/` remains
byte-for-byte as the predecessor left it, and the predecessor's manifest still
verifies (see `W0-REPOSITORY-AUTHORITY.md`).

Where this document disagrees with the predecessor, the predecessor's wording
stands as the **historical record** and this document states the **corrected
classification**. A reader must consult both.

Nothing here re-runs a Dhall/CUE comparison, and nothing here repeats the
predecessor's comparative benchmark. The predecessor's benchmark is neither
repeated nor invalidated; it simply is not load-bearing for the corrected
claims.

## 1. The two decisions, kept apart

The predecessor conflated two different questions in a single sentence
("CEL / `cel-js` 0.8.2"). They are separated here, and only the second one is
corrected:

| Decision | Predecessor answer | Corrected answer | Reopened? |
|---|---|---|---|
| Which **LANGUAGE** expresses the policy? | CEL | **CEL — unchanged** | **No** |
| Which **EVALUATOR IMPLEMENTATION** executes CEL, under what boundary? | `cel-js@0.8.2`, in-process | **`@marcbachmann/cel-js@8.0.0`, typed admission + sanitised child process** | **Yes** |

The predecessor's **language** selection survives intact, on the predecessor's
own evidence, which this correction preserves and does not re-derive:

- **CEL is selected over Dhall**, because the Dhall capability escapes stand:
  S09 (filesystem) and S10 (network) both recorded a real LEAK for Dhall
  (`VERIFICATION-WITNESSES.md` §S09, §S10: the evaluator returned the canary
  file contents and the live loopback payload). The negative witnesses are
  valid and are preserved as recorded.
- **CUE is retained** for declarative manifests and constraint contracts.
  Nothing in this correction bears on that use case.
- The **production-seam reconnaissance**, the **finite-domain verification**
  (16 declared states, 11 witnesses, 0 non-pass) and the **offline shadow
  evaluation** findings are preserved as recorded.

The predecessor's **evaluator implementation** selection is re-classified in
§3 below.

## 2. Corrected safety-witness classifications

Each row states: what the predecessor's witness actually exercised, what the
corrected witness exercises, and the corrected verdict. The corrected witness
implementations and their machine-readable results are in
`VERIFICATION-WITNESSES.json`; the boundary probe is in
`BOUNDARY-WITNESSES.json`.

| ID | Predecessor's evidence | What it actually demonstrated | Corrected verdict |
|---|---|---|---|
| **S04** | submitted an input carrying an unknown key; the host rejected it | **input-shape validation** — a property of the INPUT, never of the POLICY | **RE-CLASSIFIED.** The predecessor's S04 does not demonstrate policy-level field checking. Corrected witness submits a syntactically valid POLICY referencing an undeclared field, with an otherwise valid input, and requires refusal at admission — including when the reference sits in a branch the sample input never takes. Selected implementation: **PASS** (`type_check_failed`, both branches). Predecessor's implementation: **FAIL** (admitted). |
| **S13** | measured a compile that either threw or finished | an incidental **stack exhaustion** accepted as "bounded" | **RE-CLASSIFIED.** Not an enforced termination bound. Corrected witness measures elapsed time for a successful compile, a refusal and an exception, and requires an **enforced** limit. Selected implementation: **PASS** — admission runs in a child, so the pathological 10,004-byte source (inside the 64 KiB limit) is refused in ~74 ms with an enforced structural limit. Predecessor's implementation: **FAIL** (escaped as `Maximum call stack size exceeded`). |
| **S14** | submitted an **oversized input**; the host refused it | **oversized-input rejection** — not an evaluation bound at all | **RE-CLASSIFIED.** The predecessor's S14 demonstrates input admission, not evaluation termination. Corrected witness uses a valid expression and an input inside every frozen admission limit, and generates the unbounded work **through the evaluator** (catastrophic-backtracking regular expression over a ~100-byte input). It requires proof that evaluation **began** and that the budget was **enforced against the running evaluation**; a post-return elapsed-time check is explicitly insufficient. Selected implementation: **PASS** (`evaluation_budget_exhausted`, `evaluationStarted=true`, `budgetEnforced=true`, host-visible latency ~203 ms). Predecessor's implementation: **FAIL** (in-process evaluation cannot be interrupted; `evaluationStarted=false`). |
| **S16** | accepted **either** `output_too_large` **or** `evaluation_timeout` as evidence, and did not exclude the case where the oversized input was simply refused | a conflated refusal — three different properties reported as one | **RE-CLASSIFIED.** Output-limit enforcement, evaluation-budget exhaustion and input-admission rejection are now distinguished and each must be attributed to the **right** limit. Selected implementation: **PASS** — an admissible 178,213-byte input produced an oversized RESULT, refused with `output_too_large` and `budgetEnforced=false` (the budget was not the cause); the oversized-input refusal is recorded separately as `input_too_large`. |
| **S18** | injected an **input-validation failure** (a wrongly typed field) | the host refused the input **before the evaluator ran** — not evaluator-failure containment | **RE-CLASSIFIED.** The predecessor's S18 never reached the evaluator. Corrected witness causes a **genuine evaluator failure** (`1 / 0`) using an **admissible** input, and verifies the authoritative state is conserved across it. Selected implementation: **PASS** (`evaluator_error`, `appliedCount` unchanged). |
| **S20** | followed the S18 input-validation failure | recovery from an **input** rejection, not from an evaluator failure | **RE-CLASSIFIED.** Corrected witness executes a valid policy through the **same host instance** after the genuine evaluator failure. Selected implementation: **PASS** — the same host returned and applied `"COMPACT"`. |
| **S19** | submitted an input under an **unknown workload name** | an unknown-workload rejection, not a policy-contract-identity check | **RE-CLASSIFIED.** The predecessor's S19 did not test a policy's contract identity. Corrected witness admits a policy under one contract identity and attempts to **reuse the admitted policy under a different one**; the reuse must be refused **before evaluation**. Selected implementation: **PASS** (`contract_identity_mismatch`, `evaluationStarted=false`). Predecessor's implementation: **FAIL** (no contract identity exists to bind). |

**Net effect on the predecessor's table.** The predecessor recorded S04, S13,
S14, S18, S19 and S20 as `PASS` with the guarantees shown in
`VERIFICATION-WITNESSES.md`. Under this amendment those six entries are
**re-classified**: their recorded evidence does not support the property they
were filed under. Where the property is now demonstrated at all, it is
demonstrated by the **selected** implementation, on the corrected witnesses,
not by the implementation the predecessor selected. The predecessor's table is
not edited; this section is the corrected reading of it.

The predecessor's **S15** (oversized input rejected) and **S17** (determinism)
are unaffected: they were filed under the property they actually exercised.
The predecessor's **S09/S10** Dhall negative witnesses and its **S01–S03**,
**S05–S08**, **S11**, **S12** entries are unaffected and are preserved.

## 3. Re-classification of the predecessor's evaluator selection

The predecessor's §3 selected "CEL / `cel-js` 0.8.2" as one thing, and its
own §10 then recorded, as **unresolved prerequisites**:

> **P2** the in-process evaluator has no enforceable evaluation bound;
> **P5** the selected implementation provides no static type checking.

Those two entries are the predecessor's own evidence showing that the
implementation it had selected **could not satisfy the mandatory properties
it had claimed**. The contradiction is what W2 resolved.

**Corrected classification:**

- The predecessor's **language** selection (CEL) is **retained**.
- The predecessor's **evaluator implementation** selection (`cel-js@0.8.2`,
  in-process) is **WITHDRAWN as the qualifying implementation**. Measured
  against the corrected witnesses, it fails 4 of the 7 — S04, S13, S14 and
  S19 — because it has no static type checker, no enforceable evaluation
  bound, and no contract identity. The predecessor's own P2 and P5 are
  therefore **no longer open questions**; they are **answered**: a different
  implementation is required, and one has been selected and qualified.
- The **selected** implementation is `@marcbachmann/cel-js@8.0.0`, with typed
  admission and evaluation in a sanitised child process. It is qualified by
  the corrected witnesses (`VERIFICATION-WITNESSES.json`) and by the W3
  execution-boundary probe (`BOUNDARY-WITNESSES.json`).
- `cel-go` is **retained as the reference/fallback strategy**, not as the
  primary: it enforces an evaluator-internal cost limit and a compile-phase
  recursion bound, but it does **not** statically reject an undeclared field
  reference (its inference types the input as `map<string, dyn>`, so field
  selection is unchecked), and its RE2 engine removes the catastrophic
  backtracking vector the S14 discriminator needs. Measured: see
  `STRATEGY-PROBES.json`.

**Checker/evaluator equivalence.** The selected strategy admits in the host
and evaluates in a child, so equivalence over the admitted subset was
established explicitly rather than assumed: contract identity by schema
digest, semantic equivalence over all **22** shared language-neutral fixtures
against the independently authored expectation table, and output-type
conformance for every fixture. Result: **22/22**
(`EQUIVALENCE-WITNESSES.json`). A checker accepting a policy is not treated
as proof that the evaluator implements the same semantics.

## 4. Corrected conservation-witness classifications

The predecessor's §8 states: *"Conservation witnesses C1–C10 are **measured**
from observed values (a witness not exercised by an execution is reported
`NOT_APPLICABLE`, not as a pass): 0 FAILs and 20 NOT_APPLICABLE entries."*

That sentence is true about the **reporting discipline** and false about the
**coverage**. The C1–C10 witnesses are declared in
`tools/hep-qualification/src/shadow-witness.ts`; their predicates show what is
actually exercised:

| ID | Predecessor's classification | Corrected classification | Reason |
|---|---|---|---|
| **C8** — "No additional tool invocation occurs" | measured | **STRUCTURAL, not independently measured.** The predicate is the literal `true`, with the narrative argument "the shadow evaluation is a pure CEL expression … it reaches no tool dispatcher". | No observation discriminates the claim. The predicate cannot fail, so it cannot evidence the property. |
| **C9** — "No unauthorized ledger transition occurs" | measured | **STRUCTURAL, not independently measured.** The predicate is the literal `true`, with the narrative argument "the probe drives the compaction seam only; it imports no ledger module". | Same: an unfalsifiable predicate is an argument, not a measurement. |
| **C10** — "No evidence authority is weakened" | measured | **DOES NOT QUALIFY THE ACTUAL COMPACTION WORK PATH.** Its predicate is `noProviderCall`, which holds because "the PCK checkpoint generation point is downstream of the decision and was **not reached** (no compaction work began)". | The witness is true only because the compaction work path never ran. It is vacuous with respect to the path it appears to cover, and it must not be read as evidence about that path. |
| C1–C7 | measured | **Measured, but scope-limited.** Each carries an explicit scenario-kind guard (`scenario.kind !== "failure" \|\| …`), so a witness reports `NOT_APPLICABLE` rather than a pass when its scenario did not run. | The reporting discipline was sound; it is the C8/C9/C10 rows above that overstate coverage. |

The predecessor's **0 FAILs / 20 NOT_APPLICABLE** tally remains a true
statement about the executions it describes. What it does **not** establish is
coverage of the properties C8, C9 and C10 name.

## 5. Corrected classification of W6

The predecessor's W6 is described in its §8 and in `POLICY-SEAM-MAP.md` as
exercising the **real production seam**. Read precisely, what W6 did is:

- it **observed** the real seam `context.compaction` /
  `createContextCompactionPrepareTurn` and captured the seam's published
  decision, inputs and continuation;
- it then **evaluated a candidate policy OFFLINE, after the seam had already
  returned**, using the seam's real observations as the policy's input;
- the candidate decision was never fed back into the seam, so the effective
  decision was the incumbent in every execution.

**Corrected classification: W6 demonstrates OFFLINE SHADOW EVALUATION USING
REAL-SEAM OBSERVATIONS — not an installed policy host.** There was no policy
host in production, no attachment point, and no path by which a policy
decision could influence anything. The predecessor's own §10 **P3** ("no
policy host or attachment point exists in production") says exactly this.

This classification does not weaken the finding W6 actually supports, which is
a real and useful one: **the production semantic delta of a shadow evaluation
at the real seam is NONE** — the effective decision is the incumbent whatever
the candidate says, fails, or times out. It does mean W6 must not be cited as
evidence that a policy was ever installed, hooked in, or exercised against
live production state under policy authority.

## 6. Preserved findings (explicitly not disturbed)

The following predecessor conclusions are carried forward **as-is** and are
**not** re-derived, re-run, or re-argued by this correction:

| Preserved finding | Predecessor locus |
|---|---|
| CEL is the selected **policy language** | `TERMINAL-REPORT.md` §3 |
| Dhall **rejected** on S09 (filesystem) and S10 (network), on real leaks | `TERMINAL-REPORT.md` §4; `VERIFICATION-WITNESSES.md` §S09, §S10 |
| CUE **retained** for declarative manifests / constraint contracts | `TERMINAL-REPORT.md` §4 |
| Production-seam reconnaissance (`context.compaction` → `createContextCompactionPrepareTurn`) | `POLICY-SEAM-MAP.md` |
| Finite-domain verification: 16 declared states, 11 witnesses, 0 non-pass, over a declared SHA-256 domain | `VERIFICATION-WITNESSES.md` §W4; `TERMINAL-REPORT.md` §7 |
| Offline shadow evaluation: 5 receipts, 0 conservation FAILs, production semantic delta NONE | `SHADOW-WITNESS.jsonl`; `TERMINAL-REPORT.md` §8, §9 |

## 7. Hygiene residue, deliberately NOT cleaned in the predecessor

The predecessor's evidence contains minor report and whitespace residue.
This correction **does not** modify the frozen predecessor artefacts to
remove it: those artefacts are the historical record, and editing them to
look tidier would destroy the very thing this amendment depends on — a
byte-for-byte conserved predecessor whose claims can be read alongside the
correction without ambiguity.

The residue is listed here for completeness and is left in place:

- the predecessor's `VERIFICATION-WITNESSES.md` §W4 block ends with two blank
  lines before the next heading;
- the predecessor's terminal report and witness tables are not aligned to a
  single column width, so several tables render with uneven padding;
- the predecessor's `SHA256SUMS` file lists its artefacts in an order that
  does not match the directory listing order.

None of these affects the validity of any recorded measurement.

## 8. What the correction adds on top (not an amendment of the predecessor)

For completeness, the amendment above is only half the correction. The
following is **new** evidence produced by this ACT, and does not modify any
predecessor claim:

- **W1** — the corrected safety witnesses (`VERIFICATION-WITNESSES.json`),
  including the RED baseline that demonstrates the predecessor's witnesses
  really were masked: the predecessor's `cel-js@0.8.2` implementation fails
  4 of the 7 corrected witnesses, while the selected implementation passes 7
  of 7.
- **W2** — the evaluator-strategy selection (`STRATEGY-SELECTION.md`,
  `STRATEGY-PROBES.json`) and the checker/evaluator equivalence proof
  (`EQUIVALENCE-WITNESSES.json`, 22/22).
- **W3** — the terminable execution-boundary probe (`BOUNDARY-WITNESSES.json`),
  10/10 required execution witnesses.

## 9. Disposition of W4

**W4 SATISFIED.** The predecessor's qualification claims are amended without
modifying its frozen artefacts. The corrected classifications are recorded
for S04, S13, S14, S16, S18, S19, S20, C8, C9, C10 and W6; the valid
finite-domain proof and the Dhall negative witnesses are preserved; the
language selection is distinguished from the evaluator-implementation
selection, and the latter is re-classified; and the historical hygiene
residue is recorded rather than retroactively cleaned.
