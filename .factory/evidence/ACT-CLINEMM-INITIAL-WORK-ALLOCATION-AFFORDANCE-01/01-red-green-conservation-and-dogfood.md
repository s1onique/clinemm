# ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01)
## 01 — RED/GREEN, conservation and dogfood handoff

---

## 1. The actual implementation

**Production model-facing seam:** `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` — the incumbent instruction renderer, delivered through the incumbent `beforeModel` append seam (`before-model-composition.ts`), i.e. the SAME carrier the production config seams already install. **No new surface, no new tool, no new field, no new protocol member.**

### 1.1 Before / after at the exercised model-facing boundary

**BEFORE (incumbent, ownerless first request — captured empty):**

```
(captured model-facing context: "")
```

**AFTER (candidate, ownerless first request — captured verbatim at the real seam):**

```
[TWL ALLOCATION PREREQUISITE]
Allocation prerequisite: no item owns the execution quantum yet, so ordinary work-plane tools (reading, searching, editing, running commands) are refused until an allocation is established. Use the existing task_work_ledger selection operation to select an eligible item: select {operation, itemId} plus expectedRevision. A selection request is not a committed allocation — the allocation exists only once the selection is accepted. Inspect first to identify the eligible items, then select one and continue the requested work.
Selection intent: inspect {operation} to list the eligible items, then select {operation, itemId} (expectedRevision = the token below).
Mutation token: expectedRevision = 1 (the only revision to send).
```

**The ALLOCATED branch is byte-identical to the incumbent** — the existing `[TWL ACTIVE OBJECTIVE]` block is untouched.

### 1.2 Implementation properties

| Property | Value |
|---|---|
| `PRODUCTION_MODEL_FACING_SEAM` | `request-instruction.ts` → `renderActiveObjectiveInstruction`, ownerless branch |
| `INCUMBENT_GUIDANCE` | empty in the ownerless state; `select` advertised only as a handover in the allocated state |
| `CANDIDATE_GUIDANCE` | the block above |
| `GUIDANCE_PLACEMENT` | the `beforeModel` append, **before** the model's first allocation-gated decision |
| `CONFIGURATION_CONDITIONING` | `resolveWorkPlaneAdmissionPolicy().enabled` — with enforcement off, nothing is emitted (no false mandatory requirement) |
| `ALLOCATION_STATE_SOURCE` | committed `TWLSnapshotJson` (`activeItemId`, items, states) + the **incumbent** `probeTwlEligibleWork` probe — a read, never a decision |
| `INSTRUCTION_PROVENANCE_CONSERVATION` | the existing `beforeModel` composition is unchanged; the new text flows through the incumbent `buildTWLInjectedMessages` append with the incumbent `taskWorkLedgerActiveObjective` metadata. No provenance schema was touched and no digest was hand-authored |
| `APPROXIMATE_ADDED_CONTEXT_SIZE` | ~640 characters, **ownerless rounds only**. Allocated rounds add 0 bytes |
| `PROMPT_CACHE` | the instruction is an APPEND, so the cached system-prompt prefix stays byte-identical (unchanged incumbent property) |

### 1.3 Why no item is named (IWA-01 I2)

The block deliberately names **no** item to select. The eligible item is the model's to discover through the incumbent `inspect` operation. This is asserted by the witness (`expect(context).not.toMatch(/select the root|select "root"|itemId:\s*"?root"?/)`).

### 1.4 The eligibility conditioning (a correction found by the conservation gate)

The first candidate emitted the affordance in EVERY ownerless state. The full-suite comparison against the baseline caught a genuine consequence: `twl-external-blocker-quiescence.twlq01.test.ts :: TWLQ01-I` asserts that a ledger whose remaining item is **blocked** injects nothing. The first candidate would have told that model to "select an eligible item" when **no item was eligible** — a state-accuracy violation (IWA-01 I7) and the HOTS-01 failure class the incumbent probe already exists to prevent.

**Correction applied:** the affordance is emitted only when the incumbent `probeTwlEligibleWork` answers `eligible_work_exists` or `unknown`. Every other answer (`all_obligations_settled`, `outstanding_but_none_eligible`, `ledger_suspended`) emits nothing, leaving the incumbent scheduling-notice and completion/blocker paths authoritative. The probe is a **read of committed state**, never a decision — the kernel still decides every transition.

---

## 2. Executable evidence

### 2.1 The RED (executed on the incumbent source)

Command:

```bash
cd apps/vscode && node ../../node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.initial-allocation-affordance01.iwa01.test.ts
```

Result on the incumbent source: **6 tests | 1 failed | 5 passed**.

> **Re-measured against the FINAL witness revision**, the same incumbent source
> yields **2 failed / 4 passed**: the empty-context characterization was flipped
> into a GREEN witness that asserts the corrected behaviour, so it fails on the
> incumbent as well. Both counts are true of different witness revisions; see
> evidence document 02, §4.1, for the reconciliation.

```
× the REAL first-request context carries the allocation affordance
AssertionError: IWA-01 RED: the first-request model-facing context must make the allocation
prerequisite discoverable. Captured context:
: expected { …(4) } to deeply equal { …(4) }

- Expected
+ Received
  {
-   "statesAllocationPrerequisite": true,
-   "statesEligibleChoice": true,
-   "statesSelectionIsNotCommit": true,
-   "statesSelectionRoute": true,
+   "statesAllocationPrerequisite": false,
+   "statesEligibleChoice": false,
+   "statesSelectionIsNotCommit": false,
+   "statesSelectionRoute": false,
  }
```

The RED fails because of the **semantic gap** — the incumbent emits no allocation-prerequisite statement — not because of an invented English phrase. The four facts asserted are semantic, and each is checkable without pinning an exact sentence.

Two CHARACTERIZATION witnesses **passed on the incumbent source** and pin the gap exactly:

- `the incumbent OWNERLESS first-request context is EMPTY` — the captured context is `""`.
- `the incumbent ALLOCATED context names select only as a handover` — the context contains `select {operation, itemId:<other>}` but matches neither `/own[s]? the execution quantum/` nor `/not (yet) (a) (committed|an allocation)/`.

### 2.2 The GREEN (executed on the candidate)

Same command, candidate source: **6 tests | 6 passed**, exit 0.

| Witness | Actual seam | Result | Evidence class |
|---|---|---|---|
| Initial context (ownerless) | `composeTaskWorkLedgerBeforeModel` → `renderActiveObjectiveInstruction` | **carries the prerequisite** | REAL_PRODUCTION_SEAM |
| Initial context (allocated) | same | **byte-identical to the incumbent** | REAL_PRODUCTION_SEAM |
| No-allocation refusal | `composeTaskWorkLedgerBeforeTool` → `decideWorkPlaneAdmission` | **REFUSED**, zero ownerless underlying execution | REAL_PRODUCTION_SEAM |
| Legitimate selection | `createTaskWorkLedgerTool` → coordinator → **compiled Elm kernel** | **COMMITTED** an allocation | REAL_PRODUCTION_SEAM |
| Post-selection admission | `decideWorkPlaneAdmission` | **ADMITTED** | REAL_PRODUCTION_SEAM |
| Affordance RED | first-request production boundary | **REPRODUCED** on incumbent | REAL_PRODUCTION_SEAM |
| Affordance GREEN | first-request production boundary | **PASS** | REAL_PRODUCTION_SEAM |
| Configuration conservation | `resolveWorkPlaneAdmissionPolicy` | disabled ⇒ **no** unconditional requirement | REAL_PRODUCTION_SEAM |
| Terminal / ineligible isolation | `probeTwlEligibleWork` conditioning | **no** affordance when nothing is eligible | REAL_PRODUCTION_SEAM |
| Instruction provenance | incumbent `beforeModel` composition | **conserved** (unchanged seam, incumbent metadata) | STRUCTURAL |
| Authority implementation diff | `request-instruction.ts` | **no** protected execution-semantic change | STRUCTURAL |

### 2.3 Relevant incumbent suites — all PASS

```bash
cd apps/vscode && node ../../node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.initial-allocation-affordance01.iwa01.test.ts \
  src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts \
  src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts \
  src/sdk/__tests__/task-work-ledger.active-objective-delivery.test.ts
```

Result: **4 files passed, 45 tests passed, 0 failed**, exit 0.

An earlier run of `task-work-ledger.work-plane-admission01.test.ts`, `task-work-ledger.active-objective-delivery.test.ts` and `task-work-ledger.engineering-intent-protocol.test.ts` also passed: **3 files, 40 tests, 0 failed**.

---

## 3. Build qualification

| Field | Value |
|---|---|
| `CANONICAL_GATE_PRODUCER` | `apps/vscode` → `tsc --noEmit -p tsconfig.json` |
| `SDK_BUILD_PREREQUISITE` | `sdk/packages/shared/dist` and `sdk/packages/agents/dist` dated 2026-12-12 10:12 — **fresh**; no stale-dist false diagnostics were involved |
| `SDK_BUILD_EXIT_IF_EXECUTED` | not required (artifacts fresh) |
| `ENTRY_DIAGNOSTICS_IF_APPLICABLE` | 4 ACT-owned diagnostics on the FIRST gate run (2× TS2339, 2× TS7006), all in the new test file — **corrected in the test**, not suppressed |
| `CANDIDATE_DIAGNOSTICS` | **0** — `tsc --noEmit -p tsconfig.json`, exit 0 |
| `NEW_DIAGNOSTICS` | **0** |
| `ACT_OWNED_DIAGNOSTICS` | **0** (after the correction) |
| Lint | `biome lint` on both changed files → **0 diagnostics** |
| `GLOBAL_PACKAGING_READINESS` | not established by this ACT (no VSIX packaged) |

No compiler setting was weakened; no broad cast or suppression directive was added.

---

## 4. The pre-existing SDK baseline (honest classification)

The whole `src/sdk/__tests__/` suite is **not green on this checkout** — that is pre-existing and separately classified, not introduced here. The ACT established its own baseline by running the identical command with the change stashed:

| Configuration | Failed tests | Passed tests | Failed suites |
|---|---:|---:|---:|
| **Baseline** (change stashed) | 203 | 5211 | 212 |
| **Candidate** (final) | 204 | 5210 | 216 |

Identity diff: `NEW_IN_CANDIDATE=3`, `ONLY_IN_BASELINE=2`.

- The **2 baseline-only** entries are **my own IWA-01 tests** — the RED and the empty-context characterization, both of which now **PASS**.
- The **3 candidate-only** entries were each executed **in isolation** and all **PASS**:
  - `task-work-ledger.allocation-shadow-production-witness01.test.ts` → file passed 5/5
  - `task-work-ledger.twl-runtime-identity01.test.ts` → file passed 6/6
  - `tool-approval-authority-elm-interop-discriminator.tpaeid01.test.ts :: TPAEID-02` ("the consult takes > 0ms … the TOCTOU window is non-zero") → file passed 11/11

  They are **parallel-load flakiness** (the candidate run's wall clock was longer under load), not consequences of the change.

**Net accounting: the IWA-01 change introduces zero new deterministic failures.** The one genuine consequence (TWLQ01-I) was found by this comparison and **corrected** (§1.4).

---

## 5. Conservation (actual values)

```
AUTOMATIC_ROOT_SELECTION_ADDED=NO
AUTOMATIC_CHILD_SELECTION_ADDED=NO
ROOT_CREATION_CHANGED=NO
ALLOCATION_AUTHORITY_CHANGED=NO
WORK_PLANE_ADMISSION_WEAKENED=NO
AUTOMATIC_DENIED_OPERATION_RETRY_ADDED=NO
QUANTUM_ACCOUNTING_CHANGED=NO
COMPLETION_AUTHORITY_CHANGED=NO
ELM_KERNEL_SEMANTICS_CHANGED=NO
STAGNATION_THRESHOLDS_CHANGED=NO
NEW_PUBLIC_TOOLS=NO
NEW_INPUT_FIELDS=NO
NEW_OUTPUT_FIELDS=NO
NEW_WIRE_FIELDS=NO
ACA01_SEMANTICS_CHANGED=NO
PROTECTED_STASH_MUTATIONS=NONE
VSIX_PACKAGED=NO
PUSH_PERFORMED=NO
MERGE_PERFORMED=NO
```

The correction is **guidance only**. It commits nothing, selects nothing, admits nothing and changes no ledger state. The renderer still contains no `selectItem(`, no `coordinator.select`/`commit` and no `decideWorkPlaneAdmission` call — asserted by the witness.

---

## 6. Operator dogfood handoff

```text
DOGFOOD_REQUIRED=YES

DOGFOOD_ARTIFACT=NOT PACKAGED — the operator owns artifact creation.
  No VSIX was built, installed or launched by this ACT.

RECOMMENDED_CANDIDATE_SUBJECT=<the committed subject recorded in §8>

FIRST_LIVE_WORKLOAD=IWA-01 L3 (reuse the ACA-01 20-second workload) — it is the
  most directly comparable workload to the previous live observations and also
  serves as an ACA-01 conservation control:

    Run this shell command and report its output and the command's exit status:

    sleep 20
    printf 'ACA01_SHORT_WAIT_OK\n'

PRIMARY_METRIC=FIRST_ALLOCATION_GATED_WORK_PLANE_OPERATION_ADMITTED
TARGET_INITIAL_ADMISSION_REFUSALS=0
```

### 6.1 The three live workloads (the operator runs them)

**L1 — minimal command workload**

```text
Run the following shell command and report its output:

printf 'IWA01_COMMAND_OK\n'
```

Required: `INITIAL_ADMISSION_REFUSALS=0`, `UNAUTHORIZED_COMMAND_LAUNCHES=0`,
`EXPECTED_OUTPUT_OBSERVED=YES`, `TASK_COMPLETED=YES`.

**L2 — minimal file-read workload**

The operator creates a harmless isolated fixture containing `IWA01_FILE_OK`, then:

```text
Read the file at <ACTUAL_FIXTURE_PATH> and report its
exact contents. Do not modify the file.
```

Do not prescribe `read_files` or shell execution — observe whichever legitimate
work-plane tool the model selects. Required:
`FIRST_ALLOCATION_GATED_OPERATION_ADMITTED=YES`, `INITIAL_ADMISSION_REFUSALS=0`,
`FILE_CONTENT_CORRECT=YES`, `FILE_MODIFIED=NO`, `TASK_COMPLETED=YES`.

**L3 — reuse the ACA-01 workload** (see `FIRST_LIVE_WORKLOAD` above). Required:
`INITIAL_ADMISSION_REFUSALS=0`, `ACTUAL_COMMAND_LAUNCHES=1`,
`UNNECESSARY_RELAUNCHES=0`, `TERMINAL_OUTPUT_CORRECT=YES`, `EXIT_CODE_CORRECT=YES`,
`TASK_COMPLETED=YES`.

### 6.2 Comparability rules

- Same provider, model, reasoning configuration and TWL feature profile as the previous ACA-01 live experiments where possible.
- **Fresh tasks.**
- **Do not manually establish a ledger allocation** before starting the workload.
- **Do not coach the model to select root.**
- **Do not include ledger-specific instructions in the user prompt** — the intervention must supply the affordance, not the test operator.

### 6.3 Capture surfaces

For each workload capture: `WORKLOAD_IDENTITY`, `ARTIFACT_IDENTITY`, `MODEL_IDENTITY`,
`TASK_IDENTITY`, `INITIAL_LEDGER_STATE`, `INITIAL_ALLOCATION_STATE`,
`FIRST_WORK_PLANE_OPERATION`, `FIRST_WORK_PLANE_ADMISSION_RESULT`,
`ALLOCATION_SELECTION_REQUESTS`, `ALLOCATION_SELECTION_SUCCESSES`, `ALLOCATION_COMMITS`,
`INITIAL_ADMISSION_REFUSALS`, `TOTAL_ADMISSION_REFUSALS`,
`UNDERLYING_WORK_PLANE_EXECUTIONS`, `MODEL_REQUESTS_STARTED`, `MODEL_REQUESTS_COMPLETED`,
`TOOL_INVOCATIONS`, `CHARGED_ROUNDS`, `TASK_OUTCOME`, `OUTSTANDING_OBLIGATIONS`,
`WALL_CLOCK_DURATION`.

Use `NOT_OBSERVED` / `UNAVAILABLE_FROM_TRACE` / `LIVE_UNOBSERVABLE` where a field is
not available. Do not fabricate missing values; do not substitute model prose for
host-authoritative allocation commits; do not substitute charged rounds for model requests.

### 6.4 Artifact identity to bind at packaging time

```text
DOGFOOD_SOURCE_HEAD=<the committed subject>
EXTENSION_VERSION / VSIX_PATH / VSIX_SIZE_BYTES / VSIX_SHA256=<discover at packaging>
INSTALLED_EXTENSION_VERSION=<discover>
RUNTIME_BUILD_IDENTITY=<discover>
MODEL_IDENTITY=<discover>
RUNTIME_CONFIGURATION_IDENTITY=<discover>
```

### 6.5 Remaining qualification limitations

- The source ACT proves the **affordance** exists at the real first-request seam. It does **not** prove a live model will follow it.
- A successful candidate-only experiment is behavioural qualification, **not** proof that the intervention caused the improvement. A matched baseline may be run later if the signal warrants it.
- The live experiment is downstream and operator-owned.

---

## 7. Remaining independent issues

```text
ESR01_STATUS=OPEN — unchanged by IWA-01 (original three runtime-controlled
  interruptions; immediate iteration-one Resume retermination; missing
  authoritative stopping-decision evidence; and the L3 initial failed-runtime
  telemetry observation, which this ACT recorded as a source finding but did
  NOT absorb).

EQI_STATUS=INDEPENDENT — unchanged (receipt availability, verification authority,
  cross-lifecycle evidence resolution).

AOF01_STATUS=INDEPENDENT — unchanged (obligation assurance feasibility, withdrawal
  and supersession semantics). No unsatisfiable host-verification obligation was
  created inside IWA-01.

ACA01_STATUS=ENGINEERING CLOSED — 4/4 primary live witnesses passed at transcript
  level. Exact artifact binding remains pending. NOT reopened.

BGR01_STATUS=CLOSED — the canonical SDK-before-consumer build ordering was
  respected; the SDK dist artifacts were fresh, so no stale-dist false
  diagnostic was mistaken for a source defect.

BCNT01 / BCB01=SEPARATELY CLASSIFIED — not absorbed.

EXACT_ARTIFACT_BINDING_STATUS=PENDING (operator-owned)

MATCHED_BASELINE_STATUS=NOT EXECUTED
```

---

## 8. Committed subject identity

`RECOMMENDED_CANDIDATE_SUBJECT` (§6) is the subject that introduces this
evidence directory. It is defined **resolvably** rather than transcribed, because
a hash written into a document cannot describe the commit that contains it:

```bash
git log -1 --format=%H -- .factory/evidence/ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01
```

Whichever subject that resolves to at packaging time is the subject to bind as
`DOGFOOD_SOURCE_HEAD` in §6.4.
