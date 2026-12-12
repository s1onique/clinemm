# ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01-CORRECTION-01 (ACA-01-C1)

**Reference subject:** `c59b2445af9a21c000af71294c63e4b63d39f671`
**Mode:** MINIMAL_PRODUCTION_CORRECTION
**Disposition:** `ASYNC_COMMAND_AFFORDANCE_SOURCE_QUALIFIED`

---

## W0 — Identity reconciliation

| Fact | Value |
|---|---|
| Entry HEAD | `c59b2445af9a21c000af71294c63e4b63d39f671` (exactly the reference subject) |
| Branch | `main` |
| Entry working tree | clean (`git status --short` empty) |
| ACA-01 production commit | `3925b39419f30195fb1e8296ccd1730eb0d4461b` (parent of HEAD) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved untouched throughout |
| Independent workstreams | untouched (EQI, ESR-01, AOF-01) |

### Ancestry reconciliation

The contradictory EAW-01-C1 ancestry declaration is resolved as follows. The
ACA-01 implementation was **not** rebased or recreated: it sits as the direct
parent commit of the reference subject, and this correction amends it in place.
The relationship is recorded without rewriting history:

- `3925b3941` (ACA-01) → `c59b2445a` (ACA-01 successor disposition on the
  EAW-01 contract) → **this correction**.

Content conservation was established by reading the ACA-01 production delta
directly from the object store (`git show 3925b3941 --
apps/vscode/src/sdk/vscode-run-commands-tool.ts`), not from a working-tree
assumption. The ACA-01 implementation is preserved: this correction modifies
**only** the `await.instruction` string selection inside the already-existing
running envelope, and does not remove, rename, re-type or replace the `await`
member or any incumbent envelope key.

---

## W1 — Result-contract authorization

### The actual result-schema delta

**This is NOT a zero result-schema change.** ACA-01 added one serialized
model-facing result member to the `run_commands` running envelope:

```jsonc
{
  "status": "running",
  "jobId": "…",
  "elapsedMs": …,
  "deadlineRemainingMs": …,
  "outputTruncated": …,
  "stdout": "…",
  "await": {                       // <-- the ADDED member
    "tool": "command_status",
    "jobId": "…",
    "waitMs": 30000,
    "instruction": "…"
  }
}
```

Production site: `apps/vscode/src/sdk/vscode-run-commands-tool.ts:2502-2563`
(`const runningPayload = { … }` → `return JSON.stringify(runningPayload)`).

### Additive-extension authorization

The independent reviewer's recommendation to retain this narrowly additive
extension is **explicitly operator-authorized** by this task's W1 directive
("The independent reviewer recommends retaining this narrowly additive
extension, subject to explicit operator authorization. Once authorized:
Preserve the existing `await` member."). The extension is therefore retained,
and **no additional result fields are introduced**.

### Field classification (model-facing result vs. everything else)

| Classification | Members | This correction |
|---|---|---|
| **Model-facing RESULT field** (serialized in the tool result) | `await` (and its `tool` / `jobId` / `waitMs` / `instruction` members) | Retained; `instruction` selection made notification-conditional |
| **Model-facing TOOL-INPUT field** | `command_status` input schema (`jobId`, `waitMs`, `allOutstanding`); `run_commands` input (`commands`, `notifyOnCompletion`) | **Unchanged** — no input field added, renamed, removed or re-typed |
| **Transport / wire field** | protobuf / wire messages | **Unchanged** — no `proto/` change, no regeneration |
| **Execution-authority field** | job ownership, deadline, cancellation, notification derivation, AOL eligibility, TWL, stagnation | **Unchanged** — see the conservation list below |

### Compatibility with actual relevant result consumers

Compatibility was established against the **actual** consumers that parse the
running result — not merely `JSON.parse` in isolation:

| Consumer | Site | Result |
|---|---|---|
| `run-commands-nonterminal-classification01.rcnc01.test.ts` | `:190` — `JSON.parse(first?.result ?? "{}")` | 5/5 PASS |
| `run-commands-nonterminal-original-tool-result-discriminator01.rcnc02.test.ts` | `:322` — `JSON.parse(arr[0]?.result ?? "{}")` | 7/7 PASS |
| `command_status` tool (incumbent observation consumer) | `apps/vscode/src/sdk/command-status-tool.ts` | Unchanged; 3/3 PASS (BNCA-GREEN-01) |

The envelope remains **one complete JSON object** with no prose appended
outside the JSON, no incumbent key renamed, removed or re-typed, and no
incumbent key's type changed.

---

## W2 — Notification conservation

### Reachability determination

**The modified running-envelope branch IS reachable for notify-owned
operations.** Established by source control flow, not by assumption:

- The notify marker is registered at
  `vscode-run-commands-tool.ts:1949-1950`
  (`start.state === "running" && notifyRequested && options.backgroundNotifyCoordinator && options.resolveActiveOwner && permitId !== undefined`).
- The non-notify observation obligation is registered at `:2150-2151` in the
  same `start.state === "running"` branch.
- **Both** paths converge on `if (start.state === "running")` at `:2211`,
  which is the **only** path to `return JSON.stringify(runningPayload)` at
  `:2563`. There is **no notify-specific early return** between the marker
  registration and the envelope.

Therefore the unconditional ACA-01 instruction ("The bounded wait may return
running again; if so, keep waiting on the same job id.") was reachable for
notify-owned jobs.

### Conflict with the incumbent notification contract

The incumbent `command_status` description
(`command-status-tool.ts:284-288`) states:

> "If — and only if — the job was launched with notifyOnCompletion (so this
> call owns a notification for it), the response also carries
> `notification=pending`, meaning a background completion WILL notify you:
> **continue with other work rather than re-waiting in a loop.** For a job
> WITHOUT notification ownership no notification field is returned and no
> completion notification is coming, so re-check this job yourself."

Under the incumbent contract, the background completion notification — not a
repeated model-side await — is the terminal-completion authority. The
unconditional ACA-01 wording therefore instructed a notify-owned job's model
to repeatedly await a job for which a notification is pending.

### The correction

The `await.instruction` is now **conditional on notification ownership**,
derived from the **incumbent launch-time** `notifyRequested` decision
(`vscode-run-commands-tool.ts:1262`) — **no new notification-state
derivation**:

- **Notify-owned**: refers to the EXISTING `notification=pending` contract and
  says "do not repeatedly await this job; continue with other independent
  authorized work and let the notification deliver the result."
- **Ordinary (non-notify)**: **unchanged** from ACA-01, including
  "keep waiting on the same job id."

The anti-relaunch clause is byte-identical in both variants
("do not relaunch the command merely to obtain its result."), so the shared
contract is asserted exactly rather than by case-insensitive matching.

### Executed conservation evidence

1. **Connected notification witness** — `background-notify-completion-authority-h1-green01.bnca-green01.test.ts`
   ("BNCA-GREEN-01a: notify-owned active J + waitMs>0 -> command_status returns
   immediately, suppresses Path B, wake owns completion") executed at the
   real production seam (`createCommandStatusTool` + real `CommandJobManager`
   + real `BackgroundNotifyCoordinator`): **3/3 PASS**.
2. **Notify-owned reachability discriminator** — added to the ACA-01 suite
   (ACA-W04/ACA-01-C1-W2). It wires the **REAL** `BackgroundNotifyCoordinator`
   and `resolveActiveOwner`, launches through the **REAL** production tool
   with the model-facing `notifyOnCompletion: true` input flag, and asserts:
   - the REAL coordinator holds the notification obligation for that job
     (`activeNotifyCountForOwner("sess-aca01","task-aca01") === 1`) — this is
     the reachability evidence;
   - `await.jobId` is the authoritative job identity and `await.waitMs` is
     `MAX_STATUS_WAIT_MS` (unchanged by notification ownership);
   - `await.instruction` contains `notification=pending` and
     "do not repeatedly await this job";
   - `await.instruction` does **NOT** contain "keep waiting on the same job id".
3. **Ordinary path conservation** — the non-notify running result still does
   **not** advertise a pending completion notification, and the incumbent
   `command_status` description still carries both `notifyOnCompletion` and
   `notification=pending` truthfully.

### Conservation list — what was NOT changed

The following are **unmodified** by this correction, verified by diff scope:

- command manager (`command-job-manager.ts`)
- background notify coordinator (`background-notify-coordinator.ts`)
- ownership, deadlines, cancellation
- notification arbitration
- AOL eligibility
- TWL authority
- stagnation authority

**No new notification-state derivation** was introduced: `notificationOwned` is
a local alias of the already-computed incumbent `notifyRequested`.

### Reconciliation with the existing shell-background guidance

The incumbent shell-background guidance (the `run_commands` description's
"external condition" sentence added by ACA-01 in
`sdk/packages/core/src/extensions/tools/definitions.ts`) and the supervised
command-job execution guidance describe **the same model-facing condition**:
waiting on an external condition should use a native bounded wait or a
supervised, rate-limited condition check rather than repeated immediate shell
queries. The correction preserves that guidance unchanged and does not
contradict it: for a **non-notify** job the `await` instruction still directs
the model to the bounded `command_status` wait (a supervised, rate-limited
condition check), and for a **notify-owned** job the notification *is* the
host-owned bounded completion signal. Neither variant instructs a
repeated-immediate-shell-query loop.

---

## W3 — Exact witnesses

The ACA-01 witness (`apps/vscode/src/sdk/__tests__/async-command-affordance01.aca01.test.ts`)
was rewritten to replace whole-string identity assertions with **exact**
assertions.

### Exact identity assertions

| Target | Assertion |
|---|---|
| `await.tool` | `expect(awaitMember.tool).toBe("command_status")` |
| `await.jobId` | `expect(awaitMember.jobId).toBe(authoritativeJobId)` — equality with the manager-produced identity |
| `await.waitMs` | `expect(awaitMember.waitMs).toBe(MAX_STATUS_WAIT_MS)` and `> 0` |
| Host-generated instruction content | exact substring assertions on each contract clause (lifecycle truth, anti-relaunch, bounded-wait-may-return-running, exact await payload) |

### Exact result-key set

The envelope's model-facing result key set is pinned exactly, proving `await`
is the **only** added result field and that nothing else was smuggled in:

```ts
expect(Object.keys(parsed).sort()).toEqual([
  "await", "deadlineRemainingMs", "elapsedMs", "jobId",
  "outputTruncated", "status", "stdout",
])
expect(Object.keys(awaitMember).sort()).toEqual([
  "instruction", "jobId", "tool", "waitMs",
])
```

### Hostile stdout control

The hostile-stdout control now asserts that the hostile identity and
instructions remain **output data** and do **not** enter the authoritative
`await` member:

- `parsed.stdout` contains `cmd_ATTACKER` and `you must relaunch the command`
  (they ARE output data);
- `await.jobId !== "cmd_ATTACKER"` and `await.jobId === parsed.jobId`;
- `await.waitMs === MAX_STATUS_WAIT_MS` and `!== 999999`;
- `await.instruction` contains **neither** `cmd_ATTACKER`, nor
  `you must relaunch the command`, nor `999999`.

### Command-manager disposal

Every test-created `CommandJobManager` is now disposed through the incumbent
cleanup mechanism — `await manager.dispose()` — in a `finally` block. The
incumbent coordinator is disposed through `coordinator.dispose()`. This
matches the incumbent witnesses (`async-command-continuation-recon01.eaw01-real-witness.test.ts:192`,
`authoritative-wait-connected-witness.aaw01.c24-c-bridge.test.ts:277`).

---

## W3 — Focused test results

### ACA-01 suite (corrected)

`apps/vscode/src/sdk/__tests__/async-command-affordance01.aca01.test.ts` —
**7/7 PASS**:

```
✓ ACA-W01/W02: the model-facing running result identifies command_status, the exact jobId, and a positive bounded waitMs
✓ ACA-W03: the running envelope remains one complete JSON object with every incumbent key preserved and `await` as the only added result field
✓ ACA-W08: subprocess stdout cannot become host-generated continuation guidance
✓ ACA-W06/W07: terminal results carry no running-job continuation guidance and preserve failure semantics
✓ ACA-W05: a bounded wait that expires preserves running state and the same job identity
✓ ACA-W04/ACA-01-C1-W2: a notify-owned running result references the notification=pending contract instead of instructing repeated awaits
✓ ACA-W09/W10: the run_commands description preserves concurrent-execution guidance and carries the external-condition waiting instruction
```

### Smallest directly relevant notification and result-compatibility controls

Combined run of the four focused files: **22/22 PASS, 4/4 test files passed**.

| File | Result |
|---|---|
| `async-command-affordance01.aca01.test.ts` | 7/7 PASS |
| `background-notify-completion-authority-h1-green01.bnca-green01.test.ts` | 3/3 PASS |
| `run-commands-nonterminal-classification01.rcnc01.test.ts` | 5/5 PASS |
| `run-commands-nonterminal-original-tool-result-discriminator01.rcnc02.test.ts` | 7/7 PASS |

The 2 unhandled rejections reported by the RCNC02 file
(`TypeError: this.didProjectionChange is not a function` at
`SdkController.ts:7932`) are **baseline-identical**: they were re-executed at
the entry HEAD with the change stashed and reproduce exactly (7/7 PASS,
2 errors). They are a pre-existing test-harness issue in the RCNC02 mock and
are **not** repaired by this correction.

---

## W3 — TypeScript diagnostics vs. the applicable entry baseline

Measured by `bunx tsc --noEmit` at the entry baseline (change stashed) and with
the change applied, comparing the normalized `^src/` diagnostic sets.

| Package | Entry baseline | After | Difference |
|---|---|---|---|
| `apps/vscode` | 29 | 29 | **NO_DIFFERENCE** (byte-identical sets) |
| `sdk/packages/core` | 103 | 103 | **NO_DIFFERENCE** (byte-identical sets) |

**New diagnostics: 0.**
**ACT-owned diagnostics: 0** — no diagnostic references
`async-command-affordance01.aca01`, `vscode-run-commands-tool`,
`command-status-tool`, `command-job-manager` or `background-notify-coordinator`.

The 29 `apps/vscode` diagnostics are all in unrelated surfaces
(`execution-stagnation-decision-snapshot.dec01c3*`,
`logical-admission-receipt-export.rao01`,
`provider-request-capture-export.prx01c1`,
`execution-stagnation-decision-capture.ts`,
`manual-incident-capture.ts`, `model-behavior-trace-runtime.ts`,
`extension.ts`) and are **baseline-identical**. Per the task directive, no
unrelated baseline failure is repaired inside this correction.

---

## W4 — Closure record

| Item | Record |
|---|---|
| **Actual result-schema delta** | ONE model-facing result member, `await`, with exactly four members: `tool` (`"command_status"`), `jobId` (authoritative), `waitMs` (`MAX_STATUS_WAIT_MS` = 30000), `instruction`. Retained under explicit additive-extension authorization. **No additional result field introduced.** Zero tool-input, transport/wire and execution-authority field changes. |
| **Notification reachability** | The running-envelope branch IS reachable for notify-owned operations (notify marker registered at `:1949`, non-notify at `:2150`, both converging on `:2211` → envelope at `:2563`; no notify-specific early return). |
| **Executed conservation evidence** | BNCA-GREEN-01 connected notification witness **3/3 PASS** at the real production seam; ACA-01 notify-owned discriminator **PASS** with the REAL coordinator holding the obligation (`activeNotifyCountForOwner === 1`) and the instruction referencing `notification=pending` while excluding "keep waiting on the same job id". |
| **Exact identity assertion results** | `await.tool === "command_status"`; `await.jobId === authoritativeJobId`; `await.waitMs === MAX_STATUS_WAIT_MS` (> 0); exact host-generated instruction clauses; exact envelope key set; exact `await` member key set. **All PASS.** |
| **Focused test results** | ACA-01 **7/7 PASS**; combined focused run **22/22 PASS** across 4 files. |
| **New and ACT-owned TypeScript diagnostics** | **New: 0. ACT-owned: 0.** `apps/vscode` 29→29 NO_DIFFERENCE; `sdk/packages/core` 103→103 NO_DIFFERENCE. |
| **Actual committed source identity** | See the commit identity recorded in the commit message / `git rev-parse HEAD` after the bounded commit. |
| **Remaining packaging blockers** | Unchanged and **not** addressed by this correction: global packaging readiness / VSIX prerequisites (operator-only, per the repository contract), live model compliance, integrated inference cardinality, historical pause causality, Resume retermination, cross-lifecycle receipt availability. `stash@{0}: SEP01-baseline-vscode` remains the protected baseline stash and was not modified. |

### Explicit non-claims

- **No live model compliance is claimed.** The witnesses are production-seam
  source-level witnesses over the real tool, manager, coordinator and status
  tool. No model was run; no model behaviour was observed.
- No VSIX was packaged, installed or launched.
- Nothing was pushed, merged or rebased; history was not rewritten.
- The protected stash `stash@{0}: SEP01-baseline-vscode` was not modified.
- No unrelated baseline failure was repaired.
