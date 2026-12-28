# ACE-02-C4 W3 — strict correspondence verdict (actual run)

## Children bound

- **runtime children** (real production seams, unchanged subject):
  `sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts`
  (14 rows) and `apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts`
  (10 rows); outputs in `w1/core-panel-capture.jsonl` and
  `w1/receiving-panel-capture.jsonl`.
- **compiled Dafny child** (distinct, real): `dafny run --target:py
  ace02c4.correspondence-harness.dfy` spawned by
  `tools/formal-verification/verification/ace02c4.oracle-runner.ts`.
  Receipt `w3/ace02c4-oracle-receipt.json`: exit `0`, signal `null`,
  `emissionCount = 20`, stdout digest recorded. Raw rows in
  `w3/ace02c4-oracle.jsonl`.

## Strict comparison

`tools/formal-verification/verification/ace02c4.strict-comparator.ts` over the
predeclared manifest (`ace02c4.manifest.json`):

```json
{"admissionErrors":0,"matched":12,"mismatched":2,"absent":0,"typeDrift":0}
```

Full verdict: `w3/ace02c4-comparator-verdict.json`. `normalPass = false`.

ADMISSION passed with 0 errors (no duplicate decoded keys/rows, no schema/type
drift, no absent declared field, exact typed value comparison with integers
excluding booleans).

### Matched (12)

N04Q1.lossyKind, N04Q1.denyKind, N04Q1.faithfulAllKind,
N03_missing_authority.decisionKind, P01_faithful_typed.decisionKind,
Q2_quote_token.decisionDecodedEvidence, Q2_lossy_withheld.decision,
Q2_faithful_positive.decision, N09_missing_fact.objectiveCompleted,
F02_neutral_legacy.objectiveCompleted, F01_causal_R.baselineR,
F01_causal_R.repairedR (per comparator output; see verdict JSON for the exact
matched list).

### Mismatched (2) — REQUIRED, unresolved

1. **`Q2_quote_token.decisionTypedEvidence`**: compiled oracle = `allow`;
   runtime = `ask` (`host_mode_safe_only_fallthrough`).
2. **`Q2_faithful_positive.source`**: compiled oracle = model label
   `promotion_gate_only`; runtime = `host_mode_safe_only_rule`.

## Cause (diagnosed once)

The model's `PromoteV2` is a **bounded promotion-gate** abstraction: it
promotes whenever `parserSubjectFaithful && subjectDigest == SubjectDigest(s)
&& BoundAll(s, ev)`. The production `evaluateCommandRiskWithParser` additionally
requires the V1 ASK to be structure-only and an opaque composition token before
it promotes; for the quote token the V1 ASK is not structure-only, so the
production decision stays `ask`. The model therefore **over-approximates**
promotion on this subject and its `source` vocabulary is not the production
source vocabulary.

This is a genuine model-vs-runtime divergence, **not** a comparator defect and
**not** something to reinterpret after seeing the result.

## Consequence

The item condition requires *all mandatory fields matched with zero errors*.
It is NOT satisfied. Controls and necessity ablations were not reached.

Closing W3 requires a **versioned additive premise adapter / bounded successor
model** that encodes the additional production V2 promotion gates (structure-only
V1 ASK + opaque composition token) and a **predeclared reason-vocabulary
relation**, then a fresh verify/audit/mutation renewal on that successor. That
is legitimate ACT-scoped work (an additive successor is permitted) but was not
completed here.

Disposition therefore: **D2 — ACE02_C4_BOUNDED_EXECUTABLE_QUALIFICATION_RESIDUAL**
with a precise unresolved required mismatch. No production, corpus or old-formal
mutation was made; no false PASS is claimed.
