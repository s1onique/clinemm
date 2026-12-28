# ACE-02-C2 W3c — fresh compiled oracle, independent runtime capture, strict comparison

## Frozen manifest (before capture)

`tools/formal-verification/verification/ace02c2.correspondence.manifest.json`
— finite panel, exact keyed roster, one declared field-provenance entry per field:

| key | family / discriminator | fields |
| --- | --- | --- |
| P01 | P01 real typed authorized objective | v1, dispatch |
| N04Q1 | N04 — **Q1 discriminator** (mode-ALL lattice bypass) + hard deny | lossy, deny |
| Q3 | **Q3 discriminator** (causal receiving/settlement) | same, duplicate, prepareFail, ask |
| F01 | W2 objective completion + causal R | complete, noFacts, Rcausal, Runcausal |
| P04 | P04 batch member/evidence binding | all, partial |

14 admitted fields total. No wildcard, no omit of a failed row.
Scope is HONESTLY FINITE: this is the observed production projection vocabulary,
NOT universal TypeScript equivalence.

## Independent runtime capture (real seams, one run)

Witness: `apps/vscode/src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts`
(`ACE-02-C2 W3c — runtime capture of the frozen finite panel`, reusing the same
`runArm`/`makeReceivingFixture` seam). Command:

```
env ACE02C2_CORR_OUT=<...>/w3/ace02c2-runtime-capture.jsonl \
  bun x vitest run --root apps/vscode --config apps/vscode/vitest.config.ts \
  src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts -t W3c
=> Tests  1 passed | 17 skipped (18)
```

Rows are COMPUTED from observed counters/verdicts (never synthesized from the
oracle): decisions come from the real `evaluateCommandPolicy` verdict reached
through the real host callback, `dispatch`/`ask`/`prepareFail` from the real
`CommandJobManager` admission and fixture start counters, `Rcausal`/`Runcausal`
from the scripted consumer's causal-R counter.

## Compiled oracle (same concrete keys)

```
$ dafny run --target:py tools/formal-verification/verification/ace02c2.correspondence-harness.dfy
childStatus 0 (w3/ace02c2-oracle-run.json), raw stdout in w3/ace02c2-oracle-raw.txt
P01|v1=allow/host_mode_safe_only_rule|dispatch=dispatch
N04Q1|lossy=ask/host_mode_all_argv_projection_indeterminate|deny=deny/host_hard_deny
Q3|same=dispatch|duplicate=refuse|prepareFail=refuse|ask=refuse
F01|complete=complete|noFacts=incomplete|Rcausal=1|Runcausal=0
P04|all=true|partial=false
```
The harness verifies (`dafny verify`: 0 errors) and contains no `assume`.

## Strict comparison (single normal path)

`tools/formal-verification/verification/ace02c2.correspondence-check.ts`
— one admission/validation + comparison path: duplicate-JSON-property rejection
(pre-parse), duplicate-row rejection, exact key roster, exact field roster,
string-only field typing (no bool/int coercion; an absent field is never
"false"), then exact value equality for every declared field.

Normal run (`w3/ace02c2-correspondence-receipt.json`):

```
{"normalPass":true,"admittedFields":14,"matchedFields":14,"controlsTotal":10,"rejectedCorrectly":10,"ablate":false}
```

## Intended-cause negative controls (all on the SAME normal path)

| control | intended cause | observed cause | rejected |
| --- | --- | --- | --- |
| missing_key | missing_key | missing_key | yes |
| extra_key | extra_key | extra_key | yes |
| duplicate_row | duplicate_key | duplicate_key | yes |
| duplicate_json_property | duplicate_json_property | duplicate_json_property | yes |
| absent_versus_explicit_false | missing_field | missing_field | yes |
| wrong_boolean_integer_type | wrong_field_type | wrong_field_type | yes |
| changed_exact_argv_same_display | value_mismatch | value_mismatch | yes |
| q1_q2_promotion_drift | value_mismatch | value_mismatch | yes |
| changed_start_causal_field | value_mismatch | value_mismatch | yes |
| swapped_receiving_occurrence | value_mismatch | value_mismatch | yes |

## Normal-path guard ablation (env-only, source bytes untouched)

With the field-comparison guard disabled
(`ACE02C2_ABLATE_FIELD_COMPARE=1`, `w3/ace02c2-correspondence-ablation-receipt.json`):

```
{"normalPass":true,"admittedFields":14,"matchedFields":14,"controlsTotal":10,"rejectedCorrectly":6,"ablate":true}
```
The four value-drift controls (changed_exact_argv_same_display,
q1_q2_promotion_drift, changed_start_causal_field, swapped_receiving_occurrence)
SURVIVE the ablation — the guard is load-bearing for those controls.
Re-running with the ablation removed restores the exact refusal
(`controlsRejectedByIntendedCause=10`, receipt overwritten with `ablate:false`);
no source byte was modified by the ablation.

## Honest limits

Evidence class SYNTHETIC_REAL. No live model, no wallclock/wait claim, no OS
start claim, no universal isolation claim. The projection vocabulary is
declared in the harness (`host_mode_safe_only_rule`, `host_hard_deny`,
`host_mode_all_argv_projection_indeterminate`, `dispatch`/`refuse`,
`complete`/`incomplete`) and was aligned ONCE to the real production
vocabulary after the first comparison exposed `host_hard_deny` (recorded: the
harness denial-projection string was corrected to the real production source
name; no runtime value was changed).
