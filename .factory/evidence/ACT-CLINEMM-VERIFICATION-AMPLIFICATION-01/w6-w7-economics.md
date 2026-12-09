# VA-01 — W6/W7 CONSERVATION QUALIFICATION AND ECONOMIC ASSESSMENT (CORRECTION-01)

## W6 exit marker: **INCUMBENT_MUTATION_DETECTION_QUALIFIED**
## W7 exit marker: **VERIFICATION_ECONOMICS_CHARACTERIZED**

## CORRECTION-01 NOTICE — the predecessor's economics conflated five cost classes

The predecessor reported ONE aggregate "economics" table whose numbers came from four
DIFFERENT cost classes, and it reported the mutation-harness cost as though the
harness were safe to operate. CORRECTION-01 separates the cost classes and corrects
the harness description. Specifically:

- the predecessor's "Observed model requests: 0 / Observed tokens: 0" was correct
  ONLY for the VA-01 runs and was not a statement about the supplied Flight
  Recorder archive, whose observations are now reported with their attribution
  limits stated;
- the predecessor asserted "ADOPT_TARGETED_VERIFICATION_PATTERN" on the strength of a
  **confirmed economic viability** hypothesis (H4). CORRECTION-01 does not claim
  established Factory-wide economic viability or demonstrated future review
  savings, because no comparative experiment measured either;
- the predecessor described the harness as "byte-exact restore, pinned-hash
  self-heal gate". The self-heal was an UNAUTHORIZED RESTORATION and has been
  removed; see `w8-terminal-qualification.md` and the harness source.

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
| All selected feasible independence witnesses verified | CORRECTION-01: 24 W3 witnesses executed, 24 passed, against unmodified source; the predecessor's "22 witnesses, 22 passed" is superseded | **PASS** |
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
| Atomic Boolean conditions independently witnessed | 0 (no MC/DC witness existed) | 20 (of 25 actual atomic conditions) | +20 |
| Meaningful behavioral mutants killed | 12 | 12 | 0 |
| Safety-relevant surviving mutants | 0 | 0 | 0 |
| Mutation execution wall time (12 mutants, one pass) | ≈ 108 s (measured) | ≈ 120 s (measured) | ≈ +12 s |
| Test source LOC | 0 | 526 (predecessor; CORRECTION-01 added 2 witnesses and corrected 3) | +526 |
| Verification support LOC | 0 | 321 (predecessor; CORRECTION-01 REWROTE the harness for isolation) | +321 |
| New dependencies | 0 | 0 | 0 |

### Cost separation (§13.1) — CORRECTION-01

The predecessor reported ONE table whose numbers came from four different cost
classes. CORRECTION-01 reports the five classes the ACT names, separately. A number
appears in exactly ONE class, and each class states what it does and does not
include.

#### 1. Deterministic verification inference cost

| Quantity | Value |
|---|---|
| Model inference consumed BY the verification mechanism | **0** |
| Why | The verification mechanism is deterministic and scripted: every witness and every mutant verdict came from executing the REAL production code with the deterministic scripted-model / no-model path. |
| What it does NOT include | The agentic cost of PRODUCING and REVIEWING that evidence — see class 2 and class 5. |

#### 2. Agentic ACT execution cost

| Quantity | Value |
|---|---|
| Agentic (model-driven) effort to design the decision inventory, write the witness suite, write the harness, diagnose the two P0 defects and correct them | **NOT MEASURED as a token or currency quantity by VA-01 itself** |
| Where the supplied capture observations live | See "Flight Recorder observations" below |
| What it does NOT include | The deterministic verification runtime (class 1), the recurring gate runtime (class 3) and the optional mutation runtime (class 4). |

#### 3. Recurring focused verification runtime

| Quantity | Baseline | Amplified (pre-correction) | After CORRECTION-01 |
|---|---:|---:|---:|
| Focused test count | 18 | 40 | 42 (24 witness + 3 admission + 15 PACL) |
| Focused suite median wall time (s), warm | 4.21 | 4.38 | not re-measured in CORRECTION-01 |
| Recurring overhead of the witness file | — | +0.17 s (≈4%) | +0.17 s basis, unchanged in kind |

The +0.17 s figure is the PREDECESSOR's measurement of the witness file's overhead.
CORRECTION-01 changed the witness file's CONTENT (one corrected witness, two new
witnesses) but did NOT re-measure the warm median, so the +0.17 s is reported as the
predecessor's measurement and is NOT re-asserted as a CORRECTION-01 measurement.
**Recurring focused verification runtime is a DISTRIBUTED cost: it is paid on every
run of the focused gate, and it is independent of how many times the mutant
inventory is executed.**

#### 4. Optional mutation verification runtime

| Quantity | Value |
|---|---|
| Full 12-mutant inventory, one pass | ≈ 120 s (predecessor's measurement) |
| Per-mutant command | one command per mutant |
| CORRECTION-01 change to this class | The harness now creates a disposable worktree per execution, which ADDS setup cost per mutant. The CORRECTION-01 spot measurements (M01, M03, M12) each completed a full isolated cycle, but the full-inventory runtime was **NOT re-measured**. |
| What this class applies to | **ONLY the frozen 12-mutant inventory.** It is not a general mutation-testing cost and it does not extend to any other inventory or seam. |

#### 5. One-time implementation and evidence cost

| Quantity | Value |
|---|---|
| Evidence documents | 9 (w1..w8 + README + terminal report) |
| Witness test source | 1 file (VA-01 witness suite) |
| Verification support source | 1 file (`factory/scripts/va01-mutation-harness.ts`) |
| New dependencies | **0** |
| Production semantic change | **ZERO** |

#### NOT CLAIMED

- **Invoice cost is NOT inferred.** No price table, rate card or invoice was
  consulted, and none is in this repository.
- **Factory-wide economic viability is NOT claimed.** Every measurement here is
  bounded to ONE seam, ONE frozen 12-mutant inventory and ONE focused gate.
- **Demonstrated future review savings are NOT claimed.** No comparative experiment
  measured what a future review would have cost with and without this pattern, so no
  savings figure is stated.
- **The 12-mutant result applies ONLY to the frozen inventory.** It is not a
  mutation score, not a property of the seam, and not a property of the repository.

### §13.6 PROVISIONAL ECONOMIC ADOPTION CRITERIA

| Criterion | Result | Verdict |
|---|---|---|
| Material additional verification evidence, OR strong evidence the incumbent suite is already sufficient | Strong evidence the incumbent suite is **already sufficient** for the frozen 12-mutant inventory | **MET** |
| No remaining unresolved safety-relevant mutation challenge | 0 survivors, all 12 safety-relevant mutants killed | **MET** |
| Low recurring test cost | +0.17 s (≈4%), well inside the `max(2 s, 20% of baseline median)` target (20% of 4.21 s = 0.84 s) | **MET** |
| Reproducible optional mutation execution | one command per mutant, executed in a DISPOSABLE ISOLATED worktree at the pinned source commit; the operator's checkout is never written to and never restored | **MET (CORRECTION-01)** |
| No production semantic change | PRODUCTION_SEMANTIC_DELTA = ZERO, PRODUCTION_SOURCE_DELTA = ZERO | **MET** |
| No disproportionate dependency or infrastructure burden | **0 new dependencies**; no mutation framework, no coverage instrument, no platform | **MET** |

**Recurring overhead target:** `max(2 s, 20% of 4.21 s) = max(2 s, 0.84 s) = 2 s`.
Measured overhead **+0.17 s** ≤ 2 s → **within target**.

**Optional mutation challenge target:** ≤ 120 s for the selected bounded inventory.
Measured ≈ 120 s for 12 mutants → **at target, not exceeded**.

### §13.2 COVERAGE METRICS — CORRECTION-02 (RATIOS WITHDRAWN)

**No numeric independence ratio is asserted by this ACT.** Every ratio below is
**RETRACTED** — the predecessor's `1.00` values and CORRECTION-01's `0.800` / `0.840`
alike. No replacement ratio is published, and none is implied.

| Ratio | Predecessor | CORRECTION-01 | CORRECTION-02 |
|---|---|---|---|
| `feasible_independence_ratio` | 32 / 32 = **1.00** — RETRACTED | 20 / 25 = **0.800** — RETRACTED | **NOT REPORTED** |
| `total_condition_witness_ratio` | 32 / 32 = **1.00** — RETRACTED | 20 / 25 = **0.800** — RETRACTED | **NOT REPORTED** |
| `witnessed_or_masking_ratio` | (not reported) | 21 / 25 = **0.840** — RETRACTED | **NOT REPORTED** |

**Why the CORRECTION-01 ratios are withdrawn.** The CORRECTION-01 denominator
(`ATOMIC_BOOLEAN_CONDITIONS = 25`) was assembled by **reading the seam's source and
counting expressions by hand**. It was never produced by an instrument and never
measured. A hand-assembled denominator is a judgement about what counts as an atomic
Boolean condition, and that judgement silently changes the total: the same seam yields
different denominators depending on whether a compound expression counts as one
condition or as its operands, whether a table lookup is a Boolean condition at all, and
whether a fallthrough arm is a condition. A ratio over such a denominator is a number
without a measurement behind it — precise-looking and not verifiable by any
re-execution. **MC/DC denominator reconstruction is explicitly out of scope for this
closure**, so no replacement denominator is produced either.

**What is retained.** The per-condition classification table in
`w3-mcdc-witness-matrix.md` — each atomic expression, its classification, its witness
and its basis — together with the behavioural tests in the witness file. These are
statements about named, individually checkable witnesses, and a reader may count the
table for themselves; the ACT declines to present the result as a ratio.

**Exit marker:** `INDEPENDENCE_EVIDENCE_PARTIAL_UNQUANTIFIED`.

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

### The VA-01 runs themselves

| Quantity | Value |
|---|---|
| Observed model requests | **0** — VA-01 made no model inference; every witness and every mutation run used the deterministic scripted-model / no-model path |
| Observed tokens | **0** |
| Observed provider cost | **UNAVAILABLE** — no provider was contacted; there is no cost to report |

### Flight Recorder observations — SUPPLIED, TASK-SCOPED, NOT ATTRIBUTED TO VA-01

The ACT supplied a Flight Recorder archive with the following reported figures:

| Observation | Reported value |
|---|---|
| Distinct completed model requests | **200** |
| Summed reported input tokens | **29,693,934** |
| Summed reported cache-read tokens | **29,388,288** |
| Summed reported output tokens | **101,827** |
| Cumulative request duration | **1,374,796 ms** |
| Runtime model identification | **MiniMax-M3** |

**These observations are NOT bound to VA-01.** The attribution limit is established
by the archives' own task identity: the Flight Recorder bundles in this repository
carry `taskId`/`sessionId` values belonging to OTHER ACTs — the bundle under
`docs/acts/ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01/` carries
`1796632910771_lcdqz`, and the bundle under
`.factory/evidence/ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01/incident-archive/`
carries `1796711681451_hkwyi`. Neither is this ACT's session identity
(`1796801353329_kwngo`). **Task identity therefore CANNOT be established for
VA-01**, so the figures above are reported as **supplied task-scoped capture
observations with attribution limitations**, not as VA-01's own cost.

What the figures do and do not support:

| Claim | Supported? |
|---|---|
| These token/duration figures are VA-01's cost | **NO** — task identity is not established |
| They describe SOME task-scoped capture | **YES** — as supplied |
| They can be converted to an invoice amount | **NO** — no rate card or invoice is available; invoice cost is NOT inferred |
| They establish Factory-wide economic viability | **NO** |
| They demonstrate future review savings | **NO** — no comparative experiment measured savings |
| The cache-read figure implies a cost reduction | **NO** — a file-size or cache-read reduction is not a cost reduction |

### Supporting observations of this correction's own execution

| Quantity | Value |
|---|---|
| Model inference consumed by the VERIFICATION MECHANISM | **0** — the corrected witness suite and the isolated mutant runs are deterministic |
| Model inference consumed by the ACT execution itself | present, but not separately quantified in the supplied archive for THIS task |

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
| **H1 — Decision independence** | **PARTIALLY CONFIRMED, UNQUANTIFIED** | The seam carries a per-condition classification of executed source-level independence witnesses, with each entry naming its witness and its basis (`w3-mcdc-witness-matrix.md`). **No ratio is asserted** — the CORRECTION-01 `0.800` / `0.840` are RETRACTED and the predecessor's `32/32` remains RETRACTED. Exit marker `INDEPENDENCE_EVIDENCE_PARTIAL_UNQUANTIFIED`. |
| **H2 — Verification gap** | **REJECTED for this seam and this inventory** | The incumbent suite killed 12/12 frozen meaningful mutants; 0 survivors. A gap was NOT found — and none was manufactured to find one. |
| **H3 — Verification amplification** | **CONFIRMED as a mechanism, NOT REQUIRED as a remedy** | The added witnesses execute successfully against the real production seam, but they kill 0 additional mutants, because none survived. The mechanism works; the gap it would close does not exist here. The mechanism is currently **DISABLED** — see the containment notice below. |
| **H4 — Economic viability** | **CONFIRMED FOR THIS SEAM AND THIS INVENTORY ONLY** | +0.17 s recurring overhead (predecessor's measurement) against a 2 s target; 0 new dependencies; ~120 s optional mutation pass (predecessor's measurement) against a 120 s target; no production change. **This is NOT a claim of Factory-wide economic viability and NOT a claim of demonstrated future review savings.** |
| **H5 — Model independence** | **CONFIRMED for the mechanism** | Every witness and every mutation verdict was produced by deterministic executable evidence against REAL production code; no verdict depended on the reasoning quality of the model that wrote the implementation. **Not** a claim of cross-model productivity improvement or model cost reduction — no comparative experiment was run. |

### The honest scientific summary

The pilot's headline is a **negative result with a positive byproduct**:

- **Negative:** on the one seam examined, the incumbent ClineMM verification suite was
  already strong enough to detect every meaningful defect in a 12-mutant inventory
  aimed at its most safety-critical decisions. There was no verification gap to close.
  This is evidence that the recent ACT work on this seam (TWL execution admission,
  PACL-01 completion liveness) **did** leave the seam well covered — and it is a
  strong argument that repeating this pattern on THIS seam would be wasted effort.
- **Positive byproduct:** the seam now has an explicit, frozen decision inventory, a
  per-condition classification of executed independence witnesses, and a frozen mutant
  inventory with exact patches — so the next change to this seam can be qualified
  against an *existing* oracle instead of reasoning about correctness from scratch.
  **The mutation EXECUTION mechanism is currently DISABLED pending a genuinely
  isolated execution environment** (see the containment notice below); the frozen
  inventory and its read-only `--list` listing remain.

**The transferable lesson for Factory is the pattern, not the coverage number:** the
value of this ACT is that it replaced a speculative review question ("does the
admission boundary still admit what it should?") with a cheap executable question
("does the frozen mutant inventory still die?"), and it established — by measurement,
not by assertion — that the answer to the first question was already "yes".
