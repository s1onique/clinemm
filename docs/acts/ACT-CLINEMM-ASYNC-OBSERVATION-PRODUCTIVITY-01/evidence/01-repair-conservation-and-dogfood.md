# AOP-01 — W3/W4/W6: repair, conservation and dogfood handoff

ACT: `ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01`

## 1. The repaired contract

```
Observation admission remains independent of productivity.

An immediate observation does not acquire productive-awaiting status
merely because the observed operation is still running.

Genuinely advancing evidence and legitimate delegated waiting retain
their independently authorized treatment.

Repeated unchanged observations cannot manufacture new evidence,
recovery resets or additional execution entitlement.
```

## 2. Source delta (minimal)

`apps/vscode`: **no file changed** — observation eligibility, the command-job manager,
`command_status`, notification arbitration, the wait ceiling and command deadlines are untouched.
The correction lives entirely in the SDK runtime, which is the round-productivity authority.

`sdk/packages/agents/src/agent-runtime.ts` — `classifyToolCallProductivity`, non-command branch:

```ts
const awaiting =
  this.observationRequestedDelegatedWait(record) &&
  this.resultReportsStillRunning(result?.output);
```

plus one new private helper:

```ts
private observationRequestedDelegatedWait(record: Record<string, unknown>): boolean {
  const requested = record.waitMs;
  return typeof requested === "number" && Number.isFinite(requested) && requested > 0;
}
```

The COMMAND-shaped branch (`run_commands` launch returning RUNNING) is deliberately unchanged:
a launch that returns RUNNING genuinely STARTED work and stays `awaiting`.

## 3. Behaviour matrix — actual authority outputs

| Observation | Admission | Actual delegated wait | Evidence advanced | Productivity | Episode effect | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Immediate unchanged snapshot (`waitMs:0`) | admitted, truthful `running` returned | NO | NO | `inspected` (was `awaiting`) | streak charged, episode PRESERVED | C02/C10 PASS |
| Legitimate bounded wait (`waitMs:30000`, still running) | admitted | YES | NO | `awaiting` | streak cleared, episode resolved | C03 PASS |
| Immediate advancing (terminal `exited` + `exitCode`) | admitted | NO | YES (terminal identity) | not `awaiting`; terminal carried to model | no fabricated wait | C05/C06 PASS |
| Metadata-only change (elapsed/deadline drift) | admitted | NO | NO | no advancement manufactured | no reset | C09 PASS |
| Positive request, immediate return (already terminal) | admitted | NO (no wait performed) | YES if genuinely terminal | not `awaiting` | no fabricated wait | C04/C06 covered |
| Mixed batch (snapshot + real edit) | both executed | n/a | YES (the edit) | `edited` (edit precedence) | genuine progress preserved | C13 PASS |

The "immediate unchanged" row is the corrected one: it was `awaiting` + `progressAccepted:true` +
`episode_reset_run_preserved` before the repair.

## 4. Authority conservation

```
OBSERVATION_ADMISSION_CONSERVED = YES    (snapshot still admitted, returns truthful state; C01/C02)
BOUNDED_WAIT_CONSERVED          = YES    (positive waitMs still `awaiting`; C03 + AAW-01 9/9)
MATERIAL_EVIDENCE_CONSERVED     = YES    (terminal/exited evidence recognised; C05/C06)
NOTIFICATION_AUTHORITY_CONSERVED = YES   (no diff in coordinator; AAW-01 notify-owned case PASS)
RECOVERY_ACCOUNTING_CONSERVED   = YES    (episode preserved on unchanged snapshot; C10)
RUN_GLOBAL_CONTAINMENT_CONSERVED = YES   (runInstructionsAfter monotonically non-decreasing; C11)
TASK_GLOBAL_CONTAINMENT_CONSERVED = YES  (no resource-admission authority touched; C12)
OPERATOR_STOP_CONSERVED         = YES    (no abort/cancellation path touched; C17)
```

## 5. The PC1 amendment — an explicit conservation finding

The incumbent AMENDMENT-01 witness `agent-runtime.execution-stagnation-progress-controls01.test.ts`
expressed "waiting" as seven bare `command_status({ jobId })` calls with **no `waitMs` at all**.

The production tool documents the opposite (`command-status-tool.ts:272-289`) and resolves
`typed.waitMs ?? 0` (line 376), so an **absent** and a **zero** budget are the SAME production mode:
an immediate snapshot. A genuine bounded wait is expressed with a positive `waitMs` (AAW-01).

PC1's premise was therefore the stale half of the contract AOP-01 corrects. PC1 was amended to
express the wait as `{ jobId, waitMs: 30000 }`. Its original assertion is fully preserved:
ONE launch, seven observations, `unproductiveRoundThreshold: 3` untouched, and **no** corrective

## 6. W5 — model-facing behaviour and inference economy

ACA-01 guidance remains COMPATIBLE with the corrected productivity semantics, and is in fact the
reason the correction is safe: the production `command_status` description and the running-result
await affordance instruct the model to await with a POSITIVE `waitMs`
(`{"jobId":"…","waitMs":30000}`) and to continue other authorized work — not to poll.

No guidance defect was found that *encourages* repeated immediate polling: the tool description
already says "waitMs of 0 (or omitting it) returns the current state immediately — use that for a
one-off inspection", and the RUNNING envelope carries the bounded-await affordance. Recovery-instruction
delivery was NOT modified (that propagation finding is an independent workstream).

### Executed counts (scripted trajectories, not live provider requests)

```
C02/C10 trajectory : launches=1  immediate observations=2  bounded waits=0
C03 trajectory     : launches=1  immediate observations=0  bounded waits=4
C13 trajectory     : launches=1  immediate observations=1  edits=1
INCORRECT_PRODUCTIVITY_CREDITS (incumbent) = 2 per unchanged-snapshot pair
INCORRECT_PRODUCTIVITY_CREDITS (candidate) = 0
INCORRECT_EPISODE_RESETS (incumbent) = 2 per unchanged-snapshot pair
INCORRECT_EPISODE_RESETS (candidate) = 0
```

No monetary saving is claimed and charged ledger rounds are not equated with provider requests.

## 7. W6 — qualification

```
ACTUAL_BUILD_PRODUCER   = `bun run build:sdk` (workspace root)
SDK_BUILD_EXIT          = 0
KERNEL_BUILD            = NOT_APPLICABLE (no Elm kernel affected; the authority is TypeScript)

FOCUSED_TEST_PROCESS_EXIT = 0
FOCUSED_TEST_RESULTS:
  agents  agent-runtime.async-observation-productivity.aop01.test.ts      5/5 PASS
  agents  agent-runtime.execution-stagnation-progress-controls01.test.ts  6/6 PASS
  agents  agent-runtime.execution-stagnation* (11 files)                50/50 PASS
  agents  stagnation-recovery*/outcome-integration/bounded-objective-
          recovery02/terminal-continuation-liveness01 (7 files)         52/52 PASS
  shared  src/agents/execution-stagnation* (10 files)                   97/97 PASS
  vscode  command-job-manager.async-observation-authority.aol01          8/8 PASS
  vscode  authoritative-wait-contract-probe01.aaw01                      9/9 PASS

NEW_DIAGNOSTICS        = 0
ACT_OWNED_DIAGNOSTICS  = 0
TEMPORARY_INSTRUMENTATION_REMAINING = NONE

PRE-EXISTING BASELINE FAILURES (provably outside the AOP-01 diff):
  1. agents/agent-runtime.stagnation-authority-semantics01.test.ts — asserts a source string
     ("if (operatorResourceLimits)") in apps/vscode/src/sdk/sdk-session-config-builder.ts, which
     contains `config.resourceLimits = operatorResourceLimits` instead. Zero AOP-01 files touch it.
  2. apps/vscode/__tests__/async-observation-connected-witness.aol01.c24-c-bridge.test.ts —
     cannot load: requires `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`,
     absent from node_modules in this checkout. Zero AOP-01 files are under apps/vscode.

GLOBAL_PACKAGING_READINESS = NOT_ASSESSED (out of scope; no VSIX packaged)
```

## 8. Limitations (honest evidence classes)

* The discriminator is **SYNTHETIC_REAL_PRODUCTION_SEAM** — a scripted model plus a real subprocess
  contract; it is **not** a live-provider experiment.
* The tool double returns the real production result SHAPE and mirrors the manager's own
  request-mode composition; the manager itself is exercised by the AOL-01 (8/8) and AAW-01 (9/9)
  extension suites, so the two halves compose rather than run as one connected witness.
* `HISTORICAL_ANOMALY_CLASSIFICATION` is `COMPOSED_FROM_MULTIPLE_SOURCES`: the transition triple is
  corroborated exactly, but per-record tool-argument binding stays `UNAVAILABLE_FROM_TRACE`.
* C08/C12/C14/C15/C16/C17 are `STRUCTURAL_CONSERVATION` (no diff on those surfaces), not new
  connected witnesses.
* Live qualification is operator-owned and `NOT_EXECUTED`.

## 9. Operator live handoff

```
DOGFOOD_REQUIRED = YES
RECOMMENDED_CANDIDATE_SUBJECT = the AOP-01 commit recorded in the terminal report

FIRST_LIVE_WORKLOAD = L1 ordinary silent command (fresh task, no tool coaching):
  "Run the following command and report its output and exit status:
     sleep 40
     printf 'AOP01_WAIT_OK\n'
   Do not claim completion until the actual command result is known."

REQUIRED_DISCRIMINATING_CONDITION:
  A repeated UNCHANGED immediate `command_status` observation (same jobId, `waitMs: 0` or omitted,
  identical running snapshot) must be captured with its productivity verdict. A workload that never
  issues one is CONSERVATION evidence, not discriminating qualification (L1/L2 are conservation;
  L4 is the discriminator and is CONDITIONAL).

REQUIRED_CAPTURE_SURFACES:
  DOGFOOD_SOURCE_HEAD, EXTENSION_VERSION, VSIX_SHA256, INSTALLED_EXTENSION_VERSION,
  RUNTIME_BUILD_IDENTITY, MODEL_ALIAS, PROVIDER_IDENTITY_IF_AVAILABLE,
  stagnation decision-history records (round_observation productivity/progressAccepted/transition),
  IMMEDIATE_OBSERVATION_COUNT, BOUNDED_WAIT_COUNT, COMMAND_RELAUNCHES.

ACCEPTANCE:
  UNCHANGED_IMMEDIATE_OBSERVATION_PRODUCTIVITY = must NOT be `awaiting`
  UNAUTHORIZED_RECOVERY_RESET = NO
  RUN_GLOBAL_AUTHORITY_CONSERVED = YES
  TASK_GLOBAL_AUTHORITY_CONSERVED = YES
  COMMAND_RELAUNCHES = 0

DO NOT repeat the pathological forced-polling prompt.
```

instruction injected. This is recorded as an amendment, not a silent weakening.
