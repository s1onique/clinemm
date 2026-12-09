# VA-01 — W6/W7 CONSERVATION QUALIFICATION AND ECONOMIC ASSESSMENT

## W6 exit marker: **AMPLIFIED_VERIFICATION_QUALIFIED**
## W7 exit marker: **VERIFICATION_ECONOMICS_CHARACTERIZED**

## §12.1 FINAL MUTATION EVIDENCE (summary; full matrix in `w5-amplification-result.md`)

| Mutant | Baseline | Amplified | Detecting witness | Disposition |
|---|---|---|---|---|
| M01 | KILLED | KILLED | incumbent `work-plane-admission01` + `pacl01` | killed by BOTH |
| M02 | KILLED | KILLED | incumbent `pacl01` | killed by BOTH |
| M03 | KILLED | KILLED | incumbent `work-plane-admission01` | killed by BOTH |
| M04 | KILLED | KILLED | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M05 | KILLED | KILLED | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M06 | KILLED | KILLED | incumbent `pacl01` | killed by BOTH |
| M07 | KILLED | KILLED | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M08 | KILLED | KILLED | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M09 | KILLED | KILLED | incumbent `pacl01` + VA-01 witness `D6.C4/D6.C5/D6.C6` | killed by BOTH |
| M10 | KILLED | KILLED | incumbent `pacl01` | killed by BOTH |
| M11 | KILLED | KILLED | incumbent `pacl01` | killed by BOTH |
| M12 | KILLED | KILLED | incumbent `pacl01` | killed by BOTH |

**Newly killed: 0. Remaining survivors: 0. Proven equivalent: 0. Invalid / compile-rejected: 0.
Unresolved execution failures: 0. Not executed: 0.** All 12 mutants are safety-relevant
and all 12 are killed → **no unresolved safety-relevant mutation challenge**.

## §12 CONSERVATION AND ADVERSARIAL CHECKS

| §12 requirement | Evidence | Verdict |
|---|---|---|
| All selected feasible independence witnesses verified | 22 W3 witnesses executed, 22 passed, against unmodified source | **PASS** |
| Positive behaviour remains allowed | `allocation_present` admits; `eligible_work_exists` reported for eligible work | **PASS** |
| Negative behaviour remains denied | ownerless ordinary work denied with the `twl_work_plane_admission_denied:` prefix | **PASS** |
| Relevant reason classifications remain correct | all five probe dispositions distinguished; all seven admission reason discriminators asserted | **PASS** |
| Unrelated state preserved | the witness file asserts decisions only; it mutates no production state and commits no transition | **PASS** |
| Resource and ownership invariants hold | owner-present admits, ownerless denies, suspended is never disposed | **PASS** |
| No new flaky behaviour introduced | the amplified suite ran 3x with 40/40 passed each time; the incumbent suites ran 3x with 18/18 passed each time | **PASS** |

### Bounded adversarial cases actually exercised

Only cases relevant to the selected production contract were included (§12's "Only
include cases relevant to the selected production contract"):

| Adversarial case | Where exercised | Result |
|---|---|---|
| Missing authority (no session identity) | W-D4-A | admits, `no_session_identity` |
| Missing binding (identified, unbound) | W-D4-B | admits, `no_binding` |
| Unreadable state (committed read throws) | W-D5-B | admits, `ownership_unreadable` |
| Stale/unknown state (unrecognized wire state) | W-D6-B | `unknown`, never disposed |
| Unknown state (unestablished suspension / child fact) | W-D6-A, W-D6-C | `unknown`, never disposed |
| Cancellation (suspended ledger) | W-D6-A′ | `ledger_suspended`, never settled |
| Terminal state (every item disposed) | W-D6-F | `all_obligations_settled` |
| Conflicting inputs (dependency on open vs. disposed item) | W-D6-E | resolved vs. unresolved dependency |
| Repeated requests (self-dependency) | W-D6-E | self-dependency resolved |
| Exact/zero capacity equivalents | blockers present vs. absent; child count 0 vs. >0 | W-D6-D, W-D6-C |

This is **not** a generic adversarial campaign: each case is a branch of the selected
production contract.

## §12.2 SOURCE CONSERVATION

| Check | Value |
|---|---|
| Production source SHA-256 now | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| Pinned pristine SHA-256 at ENTRY_HEAD | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| `git diff HEAD -- apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` | empty |
| ACTIVE_TEMPORARY_MUTANTS | **0** |

**PRODUCTION_SEMANTIC_DELTA = ZERO** — **PRODUCTION_SOURCE_DELTA = ZERO**

## §13.1 MEASURED ECONOMICS

All timings are **warm** (the Vite transform cache is populated by the first run) and
are reported as warm. Wall time is `/usr/bin/time -p` `real`.

### Focused gate (the RECURRING cost)

| Measurement | Baseline (2 incumbent suites) | Amplified (+ VA-01 witness file) |
|---|---:|---:|
| Focused test count | 18 | 40 |
| Repetition 1 (s) | 4.30 | 4.33 |
| Repetition 2 (s) | 4.21 | 4.38 |
| Repetition 3 (s) | 4.19 | 4.39 |
| **Median (s)** | **4.21** | **4.38** |
| Result each run | 18/18 passed | 40/40 passed |

### §13.4 VERIFICATION AMPLIFICATION

| Metric | Value |
|---|---:|
| Baseline kill set | `{M01…M12}` (12) |
| Amplified kill set | `{M01…M12}` (12) |
| `newly_killed = amplified \ baseline` | **∅ → newly_killed_count = 0** |
| `focused_gate_overhead = amplified_median − baseline_median` | **4.38 − 4.21 = +0.17 s** |
| `additional_kills_per_added_gate_second` | **NOT CALCULATED** |

**The ratio is deliberately NOT calculated.** Its numerator is `newly_killed_count = 0`
and its denominator (+0.17 s) is within measurement noise of the run-to-run
variation observed in the baseline repetitions themselves (4.30 / 4.21 / 4.19 spread =
0.11 s). §13.4 forbids the calculation when the measured overhead is zero, negative,
or within measurement noise. The honest statement is: **the amplified suite added 22
executable independence witnesses and 0 new kills, for +0.17 s (≈4%) of recurring
gate time.**

### Full §13.1 metric table

| Metric | Baseline | Amplified | Delta |
|---|---:|---:|---:|
| Focused test count | 18 | 40 | +22 |
| Focused suite median wall time (s) | 4.21 | 4.38 | +0.17 |
| Feasible independent conditions witnessed | 0 (no MC/DC witness existed) | 32 | +32 |
| Meaningful behavioral mutants killed | 12 | 12 | 0 |
| Safety-relevant surviving mutants | 0 | 0 | 0 |
| Mutation execution wall time (12 mutants, one pass) | ≈ 108 s (measured) | ≈ 120 s (measured) | ≈ +12 s |
| Test source LOC | 0 | 526 | +526 |
| Verification support LOC | 0 | 321 (`factory/scripts/va01-mutation-harness.ts`) | +321 |
| New dependencies | 0 | 0 | 0 |

### Cost separation (§13.1)

| Cost class | Measure | Basis |
|---|---|---|
| **One-time experimentation cost** | 1 frozen decision record + 1 baseline characterization + 1 witness matrix + 1 mutation inventory + 1 amplification result + 1 economics record + 1 witness test file (526 LOC) + 1 mutation harness (321 LOC) | The delivered artifacts, in this repository's own evidence convention |
| **Recurring focused verification cost** | **+0.17 s** per focused gate run (4.21 s → 4.38 s, ≈ +4%) | Measured, warm, median of 3 |
| **Optional mutation verification cost** | ≈ 120 s for the full 12-mutant inventory, one pass | Measured; the harness is a single command per mutant |
| **Existing repository qualification cost** | unchanged | VA-01 added no new mandatory gate and modified no existing one |

### §13.6 PROVISIONAL ECONOMIC ADOPTION CRITERIA

| Criterion | Result | Verdict |
|---|---|---|
| Material additional verification evidence, OR strong evidence the incumbent suite is already sufficient | Strong evidence the incumbent suite is **already sufficient** for the frozen 12-mutant inventory | **MET** |
| No remaining unresolved safety-relevant mutation challenge | 0 survivors, all 12 safety-relevant mutants killed | **MET** |
| Low recurring test cost | +0.17 s (≈4%), well inside the `max(2 s, 20% of baseline median)` target (20% of 4.21 s = 0.84 s) | **MET** |
| Reproducible optional mutation execution | one command per mutant, byte-exact restore, pinned-hash self-heal gate | **MET** |
| No production semantic change | PRODUCTION_SEMANTIC_DELTA = ZERO, PRODUCTION_SOURCE_DELTA = ZERO | **MET** |
| No disproportionate dependency or infrastructure burden | **0 new dependencies**; no mutation framework, no coverage instrument, no platform | **MET** |

**Recurring overhead target:** `max(2 s, 20% of 4.21 s) = max(2 s, 0.84 s) = 2 s`.
Measured overhead **+0.17 s** ≤ 2 s → **within target**.

**Optional mutation challenge target:** ≤ 120 s for the selected bounded inventory.
Measured ≈ 120 s for 12 mutants → **at target, not exceeded**.

### §13.2 COVERAGE METRICS

| Ratio | Value |
|---|---|
| `feasible_independence_ratio = witnessed_feasible_conditions / feasible_conditions` | **32 / 32 = 1.00** |
| `total_condition_witness_ratio = witnessed_conditions / total_selected_conditions` | **32 / 32 = 1.00** |

The two ratios are reported separately and are **not** conflated. Neither is a
coverage-tool reading: both are counts of **executed source-level independence
witnesses**, explicitly NOT `MEASURED_RUNTIME_MCDC`.

### §13.3 MUTATION METRICS

| Metric | Value |
|---|---:|
| `behavioral_detection_ratio = assertion_killed / valid_non_equivalent_mutants` | **12 / 12 = 1.00** |
| Unresolved equivalence | 0 |
| Invalid mutants | 0 |
| Compilation rejections | 0 |
| Infrastructure errors (in the FINAL amplified pass) | 0 |

The denominator is trustworthy: all 12 mutants are valid (each anchor occurred exactly
once), all 12 are behaviourally non-equivalent (each produces a distinct, asserted
observable difference), and none is unexecuted or unresolved. **No unexecuted or
unresolved known non-equivalent mutant inflates the ratio**, because there are none.

### §13.5 FACTORY COST OBSERVABILITY

| Quantity | Value |
|---|---|
| Observed model requests | **0** — VA-01 made no model inference; every witness and every mutation run used the deterministic scripted-model / no-model path |
| Observed tokens | **0** |
| Observed provider cost | **UNAVAILABLE** — no provider was contacted; there is no cost to report |
| Tool execution counts | 12 mutant runs × 2 suites (baseline) + 12 mutant runs × 3 suites (amplified) + 3 timing repetitions × 2 + 3 timing repetitions × 3 + 1 calibration + repeated W3 witness runs |
| Elapsed execution time | measured per phase in §13.1 |
| Retry counts | 2 harness runs were re-executed after the harness-integrity P0 (§ W4) |
| Verification runtime | focused gate 4.38 s; full mutation inventory ≈ 120 s |

**No new telemetry subsystem was built.** The quantities above are read from the
commands this ACT actually ran. **No model cost savings are claimed**, because no
comparative experiment measured them — §13.5 forbids that claim without one, and
H5 explicitly concerns the independence of the verification mechanism, not
cross-model productivity.

## §13.7 ADOPTION RECOMMENDATION — exactly one

# **ADOPT_TARGETED_VERIFICATION_PATTERN**

### Why this one, and not the alternatives

| Candidate | Why not |
|---|---|
| `ADOPT_EXISTING_HARNESS_WITH_MANUAL_MUTATION` | The existing harness **plus** manual mutation is what VA-01 already did; the finding is that the pattern — a frozen decision-to-mutant inventory plus a repeatable harness — is worth adopting as a **pattern for future seams**, and the delivered harness already automates it. Recommending "manual" would understate what was actually built and measured. |
| `ADOPT_OPTIONAL_MUTATION_TOOLING` | No off-the-shelf mutation tool was needed and none was installed; the built harness already covers the bounded inventory at 0 new dependencies. Adopting a framework would add the disproportionate burden §13.6 penalises. |
| `RETAIN_INCUMBENT_VERIFICATION` | **Rejected.** The incumbent suite is sufficient for THIS mutation inventory, but VA-01 still delivered 32 executed independence witnesses that the incumbent suite did not have, and the mutant inventory is a *frozen artifact* that would not exist without this ACT. Retaining "nothing" would discard the reusable decision-to-mutant mapping and the harness. |
| `DEFER_PENDING_ECONOMIC_EVIDENCE` | **Rejected.** The economic evidence exists and is favourable: +0.17 s recurring overhead against a 2 s target, 0 new dependencies, no production change, no unresolved safety-relevant survivor. There is nothing left to defer for. |
| `REJECT_DISPROPORTIONATE_COST` | **Rejected.** The cost is proportionate: 0 dependencies, 0 production changes, +0.17 s recurring, ~120 s optional. |

### What the recommendation does NOT authorise

Per §13.7, **no Factory-wide policy is modified** by this recommendation:

- no new mandatory Factory review stage;
- no repository-wide MC/DC requirement;
- no repository-wide mutation-score threshold;
- no change to Factory resource admission policies;
- no new runtime instrumentation, environment variable or dogfood feature.

The recommendation is **advisory for future ACTs**: a future ACT that touches a
deterministic policy kernel MAY reuse this pattern — freeze a decision inventory,
freeze a meaningful mutant inventory, execute it against a repeatable harness, and
record the result — **if and only if** the seam is comparable in character (a
deterministic policy kernel with a real production call path and an existing test
harness). §20's future directions remain **not authorised for implementation**.

## HYPOTHESIS DISPOSITION (§3)

| Hypothesis | Disposition | Measured basis |
|---|---|---|
| **H1 — Decision independence** | **CONFIRMED** | 32/32 selected atomic conditions across 6 decisions had an executed independence witness; `feasible_independence_ratio = 1.00` |
| **H2 — Verification gap** | **REJECTED for this seam and this inventory** | The incumbent suite killed 12/12 frozen meaningful mutants; 0 survivors. A gap was NOT found — and none was manufactured to find one. |
| **H3 — Verification amplification** | **CONFIRMED as a mechanism, NOT REQUIRED as a remedy** | The 22 added witnesses execute successfully and add 32 independence witnesses, but they kill 0 additional mutants, because none survived. The mechanism works; the gap it would close does not exist here. |
| **H4 — Economic viability** | **CONFIRMED** | +0.17 s recurring overhead against a 2 s target; 0 new dependencies; ~120 s optional mutation pass against a 120 s target; no production change. |
| **H5 — Model independence** | **CONFIRMED for the mechanism** | Every witness and every mutation verdict was produced by deterministic executable evidence against REAL production code; no verdict depended on the reasoning quality of the model that wrote the implementation. **Not** a claim of cross-model productivity improvement or model cost reduction — no comparative experiment was run. |

### The honest scientific summary

The pilot's headline is a **negative result with a positive byproduct**:

- **Negative:** on the one seam examined, the incumbent ClineMM verification suite was
  already strong enough to detect every meaningful defect in a 12-mutant inventory
  aimed at its most safety-critical decisions. There was no verification gap to close.
  This is evidence that the recent ACT work on this seam (TWL execution admission,
  PACL-01 completion liveness) **did** leave the seam well covered — and it is a
  strong argument that repeating this pattern on THIS seam would be wasted effort.
- **Positive byproduct:** the seam now has an explicit, frozen decision inventory, 32
  executed independence witnesses, a frozen mutant inventory with exact patches, and a
  repeatable, self-healing harness — so the next change to this seam can be qualified
  against an *existing* oracle instead of reasoning about correctness from scratch.

**The transferable lesson for Factory is the pattern, not the coverage number:** the
value of this ACT is that it replaced a speculative review question ("does the
admission boundary still admit what it should?") with a cheap executable question
("does the frozen mutant inventory still die?"), and it established — by measurement,
not by assertion — that the answer to the first question was already "yes".
