# W3 — short gates, seal and honest limitations

## 1. Focused D4/D5/D6 witness (fresh)

`src/sdk/aa0530c2c2c1c1.d4d5d6.direct-observed-rows.test.ts` → **9 passed / 9**
(one case per key, raw rows in `w1/fresh-d4-d5-d6-observed-rows.txt`).

## 2. Formal / comparator short gates (fresh, exit 0)

* `dafny verify` model — 54 verified / 0 errors; `dafny audit` model — 0 findings.
* `dafny verify` harness — 1 verified / 0 errors; `dafny audit` harness — 0 findings.
* `dafny run --target:py` harness — 28 oracle rows.
* successor comparator — `MATCHED_CASES 26`, `MATCHED_FIELDS 26/26`,
  `MODEL_ONLY_DECLARED 2`, `BASELINE_MATCH True`,
  `NEGATIVE_CONTROLS 18 ALL_REJECTED True`.

## 3. Host-required executable gates — NOT executable here (reported, not laundered)

| host child | status | precise prerequisite |
| --- | --- | --- |
| `repository-hygiene` | **NOT RUN** | `bun` is not on PATH in this execution environment; the canonical gate driver requires the bun runtime. Requires operator-authorized host verification on the committed subject. |
| `extension-typecheck` | **NOT RUN** | same `bun` absence; the canonical extension check is `cd apps/vscode && bun run check-types`. Requires operator-authorized host verification on the committed subject. |

These are host-verification obligations (machine-checkable, not attestable by the
model). They remain the operator's to satisfy. No gate result is claimed and no
skipped script is reported as green. Predecessor recorded the same blocker
(`extension oracle refused executable_evidence_unavailable: oracle_not_authorized`),
which is a host-authorization fact, not a missing interpreter.

## 4. Scoped diff vs ENTRY — production and model deltas are NONE

Added (ACT-owned qualification only):

* `tools/formal-verification/verification/aa0530c2c2c1c1.comparator.py` (additive successor)
* `apps/vscode/src/sdk/aa0530c2c2c1c1.d4d5d6.direct-observed-rows.test.ts` (additive witness)
* `.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C2-C1-C1-FINAL-D4-D5-D6-...-01/` (this seal)

Unchanged: every production file, the frozen C2-C2 model, the C2-C2-C1 harness,
the C2-C2-C1 comparator, the predecessor witness, the mutation campaign driver,
public APIs, runtime routes, state machines, the parked publisher and all
historical evidence. `PRODUCTION_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`.

No new state machine, no authority change, no publisher activation, no corpus
change, no native-enforcement campaign, no corpus/workload alteration. No VSIX,
package, install, dogfood or full integrated gate campaign was run.
