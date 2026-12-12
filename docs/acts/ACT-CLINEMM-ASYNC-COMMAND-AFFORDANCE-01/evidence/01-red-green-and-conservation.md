# ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01 (ACA-01)

## 01 — RED, GREEN, causal discriminator and conservation

**Witness file:** `apps/vscode/src/sdk/__tests__/async-command-affordance01.aca01.test.ts`

The witness exercises the **real** production composition:
`createVscodeRunCommandsTool` (real) + `CommandJobManager` (real) +
`createCommandStatusTool` (real). The only injected seam is the incumbent
`spawnFactory` hook (`command-job-manager.ts:419`, "surfaced for test
determinism"), the same pattern the incumbent RCNC01/RCNC02 production-seam
witnesses use. **No test-only formatting function is asserted** — every
assertion reads the ACTUAL model-facing tool-result string or the ACTUAL
tool description.

---

## 1. W1 — RED (reproduced at the real production seam)

```text
COMMAND=cd apps/vscode && bunx vitest run src/sdk/__tests__/async-command-affordance01.aca01.test.ts
RESULT=Tests 4 failed | 3 passed (7)
RED_CAUSE=CONTEXTUAL_AWAIT_AFFORDANCE_ABSENT
MODEL_FACING_RED=REPRODUCED
```

### 1.1 The decisive failing assertion

`ACA-W01/W02` — the actual incumbent model-facing running envelope:

```text
{"status":"running","jobId":"cmd_mxjtu86ukepxihwp","elapsedMs":51,"deadlineRemainingMs":59949,"outputTruncated":false,"stdout":""}

AssertionError: expected '{"status":"running","jobId":"cmd_mxjtu86ukepxihwp",...}'
                    to contain 'command_status'
```

The incumbent running result carries the **authoritative** job identity but
contains **no** pointer to:

- the `command_status` tool,
- a positive bounded `waitMs`,
- the fact that the terminal outcome is not yet established,
- the instruction not to relaunch the command,
- the fact that a bounded wait may return running again.

### 1.2 Why this RED is not a fixture artifact

| Possible non-cause | Ruled out by |
|---|---|
| the fixture did not reach the running-result path | `expect(parsed.status).toBe("running")` is asserted **before** the affordance assertion and passed |
| the job identity was malformed | `expect(typeof authoritativeJobId).toBe("string")` and a non-empty length assertion passed; the identity appears verbatim in the envelope |
| the test accidentally produced a terminal result | the envelope's `status` is `"running"` and it carries no terminal fields |
| the result was extracted from the UI | the assertion reads `runTool.execute(...)`'s result content — the model-facing carrier |
| an unrelated setup/type error | the suite parsed, ran and produced 7 collected tests; the failures are assertion failures on the affordance content |

### 1.3 The second RED (external-condition guidance)

`ACA-W10` — the incumbent `run_commands` model-facing description contains
no external-condition / bounded-wait / rate-limited guidance (the complete
incumbent description was captured in the failure output).

### 1.4 Controls that already PASSED at RED time

These are incumbent behaviours ACA-01 must **preserve**; they passed before
the change and still pass:

- `ACA-W03` payload compatibility — the running envelope already parses as
  ONE complete JSON object with `status` / `jobId` / `elapsedMs` /
  `deadlineRemainingMs` / `outputTruncated` / `stdout` intact.
- `ACA-W04` notification conservation — the ordinary running result claims
  no pending completion notification, and the incumbent `command_status`
  description already advertises `notifyOnCompletion` /
  `notification=pending` truthfully.
- `ACA-W05` bounded-wait identity conservation — a `command_status` wait
  whose budget expires returns `state: "running"` with the **same** `jobId`
  and no `exitCode`.

### 1.5 Incumbent await capability control (W1.2)

The recommended tool and argument shape are established by the **incumbent**
EAW-01 / AAW-01 evidence and re-executed here (see §4): `command_status`
with `{jobId, waitMs}` is the production observation/await tool, and
`MAX_STATUS_WAIT_MS` is the ceiling it clamps to.

---

## 2. W2 — the minimal compatible implementation

Two production files changed; the diff is 70 insertions / 1 deletion.

### 2.1 `apps/vscode/src/sdk/vscode-run-commands-tool.ts`

- Import `MAX_STATUS_WAIT_MS` from `./command-job-manager`.
- The running envelope gains ONE key, `await`:

```ts
await: {
    tool: "command_status",
    jobId: start.jobId,
    waitMs: MAX_STATUS_WAIT_MS,
    instruction:
        "The command is still running; its terminal outcome is not established yet. " +
        "If you need its result, await this existing job with command_status using " +
        `{"jobId":"${start.jobId}","waitMs":${MAX_STATUS_WAIT_MS}} — ` +
        "do not relaunch the command merely to obtain its result. " +
        "The bounded wait may return running again; if so, keep waiting on the same job id. " +
        "Continue other independent authorized work while the command runs.",
},
```

### 2.2 `sdk/packages/core/src/extensions/tools/definitions.ts`

`buildRunCommandsDescription()` gains ONE sentence (the narrowest incumbent
model-facing command surface):

> When waiting for an external condition (a deployment, a service, a build
> artifact, a resource), prefer a native bounded wait or a supervised,
> rate-limited condition check over repeated immediate shell queries —
> repeated short queries can each succeed while producing no new evidence.
> Keep the wait within the operation's actual host deadline, and await an
> already-running command through its own job id instead of re-running it.

No universal polling interval, no Kubernetes-specific runtime behavior, no
new global prompt section, no provider-adapter change.

### 2.3 Deliberate non-changes

- **`command_status` is UNCHANGED.** Inspection established its description
  already truthfully explains bounded waiting, that a wait may return
  `running`, and the notification contract.
  `COMMAND_STATUS_CHANGE_REQUIRED=NO`.
- **No notification-state derivation was added.** The ordinary running path
  has no notification authority, so the guidance never claims a pending
  completion notification (ACA §4.3 / I6).
- **No new tool, input field, wire field, runtime state, or timeout
  authority.**

---

## 3. W3.1 / W3.2 — GREEN and the causal discriminator

```text
COMMAND=cd apps/vscode && bunx vitest run src/sdk/__tests__/async-command-affordance01.aca01.test.ts
RESULT=Test Files 1 passed (1); Tests 7 passed (7)
GREEN_RESULT=PASS
```

The assertion proves the guidance is present **in the model-facing result**,
not merely in a helper's return value.

### 3.1 Actual emitted envelope — before / after

Captured through the real production tool (a temporary probe file was used
and then removed; the worktree was verified clean of it).

**BEFORE (entry head):**

```json
{"status":"running","jobId":"cmd_mxjtwd24n1wsisyo","elapsedMs":51,"deadlineRemainingMs":59949,"outputTruncated":false,"stdout":""}
```

**AFTER (candidate):**

```json
{"status":"running","jobId":"cmd_mxjtwd24n1wsisyo","elapsedMs":51,"deadlineRemainingMs":59949,"outputTruncated":false,"stdout":"","await":{"tool":"command_status","jobId":"cmd_mxjtwd24n1wsisyo","waitMs":30000,"instruction":"The command is still running; its terminal outcome is not established yet. If you need its result, await this existing job with command_status using {\"jobId\":\"cmd_mxjtwd24n1wsisyo\",\"waitMs\":30000} — do not relaunch the command merely to obtain its result. The bounded wait may return running again; if so, keep waiting on the same job id. Continue other independent authorized work while the command runs."}}
```

### 3.2 The discriminator

```text
incumbent model-facing result:    affordance ABSENT
candidate model-facing result:    affordance PRESENT
authoritative structured data:    CONSERVED
  status/jobId/elapsedMs/deadlineRemainingMs/outputTruncated/stdout unchanged in
  name, meaning, type and value; await.jobId === the SAME authoritative jobId;
  the result is still ONE complete JSON object.
```

This establishes the **source-level** effect of the implementation. It does
**not** establish that a live model will follow the guidance.

---

## 4. W3.3 / W3.4 — the conservation matrix

| ID | Control | Seam | Result | Evidence class |
|---|---|---|---|---|
| ACA-W01 | Ordinary running result carries actionable existing-job await guidance | real `run_commands` tool result | PASS | EXECUTED (production seam) |
| ACA-W02 | The EXACT authoritative job identity is preserved and referenced | same | PASS | EXECUTED |
| ACA-W03 | Existing result consumers remain compatible | same (JSON.parse by RCNC01/RCNC02) | PASS | EXECUTED |
| ACA-W04 | Notification-owned running job: no misleading or contradictory waiting instruction | ordinary running result + `command_status` description | PASS | EXECUTED for the ordinary path; the notify-owned path is unchanged and composed with the incumbent notification suite (§4.1) |
| ACA-W05 | Wait returns running: no terminal-success or relaunch implication | real `command_status` with `waitMs` | PASS | EXECUTED |
| ACA-W06 | Successful terminal result: no running-job guidance added | real `run_commands` terminal path | PASS | EXECUTED |
| ACA-W07 | Failed terminal result: failure semantics preserved | real `run_commands` terminal path | PASS | EXECUTED |
| ACA-W08 | Untrusted stdout cannot become host-generated continuation guidance | hostile stdout injected at the supervisor seam | PASS | EXECUTED (adversarial) |
| ACA-W09 | Guidance does not globally prohibit legitimate concurrency | real `run_commands` description | PASS | EXECUTED + composed with the incumbent EAW-W04-A concurrency control (§4.1) |
| ACA-W10 | External condition guidance: bounded native or supervised waiting recommended | real `run_commands` description | PASS | EXECUTED |
| ACA-W11 | Authority conservation | complete diff inspection + the incumbent controls below | PASS | STRUCTURAL + EXECUTED controls; no integrated authority witness is claimed |

### 4.1 Relevant incumbent controls (W3.4)

Every observed failure was compared against the **entry baseline** by
stashing only the two production files and re-running the same command — a
real A/B, not an assumption.

| Suite | With ACA-01 | At entry baseline | Verdict |
|---|---|---|---|
| EAW-01 real witness (W1/W2/W3) | PASS | — | PASS. `initialJobIdEqualsTerminalJobId=true`, `commandLaunchCount=1` |
| EAW-01 W4 discriminator | PASS (5/5 across the 3 files) | — | PASS. Trajectory B: `redundantCommandLaunches=0`, verdict `SAME_OPERATION_CONSUMED_NO_RELAUNCH`; Trajectory A: verdict `COMMAND_MANAGER_ADMITS_INDEPENDENT_CONCURRENCY` (ACA-W09/W10 composition) |
| RCNC01 + RCNC02 (the JSON.parse consumers) | PASS 12/12 | PASS 12/12 + the same 2 pre-existing teardown errors | PASS — payload compatibility conserved |
| BCB01 background-completion barrier | PASS 14/14 in isolation; 1 failed in a co-run batch | **identical** 1 failed in the same batch | PASS — the batch failure is a PRE-EXISTING test-interaction artifact, not an ACA-01 regression |
| lhowa01-synthetic-real (outstanding-work authority) | PASS | — | PASS |
| AAW-01 authoritative-wait probe + connected witness | 8 failed \| 1 passed | **identical** 8 failed \| 1 passed | PRE-EXISTING |
| bcnt01 background-command notify-on-terminal | 8 failed \| 16 passed | **identical** 8 failed \| 16 passed | PRE-EXISTING |

=> **No incumbent control regressed.** Every observed failure is
baseline-identical.

---

## 5. W3.5 — TypeScript baseline comparison

The predecessor's reported `41` does **not** match the current repository, so
the baseline was **re-measured** at the entry head rather than assumed.

| Package | Entry | Candidate | Comparison |
|---|---|---|---|
| `apps/vscode` (`bun -F @cline/vscode typecheck`) | EXIT=2, **1** diagnostic | EXIT=2, **1** diagnostic | `diff` ⇒ **NO_DIFFERENCE** |
| `sdk/packages/core` (`bun tsc -p tsconfig.dev.json --noEmit`) | EXIT=2, **57** diagnostics | EXIT=2, **57** diagnostics | `diff` ⇒ **NO_DIFFERENCE** |

```text
NEW_TYPESCRIPT_DIAGNOSTICS=0
ACT_OWNED_TYPESCRIPT_DIAGNOSTICS=0
GLOBAL_TYPECHECK=FAIL_PREEXISTING_BASELINE
```

The single `apps/vscode` diagnostic is the inherited shared
`TS5097` in `../shared/src/runtime/prefix-forensics-analyzer.ts(L43)`. The 57
core diagnostics are all in files outside this ACT's scope; **none** is in
`src/extensions/tools/definitions.ts`, the file ACA-01 touches.

Diagnostics were normalized to `file + code + message + L<line>` so that
harmless line-offset changes do not create false differences.

**No green global typecheck is claimed.** The repo-wide `bun run types`
exits 130 with the `@cline/core` leg at 2. Global packaging readiness is a
separate build-gate recovery obligation (ACA §11).

---

## 6. Authority conservation (G4) — from the complete diff

```text
COMMAND_MANAGER_SEMANTIC_DELTA=NONE       (command-job-manager.ts is not modified)
DEADLINE_AUTHORITY_DELTA=NONE             (DEFAULT_EXECUTION_DEADLINE_MS untouched)
CANCELLATION_AUTHORITY_DELTA=NONE         (cancel_command / manager.cancel untouched)
NOTIFICATION_AUTHORITY_DELTA=NONE         (background-notify-coordinator.ts untouched)
TWL_AUTHORITY_DELTA=NONE
STAGNATION_AUTHORITY_DELTA=NONE           (observation-eligibility / loop adjudication untouched)
COMPLETION_AUTHORITY_DELTA=NONE
PUBLIC_TOOL_OR_WIRE_EXPANSION=NONE        (no new tool, no new input field, no new wire field)
JOB_IDENTITY_CHANGED=NO                   (await.jobId === start.jobId)
RECEIPT_LIFECYCLE_CHANGED=NO
STATUS_WAIT_CEILING_CHANGED=NO            (MAX_STATUS_WAIT_MS reused, not changed)
```

`command-status-tool.ts`, `command-job-manager.ts`,
`background-notify-coordinator.ts` and `observation-eligibility.ts` are all
**unmodified** — the diff touches only the running-result projection and the
`run_commands` description.

## 7. Honest scope limits of this evidence

- This establishes **source-level** correction of the model-facing content.
- It does **not** establish live model compliance, reduced inference
  cardinality, absence of historical pause behaviour, repaired Resume
  retermination, or cross-lifecycle receipt availability.
- The witnesses never route through a model, so no inference stream exists
  to count. No model-request cardinality claim is made.
