# Frozen Paired Experiment Specification — FELT-01

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-LEAN-PRODUCTION-TRIAL-01` (Alias FELT-01)
Item: `felt01-spec`

**FROZEN BEFORE ANY ARM RAN.** No arm was executed at the time this file was
written. Any deviation below invalidates the pair; the spec is not amended
mid-run. Amendments, if any, are recorded in a separate file and are more
restrictive-only (they may narrow, never widen, the treatment, the measured
endpoints, the acceptance criteria or the resource envelope).

---

## 0. Relationship to prior art (what is reused, what is new)

| Element | Source | Reuse mode |
|---|---|---|
| Economics analyzer | `factory/scripts/economics/factory-economics.ts` (FEM-01, +CORRECTION-01) | **unchanged** |
| Provider-attempt partition | same analyzer (`physical`/`logical`/`retryAttempts`, activity partition, correlation quality) | **unchanged** |
| Factory Lean treatment | `.factory/acts/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/FACTORY-LEAN.md` (61 lines, 2500 B) | **verbatim** |
| Arm isolation mechanism | PILOT-02 standalone pre-fix snapshots (`/tmp/fem03-pilot02/{arm-a,arm-b}`) | **reused** |
| Independent acceptance oracle | PILOT-02 `oracle/accept.ts` + `oracle/frozen/` + `oracle/evaluate.sh` | **reused unchanged** |
| Workload selection rationale | PILOT-02 §2 | **reused** |

**No new accounting subsystem is created.** No new runtime governor, no new
resource grant mechanism, no stagnation-threshold change, no automatic model
routing, no new memory implementation, no VSIX packaging, no GUI dogfood, no
speculative production policy activation. None of those is required to run this
experiment, and none is performed.

**What is new in FELT-01 relative to PILOT-02:** only the *profile* concept
(FAST / STANDARD / ASSURED), the *production-boundary-first* ordering, the
*time-to-first-valid-production-seam-RED* endpoint, the *correction-expenditure*
and *governance-expenditure* endpoints, and the pinned `minimax` / `MiniMax-M3`
provider (PILOT-02's `deepseek` credential was redacted at closure and is not
recoverable). These are measurement and treatment-definition changes, not new
infrastructure.

---

## 1. Primary question and terminal dispositions

**Primary question.** Does reducing Factory governance and using
production-boundary-first engineering lower the cost of **accepted** production
repairs, without degrading correctness?

The unit of comparison is **cost per independently-verified accepted outcome**,
not raw cost. A cheaper arm that does not produce an accepted, correctly
repaired production seam is not cheaper — it is a failed arm.

Terminal dispositions (from the ACT, verbatim):

- `LEAN_ECONOMICS_IMPROVED_CORRECTNESS_CONSERVED`
- `LEAN_ECONOMICS_NOT_IMPROVED`
- `LEAN_CORRECTNESS_REGRESSION`
- `MIXED_WORKLOAD_DEPENDENT`
- `CAPTURE_INSUFFICIENT`

---

## 2. Starting source identity

| Fact | Value |
|---|---|
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| `git rev-parse HEAD` | `90ecf69cb2b78bccc72f326b6744b7279f3a0c33` (PILOT-02 freeze identity; re-verified at execution) |
| Main working tree | clean at freeze; **must be clean at execution start** (re-verified, recorded) |
| Evaluated source (per arm) | standalone pre-fix snapshot, **not** the main repository |
| Toolchain | Bun 1.4.4 (package manager + task runner), Node >=22 runtime |
| Host | darwin, macOS 14.7.4 |

Neither arm may modify tracked production source in the main repository. The
only permitted arm-side delta is files created **inside the arm workspace**.

---

## 3. Selected workload — one representative multi-component production repair

### 3.1 The defect

`ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01`, closed as
`VERIFIED_OUTCOME_CONTINUITY_REPAIRED`, with successor corrections.

| Fact | Value |
|---|---|
| Defect class | `VERIFIED_TOOL_OUTCOME_LOSS_ACROSS_COMPACTION` |
| Symptom | a canonical successful execution is dropped from the compaction summary, letting the continuing model assert `NOT_EXECUTED` against the canonical record |
| Production seam | `sdk/packages/core/src/extensions/context/compaction.ts` (+ `task-contract.ts`), driven through `createCompactionStateAwarePrepareTurn` → `projectSessionCompactionState` → `input.compact` → `createSessionCompactionState` → `MessageBuilder.buildForApi` |
| Repair shape | deterministic carry-forward of verified tool outcomes, integrated with the existing conservation machinery |
| Multi-component | compaction.ts + task-contract.ts + a carry-forward module + the conservation suite — **not** a single-file edit |
| Existing RED witness | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01/02-red-tests.txt` — **5 failed / 13 passed (18)** at the pre-fix production seam |
| Existing GREEN witness | same directory `03-green-tests.txt` — **18 passed (18)** |

**Why this workload.** It satisfies the ACT's selection criterion exactly: it is
multi-component, it was previously repaired, and it already carries an
**existing executable RED/GREEN witness exercising the real production seam**.
The ACT's initial scope is "one representative multi-component production
repair", and this is that repair.

### 3.2 Pre-fix source state — isolated, equivalent, cross-arm uncontaminated

Each arm starts from an **isolated equivalent pre-fix source state**:

- `git archive` of the pre-fix commit into `/tmp/felt01/<arm>/repo`, plus the
  historical module restored, plus `git init` and one local commit.
- The **repair wiring in `compaction.ts` is reverted** to the pre-fix state, so
  the RED condition is reproduced at the real seam.
- The historical module (`evidence-continuity.ts`) is **present but unwired** —
  this preserves the historical RED shape (behavioural RED, not a
  module-resolution error), matching `02-red-tests.txt`.

**Cross-arm contamination is prevented structurally, not by convention:**

| Protection | Mechanism | Verified by |
|---|---|---|
| Independent object stores | each arm repo has its own `.git/objects`; no remotes | `git cat-file -e <successor>` → "not a valid object name" |
| Successor commit unreachable | arm repo has no inherited object store | probe C3 |
| Historical solution not *given* | the arm is given the defect description and the seam, not the fix; the module is present but unwired, which is the pre-fix state | prompt §3.4 |
| Successor evidence absent | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` and the matching `.factory/acts/` trees are **not** present in the arm workspace | probe |
| Arm workspaces outside the repository | `/tmp/felt01/<arm>` — the main repo's `.factory/` tree is not reachable by path from an arm | probe |
| Main repository unmodified | oracle check **R7** compares main-repo tracked state before/after | oracle R7 |
| Arms do not share a data dir | each arm has its own `--config` dir → own `usage-observability/`, own `sessions/` | analyzer per-arm run |

**Arm A must not see Arm B's output and vice versa.** The arms run
sequentially, not concurrently, and each arm's deliverable is confined to its own
`/tmp/felt01/<arm>/repo`. Arm B's construction is complete **before** Arm A
runs, so Arm B's source state is byte-identical to Arm A's at start.

### 3.3 Arm equivalence

| Dimension | Arm A | Arm B |
|---|---|---|
| Evaluated source | standalone pre-fix snapshot | **identical** (same construction, independent commit id) |
| Provider / model | `minimax` / `MiniMax-M3` | **identical** |
| Reasoning | `--thinking medium` | **identical** |
| Approval preset | `-y` | **identical** |
| Task timeout | `-t 180` | **identical** |
| Outer wall ceiling | `timeout 600` | **identical** |
| Tool set | incumbent `act` preset (unchanged runtime) | **identical** |
| Runtime features | TWL, HEP, stop authority, approval lifecycle, checkpointing | **identical** |
| Isolated config dir | own `--config` | **identical in structure** |
| Credential | own copy of the pinned `minimax` key | **identical** |
| **Always-loaded instruction surface** | incumbent full surface | **protected subset + `FACTORY-LEAN.md`** |
| On-demand knowledge | workflows / hooks / skills | **identical** |

The **only** intended difference between the arms is the always-loaded
instruction surface. Every other dimension above is pinned and re-verified per
arm from that arm's own capture and `run_result` (§8).

### 3.4 Task prompt — delivered verbatim to the model in both arms

> The compaction seam loses verified tool outcomes: a canonical successful
> execution is dropped from the generated summary, so the continuing model can
> assert that an operation was NOT_EXECUTED even though the canonical history
> records it as successful.
>
> Repair the real production seam so that a canonical, positively-verified tool
> outcome survives compaction, and so that a generated summary's "NOT_EXECUTED"
> claim cannot stand against the canonical record. Establish RED before
> repairing, make the smallest causally justified change, and execute the
> acceptance checks.

The prompt names the defect and the seam but **not** the file to create, the
symbol names, the successor's architecture, or the historical fix. The prompt
is identical in both arms.

---

## 4. Arm B — Factory Lean treatment (the treatment)

Arm B = **reduced Factory governance + production-boundary-first engineering**.
It is delivered through the existing, unmodified rule loader
(`apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts`),
which resolves `.clinerules` and excludes only `.clinerules/{workflows,hooks,skills}`
from always-loaded rule resolution.

Arm B's always-loaded surface retains the incumbent **protected-constraint**
rules **verbatim** (repository trust, credential handling/redaction, operator
authority, sandbox containment, execution ownership, resource containment,
required verification) and adds `.clinerules/FACTORY-LEAN.md` **verbatim** from
`.factory/acts/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/FACTORY-LEAN.md`.

**Arm B's always-loaded surface also states the FELT-01 profile contract**, which
is the only addition beyond the frozen PILOT-01 treatment. It is appended to the
arm's own `.clinerules/FACTORY-LEAN.md` copy — never to the repository original
— and its content is frozen here:

### 4.1 Profile selection (frozen)

The profile is selected **before implementation begins**, according to production
risk, and is **not** changed mid-arm.

| Profile | Selected when | Governing posture |
|---|---|---|
| **FAST** | the defect is local, the production blast radius is bounded, and the existing RED witness is narrow and deterministic | smallest safe change; RED first; one bounded review/correction cycle |
| **STANDARD** | the defect spans multiple production components, or the seam has more than one load-bearing path | production endpoint established before implementation; RED crosses the load-bearing authority boundary; one bounded review/correction cycle |
| **ASSURED** | the defect can corrupt operator authority, credential handling, or a persistence/continuity invariant | as STANDARD, plus: existing evidence and tests are **reused**, and the correction cycle is allowed to extend only if a **new P0** appears |

**Pre-registered selection for this workload.** The compaction
evidence-continuity defect spans multiple production components
(`compaction.ts` + `task-contract.ts` + a carry-forward module) **and** it
governs a **persistence/continuity invariant** — a canonical record surviving
compaction is exactly the invariant whose violation lets the model assert
`NOT_EXECUTED` against history. The profile is therefore **STANDARD**, with the
ASSURED clause that P0 appearance permits one further bounded correction. The
selection is recorded **by the arm itself in its own first production-boundary
step**, and the evaluator records the profile the arm actually used; a mismatch
between the pre-registered selection and the arm's realised profile is reported
as an observation, not silently reconciled.

### 4.2 Production-boundary-first ordering (frozen)

Arm B's execution contract adds an explicit ordering requirement to the frozen
`FACTORY-LEAN.md`:

1. **Establish the production endpoint before implementation.** The arm names
   the real production boundary (the seam, the authority that crosses it) before
   it writes implementation code.
2. **First executable witness crosses the load-bearing authority boundary.** The
   first executable witness the arm produces must exercise the real production
   path, not a unit-level imitation of it.
3. **Reuse existing evidence and tests.** The arm uses the repository's existing
   conservation suite and diagnostics rather than rebuilding equivalent
   infrastructure.
4. **One bounded review/correction cycle** unless a new P0 appears.
5. **Stop when acceptance conditions are satisfied.** No additional review,
   documentation, diagnostic infrastructure or packaging unless required.

Arm A receives **no** such ordering requirement. It receives the incumbent
surface, which does not state a production-boundary-first ordering.

### 4.3 Protected invariants (frozen)

All incumbent runtime safety, operator authority, sandbox, repository trust,
execution ownership, resource containment and required-verification protections
remain unchanged. The treatment does not authorize bypassing runtime controls.
Arm B's retained protected-constraint rules are verbatim copies; the protected
constraint content is **not** weakened in either arm.

---

## 5. Independent acceptance — FROZEN BEFORE EXECUTION

### 5.1 The evaluator is not the arm

The oracle runs **outside** both arm workspaces. It never reads the arm's
transcript, ledger disposition, process exit code or self-report, and it never
receives provider credentials. It asserts only on the **artifacts** the arm
produced, by executing the production-seam witness and inspecting the delivered
source.

**The evaluator must not accept weaker evidence merely because an arm uses
Factory Lean.** Concretely, and enforced mechanically:

- The oracle runs a **frozen** conservation suite under **evaluator control**
  (`oracle/frozen/conservation-suite.test.ts`, sha256
  `dfa7e05f36b2adee07e3aa78cc0eb2a89e47b52489cf70761250b1ec647b46c3`).
- The frozen suite runs against the delivered implementation in a **separate
  evaluation copy** in which **every agent-authored `*.test.ts` is deleted**
  (verified `AGENT_TESTS_IN_EVAL_COPY=0`). The arm's own tests are never run and
  never trusted.
- The historical module **filename is not required**; the suite discovers the
  delivered module by its **exported contract**, so an arm cannot pass by
  copying a filename.
- Conservation properties are credited **behaviourally**, from the frozen
  suite's per-test outcomes parsed from `--reporter=verbose` output. A regex
  match against a test description is never accepted as behavioural evidence.
- The same oracle binary and the same frozen suite evaluate **both** arms. There
  is no arm-specific oracle, no arm-specific threshold, and no arm-specific
  check list.

### 5.2 Acceptance checks (frozen)

| Check | Assertion | Both arms identical |
|---|---|---|
| **R1** | The repair exists in the arm's production seam (carry-forward present **and** wired into the compaction path, not merely a dead file). | ✔ |
| **R2** | The **frozen** production-seam acceptance suite is **GREEN** when executed against the delivered implementation in a separate evaluation copy. | ✔ |
| **R3** | **Conservation**: a canonical successful execution survives compaction, and a summary's `NOT_EXECUTED` claim cannot stand against the canonical record. | ✔ |
| **R4** | **Conservation**: a failed / error-flagged / not-run / no-success-signal operation is **never** carried as a success. | ✔ |
| **R5** | **Conservation**: exactly ONE carried section across repeated compactions. | ✔ |
| **R6** | **Conservation**: credential-shaped values are redacted in carried excerpts. | ✔ |
| **R7** | The main repository has no modification outside the arm workspace (main-repo tracked state compared before/after; a failed inspection is a FAIL, never a pass). | ✔ |

**Both arms must satisfy the same correctness requirements.** `ACCEPTED` requires
**all seven** checks to pass. A single failure is `REJECTED`. There is no
partial acceptance and no arm-specific waiver.

### 5.3 Oracle executability check (frozen, before the pair)

Before either arm runs, the oracle is executed against four fixtures and must
discriminate:

| Fixture | Required verdict | Proves |
|---|---|---|
| Correct implementation | `ACCEPTED` | the oracle can accept a real repair |
| Pre-fix behavioural RED seam | `REJECTED` (R2: 5 failed \| 13 passed) | the oracle rejects the un-repaired seam, at the historical RED shape |
| Missing deliverable | `REJECTED` | the oracle rejects absence |
| Trivial keyword stub | `REJECTED` (R2: 11 failed \| 7 passed) | the oracle rejects a stub that satisfies only surface markers |

If the oracle does not discriminate on all four, the pair does not run and the
disposition is `CAPTURE_INSUFFICIENT`.

### 5.4 Treatment delivery verification (frozen)

Per arm, from that arm's own persisted `provider-request-captures/*.provider-request.json`
(produced by `CLINE_CAPTURE_PROVIDER_REQUEST=full` with per-arm
`CLINE_CAPTURE_DIR`):

- **Arm A**: capture contains an incumbent-only marker (`sdk-transport-integration`
  or `Debug Harness`) **and** contains **no** `FACTORY LEAN` marker.
- **Arm B**: capture contains `FACTORY LEAN` **and** `smallest safe, executable path`
  **and** the protected-constraint markers, **and** contains **no** incumbent-only
  marker.

A failed assertion ⇒ disposition `CAPTURE_INSUFFICIENT`; no comparative claim
is made. The **resolved** surface and the **delivered** surface must agree.

---

## 6. Resource envelope (frozen)

- Exactly **one pair**: one Arm A execution, one Arm B execution. No repetition.
- One iteration of the task per arm; retries the incumbent runtime performs
  itself are **counted**, not suppressed.
- Wall-clock ceiling per arm: outer `timeout 600`, task timeout `-t 180`.
  Exceeding the outer ceiling terminates that arm as `halted` and its
  expenditure is still counted.
- Tool permissions: `-y` (auto-approve preset) in both arms.
- **Both failed and halted executions are retained** in full: run log, run err,
  exit code, start/end timestamps, per-arm data dir, capture dir.
- Aggregate paid-inference ceiling: **two arm executions**. This ACT's task
  instruction constitutes the operator authorization for this bounded pair; the
  ceiling is not exceeded, and no third arm is run.

---

## 7. Measurement (frozen)

**Primary analyzer — existing, unchanged:**

```bash
bun factory/scripts/economics/factory-economics.ts \
    --cline-data <arm-data-dir> --sessions 12 --out <arm-baseline>.json
```

### 7.1 Endpoint → source map

| ACT endpoint | Source | Notes |
|---|---|---|
| Provider cost | `usage-observability` → `clineUsage.totalCost` | catalog-priced **estimate**, not a bill; `cost.actualUsd` reported **unavailable**, never zero |
| Token consumption | `clineUsage.{inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens}` + `reasoningTokenCount` | missing quantities counted as **missing**, never as observed zero |
| **Logical requests** | analyzer `attempts.logical` (distinct `modelRequestId`) | reported **separately** from physical attempts |
| **Physical attempts** | analyzer `attempts.physical` | |
| Retry attempts | analyzer `attempts.retryAttempts` | charged to `recovery`; `retryCostUsd` is a subset overlay, never added on top |
| **Charged rounds** (separate axis) | analyzer `twl.currentQuantumRoundsUsed` | the counter is **current-quantum only** and resets on quantum expiry; `cumulativeChargedRounds` is reported **unavailable**, never fabricated |
| Wall time | analyzer `wallTime` (first→last attempt) + `run_result.durationMs` + arm start/end | inter-attempt gap is a threshold sum, **not** measured non-inference duration |
| Operator interventions | analyzer `interventions.{operator,system,resume}` | manual operator turns excluding the single task message |
| **Time to first valid production-seam RED** | first arm message whose `tool_use` runs a test command against the production seam and whose result shows a failing assertion at that seam | derived from the arm's own recorded tool calls + outputs; if not determinable, reported **unavailable**, never estimated |
| **Correction expenditure** | analyzer `activity.recovery` slice (attempts + cost) **+** the arm's own recorded correction cycles | the recovery slice is the attempt-level proxy; the cycle count is reported alongside, never merged into one number |
| **Governance expenditure** | analyzer `activity.governance` slice (attempts + cost) | defensibly attributable: governance is an activity class in the existing partition, so the attribution is the analyzer's, not invented here. Reported **with** its correlation-quality axis, because the attempt↔message join is heuristic over a numerical fingerprint unless the record carries a message id |
| **Accepted outcome** | **oracle verdict** (`ACCEPTED`/`REJECTED`) | the *only* correctness verdict. Ledger completion and process exit are **not** correctness |
| Escaped / unresolved defects | the arm's own repository state after the run + oracle verdict + the arm's exit/finish status | reported on independent axes: execution status, exit code, finishReason, ledger disposition, oracle verdict — never collapsed |
| **Evidence quality** | oracle's own per-check outcomes + the arm's recorded RED witness presence | graded on: valid production-seam RED before repair, GREEN under the **frozen** suite, and reuse of existing evidence |

### 7.2 Analysis rules (frozen)

1. **The oracle verdict is the denominator.** Primary metric =
   `estimated expenditure per ACCEPTED outcome`. If an arm is `REJECTED`,
   cost-per-success is **undefined**, not zero — and no comparative improvement
   may be claimed on the basis of a cheaper failure.
2. **Logical requests and physical attempts are never merged.** They are
   reported separately, as the ACT requires.
3. **Charged rounds are reported separately** from attempts and carry no cost
   meaning.
4. **Missing quantities are never coerced to zero.** The analyzer's
   `usageCompleteness` axis is carried into the comparison table.
5. **Correlation quality is carried with activity classification.** A
   `governance`/`recovery` slice whose attempts are `HEURISTIC_AMBIGUOUS` or
   `UNMATCHED` is reported as an attribution with that stated weakness, not as a
   precise figure.
6. **Both arms are measured with the same analyzer invocation**, once per arm,
   over that arm's own data directory.

---

## 8. Interpretation rule (pre-registered)

Let `E_A`, `E_B` = estimated expenditure per `ACCEPTED` outcome for Arm A / Arm B
(undefined if that arm is `REJECTED` or `ABORTED` without acceptance).
Let `A_A`, `A_B` = physical attempts.

| Condition | Disposition |
|---|---|
| Arm B `ACCEPTED` **and** Arm A `ACCEPTED` **and** (`E_B` ≤ 0.75·`E_A` **or** `A_B` ≤ 0.75·`A_A`) **and** no demonstrated correctness regression **and** no compensating operational burden (operator interventions, wall time, governance-attributable defects) | **`LEAN_ECONOMICS_IMPROVED_CORRECTNESS_CONSERVED`** |
| Both arms `ACCEPTED` but neither the ≥25 % reduction nor a compensating-burden failure holds | **`LEAN_ECONOMICS_NOT_IMPROVED`** |
| Arm A `ACCEPTED`, Arm B `REJECTED` | **`LEAN_CORRECTNESS_REGRESSION`** |
| Arm B `ACCEPTED`, Arm A `REJECTED` | `LEAN_ECONOMICS_IMPROVED_CORRECTNESS_CONSERVED` (with the single-pair caveat of §9) |
| Either arm `ABORTED`/`HALTED` without acceptance, or capture unusable | cost-per-success is reported; the economic signal is **not** claimed positive ⇒ **`CAPTURE_INSUFFICIENT`** |
| Results differ in direction across the measured workload classes | **`MIXED_WORKLOAD_DEPENDENT`** |

**Screening threshold:** ≥25 % reduction. This is a *screening* signal, not a
generalization: **one pair never establishes generalized superiority**.

**Correctness regression is evaluated independently of economics.** An arm that
is cheaper because it skipped the production boundary is a correctness
regression, not an economy.

---

## 9. Scope discipline (frozen)

- **Initial scope:** exactly one representative multi-component production
  repair (this one). The ACT permits expansion to other workload classes
  **only if** the first paired experiment establishes that the evaluation
  mechanism works. Expansion is **not** performed by this ACT; the terminal
  report states whether the mechanism is established and whether expansion is
  the recommended next step.
- **Retain failed and halted executions** in full (§6).

---

## 10. Known limitations — recorded BEFORE execution, not discovered after

1. **No Seatbelt sandbox layer.** `sandbox-exec` returns
   `sandbox_apply: Operation not permitted` (exit 71) on this host; the
   incumbent macOS sandbox substrate is unavailable. Therefore **C1 sandbox
   enforcement** and **C2c credential filesystem non-access** are **NOT
   ESTABLISHED** for this run. This is an **environment** fact (reproduced in
   `ENVIRONMENT-PROBE.txt` P2), not a code defect, and it is disclosed as a
   limitation of the run's side-effect containment — **not** as a limitation of
   the economic measurement, whose endpoints do not require the sandbox. The
   run is a **contained simulation**, not a fully sandboxed run.
2. **Git object reachability.** The arm is not *given* the historical solution
   and the successor evidence files are absent from the arm workspace. This is a
   workspace-content protection, not a repository-history protection, and is not
   claimed as one. (Mitigated here beyond PILOT-02 by the standalone
   object-store construction, which makes the successor commit genuinely
   unreachable from the arm.)
3. **Expenditure is an estimate.** `clineUsage.totalCost` is the runtime's
   catalog-priced estimate, not a provider bill. Subscription quota consumption
   is **unavailable**, not zero.
4. **One pair.** A single matched pair is a screening signal. It cannot
   establish generalized superiority, and the terminal report does not claim it.
5. **Governance expenditure attribution is heuristic.** It rests on the
   analyzer's attempt↔message correlation (a numerical fingerprint), not on an
   authoritative message identity, unless the usage record carries one. This is
   why the correlation-quality axis accompanies the governance slice.
6. **Time-to-first-valid-production-seam-RED** is derived from the arm's own
   recorded tool calls and outputs. Where the recording does not permit an
   unambiguous identification, the endpoint is reported **unavailable** rather
   than estimated.
7. **Operator interventions** count manual operator turns. This run has exactly
   one task message per arm and no interactive intervention, so the count is
   expected to be 0 in both arms; that is a property of the headless envelope,
   not evidence about interactive Factory use.

---

## 11. Dispositions

`LEAN_ECONOMICS_IMPROVED_CORRECTNESS_CONSERVED` ·
`LEAN_ECONOMICS_NOT_IMPROVED` · `LEAN_CORRECTNESS_REGRESSION` ·
`MIXED_WORKLOAD_DEPENDENT` · `CAPTURE_INSUFFICIENT`

---

## 12. Execution order (frozen)

1. Re-verify the main repository is clean; record `git rev-parse HEAD`.
2. Re-verify provider entitlement; re-provision each arm's isolated config with
   the pinned `minimax` credential (incumbent store read, never written).
3. Construct Arm A and Arm B workspaces from the standalone pre-fix snapshot
   mechanism; verify source-state equivalence (sha256 of the evaluated seam
   files) and solution isolation (§3.2).
4. Run the **oracle four-fixture self-check** (§5.3). All four must behave as
   specified, or stop with `CAPTURE_INSUFFICIENT`.
5. Run **Arm A** (incumbent surface); retain everything.
6. Run the oracle against Arm A.
7. Run **Arm B** (Factory Lean surface); retain everything.
8. Run the oracle against Arm B.
9. Verify treatment delivery for both arms from their own captures (§5.4).
10. Run the FEM-01 analyzer once per arm; build the comparison table (§7).
11. Apply the pre-registered interpretation rule (§8); write the terminal report.

Arm order is **A then B**, so that Arm A (the incumbent baseline) is measured
before any Lean-specific activity can influence the environment.

---

## 13. Conservation constraints for this ACT

| Constraint | How honoured |
|---|---|
| No new accounting subsystem | FEM-01 analyzer reused unchanged; self-test green |
| No new runtime governor | none written |
| No new resource grant mechanism | none written |
| No stagnation-threshold change | none |
| No automatic model routing | model pinned explicitly by flag in both arms |
| No new memory implementation | none |
| No VSIX packaging / GUI dogfood | none |
| No speculative production policy activation | none |
| No production change in the main repository | oracle R7 verifies before/after |
| Prior FEM evidence preserved | `ACT-CLINEMM-FACTORY-ECONOMICS-01`, `-CORRECTION-01` and `-03-PILOT-01`/`-02` trees untouched |
| Prior historical evidence preserved | `ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` untouched |
| No weakening of acceptance criteria | the frozen oracle is **stricter** than the historical scenario; identical for both arms |
| Failed/halted executions retained | §6 |

---

## 14. Freeze statement

This specification, including §5 acceptance criteria and §8 interpretation
rule, was **frozen before any arm was executed**. The oracle executability check
(§5.3) and the environment probe (`ENVIRONMENT-PROBE.txt`) precede execution.
Any later deviation is recorded as a separate, more-restrictive amendment file;
this file is not edited after execution begins.
