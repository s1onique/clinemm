# Comparative Analysis — FELT-01

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-LEAN-PRODUCTION-TRIAL-01` (FELT-01)
Item: `felt01-analysis`

Governing spec: `EXPERIMENT-SPEC.md` (§7 measurement, §8 interpretation rule).
Pair execution: `PAIR-EXECUTION-RECORD.md`.
Analyzer: `factory/scripts/economics/factory-economics.ts` — **existing, unchanged**.

---

## 1. Headline

**No comparative result exists. The disposition is `CAPTURE_INSUFFICIENT`.**

Arm A was measured end-to-end by the existing FEM-01 analyzer. Arm B was never
executed. Because the primary endpoint is *cost per independently-verified
accepted outcome* and **no arm produced an accepted outcome**, that endpoint is
**undefined**, not zero — and no comparative claim of any direction is
admissible.

The measurements below are real, produced by the existing analyzer from
persisted telemetry, and they are reported on their own axis. They do **not**
constitute a treatment comparison.

---

## 2. What was measured, and what was not

| Arm | Executed | Analyzer run | Oracle verdict |
|---|---|---|---|
| Arm A (incumbent surface) | **yes** — attempt 3, with the usage capture enabled | **yes** — 22/22 usage records, 1/1 session, all conservation checks green | **`REJECTED`** (R2: `5 failed \| 13 passed (18)`) |
| Arm B (Factory Lean surface) | **no** | n/a | not executed |

Arm A's two earlier attempts (both `aborted`) are retained per the ACT and are
reported in §5. They carry **no analyzer data** because the usage-observability
capture is default-off and was not enabled for them; the analyzer reports
`0/0 usage records` for those runs, and `0` there is **absence of measurement**,
not a measured zero.

---

## 3. Arm A — measured results (FEM-01 analyzer, unchanged)

Analyzer invocation:

```bash
bun factory/scripts/economics/factory-economics.ts \
    --cline-data /tmp/felt01/arm-a/cline-home/data --sessions 12 \
    --out /tmp/felt01/arm-a-baseline.json
```

### 3.1 Input reconciliation

| Fact | Value |
|---|---|
| Usage record files seen / parsed / rejected | 22 / 22 / **0** |
| Records analysed / outside selection | 22 / 0 |
| Sessions discovered / analysed | 1 / 1 |
| Sessions missing messages | 0 |
| Sessions missing work ledger | 1 |
| Prompt captures | 0 |
| Reconciliation | **reconciles = true** |

### 3.2 The ACT's measurement endpoints

| ACT endpoint | Arm A value | Axis / caveat |
|---|---|---|
| **Provider cost (estimate)** | **$0.09692208** | catalog-priced estimate; `cost.actualUsd` = **unavailable**, never zero; `costComplete = true` (all 22 attempts carried cost) |
| **Input tokens** | 884,288 | observed only; `usageCompleteness.complete = true` (0 missing) |
| **Output tokens** | 3,453 | observed only |
| **Cache-read tokens** | 757,568 | priced subcategory of input, never added to it |
| Reasoning tokens | 7,757 | subcategory of completion, never added to output |
| **Logical requests** | **22** | distinct `modelRequestId` |
| **Physical attempts** | **22** | reported **separately** from logical |
| **Retry attempts** | **0** | `recovery` slice empty; `retryCostUsd` = $0 |
| **Charged rounds** | **unavailable** | `currentQuantumRoundsUsedSum = null`, `cumulativeChargedRounds = null` — the persisted ledger snapshot records only the CURRENT quantum and the kernel resets it on expiry. **Reported unavailable, never fabricated.** The run's work-ledger snapshot was missing (1 of 1 sessions). |
| **Wall time** (first→last attempt) | 06:24:00.116Z → 06:26:16.608Z = **136.5 s** | inter-attempt gap above the 60 s threshold = **0 ms** |
| Process wall time (start→end) | 06:23:54Z → 06:26:16Z ≈ **142 s** | arm-level timestamps |
| **Operator interventions** | **0** (operator 0 / system 0 / resume 0) | one task message per arm, headless; a property of the envelope, not evidence about interactive Factory use |
| **Time to first valid production-seam RED** | **unavailable** | no test was executed against the production seam, so no RED exists to time |
| **Correction expenditure** | **$0 / 0 attempts** (`recovery` slice empty) | reported as the attempt-level proxy; the correction-cycle count is **not** separable from the captured surfaces |
| **Governance expenditure** | **$0 / 0 attempts** (`governance` slice empty) | defensibly attributable via the analyzer's existing activity partition. **Caveat:** correlation quality for the run is `AUTHORITATIVE=0, HEURISTIC_UNIQUE=8, HEURISTIC_AMBIGUOUS=0, UNMATCHED=14` — any activity attribution rests on a heuristic numerical-fingerprint join, never an authoritative message identity. |
| **Accepted outcome** | **`REJECTED`** | the oracle verdict, and the only correctness verdict. Exit code and ledger disposition are separate axes and are **not** success. |
| **Escaped / unresolved defects** | **0 escaped.** Arm A's arm repo shows **no** tracked change under `sdk/`. The defect remains **unrepaired** (oracle R2 failed at the historical RED shape). | execution status `running`, exitCode `null`, ledgerDisposition `null`, `verifiedEngineeringOutcome = UNKNOWN` — independent axes, never collapsed |
| **Evidence quality** | **No valid production-seam RED. No GREEN.** Oracle per-check outcomes recorded (R1 PASS, R2/R3/R5/R6 FAIL, R4 PASS, R7 PASS). Arm A *did* reach the seam (481 mentions of `evidence-continuity`, 475 of `compaction.ts`) and its transcript contains the correct diagnosis, but it produced no executable witness and no repair. |

### 3.3 Activity partition (analyzer, unchanged)

| Activity class | attempts | cost (est) | share |
|---|---|---|---|
| discovery | 2 | $0.00873648 | 9.0% |
| implementation | 0 | $0.000000 | 0.0% |
| COMMAND_EXECUTION_PROXY | 0 | $0.000000 | 0.0% |
| governance | 0 | $0.000000 | 0.0% |
| recovery | 0 | $0.000000 | 0.0% |
| delivery | 0 | $0.000000 | 0.0% |
| mixed | 5 | $0.01792362 | 18.5% |
| unknown | 15 | $0.07026198 | 72.5% |

`COMMAND_EXECUTION_PROXY = 0` is itself informative: the analyzer records **no
command executions** charged to a correlated attempt, consistent with the shell
being blocked rather than executed. `unknown = 15` (72.5% of cost) reflects the
heuristic-correlation weakness above, not a large volume of unclassified work.

### 3.4 Conservation checks (all green)

| Check | Result |
|---|---|
| `sessionCostSumUsd` vs `activityCostSumUsd` | $0.09692208 vs $0.09692208 — **conserved** |
| attempts charged | 22 of 22 — **conserved** |
| `cacheReadIsSubsetOfInput` | **true** |
| usage completeness | **complete** (0 missing clineUsage / cost / input / output / cacheRead) |

---

## 4. Why the comparison is `CAPTURE_INSUFFICIENT`

Applying the frozen interpretation rule (§8) mechanically:

| §8 condition | Result |
|---|---|
| Arm B `ACCEPTED`? | **NO** — Arm B was not executed |
| Arm A `ACCEPTED`? | **NO** — oracle `REJECTED` (R2 at the historical RED shape) |
| "Either arm `ABORTED`/`HALTED` without acceptance, or capture unusable" | **YES** — Arm A produced no accepted outcome; the primary capture was unusable for the first two attempts |

⇒ **`CAPTURE_INSUFFICIENT`**, with cost-per-success reported (as the rule
requires) and the economic signal **not** claimed positive.

Three independent facts each block a comparative claim, and each would block it
alone:

1. **No accepted outcome in either arm.** `E_A` and `E_B` are both undefined.
   The 25 % screening threshold needs a finite denominator that does not exist.
2. **No RED in either arm.** The time-to-first-valid-production-seam-RED
   endpoint — the ACT's most distinctive Lean-relevant measurement — is
   unavailable, not zero.
3. **Arm B has no data at all.** Any Arm A vs Arm B delta would compare a
   measurement against a non-measurement.

**A cheaper failure is not an economy.** Arm A spent $0.0969 and reached the
correct diagnosis without producing a repair; that is a *failed* arm, and its
cost is a cost of failure. Substituting it for a cost-per-success figure would
be exactly the substitution of a convenient number for a verified outcome that
FEM evidence has already been burned by once.

---

## 5. Retained failed and halted executions

Per the ACT, failed and halted executions are retained in full.

| Attempt | Envelope | finishReason | iters | duration | cost (est) | tokens in/out/cacheRead | Outcome | Retained at |
|---|---|---|---|---|---|---|---|---|
| A-1 | `-y` | `aborted` | 3 | 6,718 ms | $0.01018308 | 69,082 / 261 / 46,208 | 3 real TTY-approval errors; no RED; no repair | `/tmp/felt01/retained/arm-a-attempt1-aborted/` |
| A-2 | `--auto-approve true` | `aborted` | 11 | 38,182 ms | $0.05055786 | 521,183 / 1,336 / 457,856 | 3 real TTY-approval errors; seam reached (35 `evidence-continuity`, 19 `compaction.ts`); no RED; no repair | `/tmp/felt01/retained/arm-a-attempt2-aborted/` |
| A-3 | `--auto-approve true` + usage capture | `running` (no terminal result) | 22 attempts | 136.5 s attempt span | **$0.09692208** | 884,288 / 3,453 / 757,568 | 0 real approval errors; seam reached (481 `evidence-continuity`, 475 `compaction.ts`); **no RED, no repair**; oracle `REJECTED` | `/tmp/felt01/arm-a/` |

Attempts A-1 and A-2 have **no analyzer data** (the usage-observability capture
is default-off — `CLINEMM_USAGE_OBSERVABILITY=1` was required and was enabled
only for A-3). The costs for A-1/A-2 come from the arms' `run_result` usage,
which is the runtime's own record, not from the analyzer.

A-3's `executionStatus` is `running` rather than a terminal status: the run was
cut by the outer `timeout 600` while still in flight. Its
`verifiedEngineeringOutcome` is `UNKNOWN` — which is exactly right, because the
oracle independently `REJECTED` the delivery.

---

## 6. Measured input-side delta (NOT an economic result)

Per the frozen spec, this is a context-volume fact only:

| Quantity | Arm A | Arm B | Delta |
|---|---|---|---|
| Always-loaded instruction bytes | 82,661 | 65,220 | **−17,441 (−21.1%)** |
| Always-loaded `.clinerules` files | 9 | 6 | −3 |
| On-demand surfaces (workflows/hooks) | identical | identical | 0 |

This is the input-side variable, not the outcome. The ACT's question is whether
the smaller surface lowers the **cost of accepted** repairs; with no accepted
repair in either arm, this delta cannot be connected to an outcome.

---

## 7. What the measurement mechanism DID establish

The ACT's initial scope says to expand to other workload classes "only if the
first paired experiment establishes that the evaluation mechanism works." This
run **partially** establishes it, and the partial result is worth stating
precisely:

**Established and reusable:**
- The FEM-01 analyzer runs green over a real headless arm and produces a fully
  conserved report (22/22 records, cost conserved, attempts conserved, usage
  completeness complete).
- The oracle discriminates on a real arm delivery (`REJECTED` at the exact
  historical RED shape) as well as on the four frozen fixtures.
- Arm isolation is sound: independent object stores, the successor commit
  genuinely unreachable, successor evidence absent, byte-identical seam digests
  across arms, per-arm credential isolation, main repository untouched.
- The provider pin holds (`minimax` / `MiniMax-M3` recorded from the arm's own
  `run_result` and usage records).

**NOT established:** the paired comparison itself. The evaluation mechanism is
demonstrably *sound*, but it has not yet been shown to *complete a pair*, and
the shell-admission defect that prevented completion is an envelope property,
not a property of the mechanism under test.

---

## 8. Analyzer invocation and provenance

| Fact | Value |
|---|---|
| Analyzer | `factory/scripts/economics/factory-economics.ts` — **unchanged**, self-test 9 pass / 0 fail |
| Analyzer invocation | `--cline-data /tmp/felt01/arm-a/cline-home/data --sessions 12 --out /tmp/felt01/arm-a-baseline.json` |
| Report | `/tmp/felt01/arm-a-baseline.json` (schemaVersion 2) |
| Analyzer exit | 0 |
| New accounting code written | **none** |
| Missing-quantity handling | missing values counted as missing and excluded from sums; never coerced to observed zero |

---

## 9. Evidence inventory

| Artifact | Path / job |
|---|---|
| Analyzer run over Arm A | `command-job:cmd_mxfqx9zx1jsywn2u` |
| Analyzer JSON extraction | `command-job:cmd_mxfqxmeigm9vvkuv` |
| Oracle verdict vs Arm A | `command-job:cmd_mxfqxeemxtr7r0dr` |
| Arm A session meta / outcome axes | `command-job:cmd_mxfqxeemea7c7b8w` |
| Arm A attempt 3 usage-observability census (22 records) | `command-job:cmd_mxfqx1mr98uio8lv` |
| Arm A attempt 3 terminal status + seam census | `command-job:cmd_mxfqx1mron8yn1xo` |
| Retained attempts A-1/A-2 analyzer check (0 records) | `command-job:cmd_mxfqxmeigm9vvkuv` |
| Usage-capture switch discovery (`CLINEMM_USAGE_OBSERVABILITY=1`) | `command-job:cmd_mxfqs8fgn2oiiqcf`, `command-job:cmd_mxfqsf7fgeur55lt` |
| Arm A attempt 3 execution | `command-job:cmd_mxfqstkder2uegv0` |
| Runner edit (usage capture enabled) | `command-job:cmd_mxfqspmxsvmajb9b` |
