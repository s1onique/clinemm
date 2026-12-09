# ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-02 (ESTS-01-CORRECTION-02)

**Subject:** `e8d0445485ae21ea90948b3386b6caac0c3849eb`
**Disposition:** `ESTS_SOURCE_QUALIFIED_OPERATOR_SETTLEMENT_ESTABLISHED`

## C1 — THE ORPHAN SETTLEMENT REGISTRY, RESOLVED

The delivered CORRECTION-01 shipped a settlement record with a production
WRITER and a TEST READER, and NO production CONSUMER. The record was an
orphan: nothing operator-visible carried the settlement, and nothing
released it.

### THE RECONNAISSANCE (established, not assumed)

A grep over `apps/vscode/src` excluding `__tests__` established:

| Symbol | Production references | Verdict |
|---|---|---|
| `recordExecutionStagnationSettlement` | `cline-session-factory.ts:2100` (the WRITER) | production writer only |
| `readExecutionStagnationSettlement` | NONE | orphan |
| `clearExecutionStagnationSettlement` | NONE | orphan |

The incumbent operator-facing terminal projection is
`resolveTerminalTelemetryReportForSession`
(`apps/vscode/src/sdk/task-work-ledger/session-host.ts`), whose report type is
`ClineTerminalTelemetryReport` (`apps/vscode/src/shared/ExtensionMessage.ts`)
and whose consumer is `sdk-task-control-coordinator.ts:112` for the `aborted`
outcome. That projection did NOT consume the settlement record.

### THE RESOLUTION TAKEN — THE PREFERRED PATH

The settlement was integrated into the EXISTING host-owned terminal
projection with established lifecycle ownership. NO new registry, NO new
public protocol, NO new state machine was introduced.

**Production consumer:** `withSettlement()` in
`apps/vscode/src/sdk/task-work-ledger/session-host.ts`. It attaches the
bounded settlement to the incumbent `ClineTerminalTelemetryReport` in EVERY
branch of `resolveTerminalTelemetryReportForSession` (live binding, captured
snapshot, requirement, authority-unknown, snapshot-missing).

**Lifecycle owner:** the incumbent session-host seams, which already own the
session's retained host state (the retained committed snapshot and the
retained runtime observations):

- `disposeTaskWorkLedgerBinding` -> `clearExecutionStagnationSettlement(sessionId)`
  (RELEASE at disposal);
- `openTaskWorkLedgerBinding` -> `clearExecutionStagnationSettlement(options.sessionId)`
  (SUPERSEDE at a new binding).

No independent timer and no independent eviction infrastructure was
introduced.

## C2 — LIFECYCLE CONSERVATION

| Requirement | How it is established |
|---|---|
| The record belongs to the CORRECT RUN, not merely a reused session identity | The record is keyed by `(sessionId, runId)`. The run id is the runtime's OWN identity (`this.state.runId`, allocated inside `AgentRuntime.execute`), published to the host through the shared `ExecutionStagnationTerminalObservation.runId`. An absent run id gets a distinct ` no-run` sentinel, so a record with no run identity can never be read by a run that HAS one. |
| Resume cannot expose stale settlement as current | A resumed run has a DIFFERENT run id, so it reads its OWN record (or none). Proven by the C3 witness. |
| A subsequent unrelated stop cannot inherit the old settlement | A different run id is a different key. Proven by the C3 witness (an unrelated run id reads `undefined`). |
| Session disposal releases retained state | `disposeTaskWorkLedgerBinding` releases every retained record for the session. Proven by the C3 witness. |
| Retention cardinality is bounded through actual ownership and cleanup | `EXECUTION_STAGNATION_SETTLEMENT_RETENTION_LIMIT = 64`, enforced by insertion-order eviction in the recorder — the same bound shape as the incumbent retained snapshot / retained runtime observations. |
| Host restart limitations are disclosed | The records are IN-MEMORY and NOT persisted. A host restart loses them, so the operator-facing projection reports NO settlement rather than a reconstructed one. Fail-closed: an absent settlement is never a fabricated one. |

## C3 — THE LOAD-BEARING REGRESSION WITNESS

`apps/vscode/src/sdk/__tests__/execution-stagnation-terminal-settlement02.ests01-correction02.test.ts`

It drives the ACTUAL PRODUCTION PATH:

```
buildSessionConfig()                                   <- PRODUCTION producer
  -> config.executionStagnationPolicy.terminalAuthority <- PRODUCTION terminal authority
     -> the incumbent settlement observer               <- reads the REAL committed ledger
        (real compiled Elm kernel, real coordinator, real durable sidecar, real session binding)
     -> the settlement record                           <- the host-owned record
        -> resolveTerminalTelemetryReportForSession()   <- PRODUCTION operator-facing projection
```

Assertions: (1) the canonical stop reason remains
`execution_stagnation_recovery_exhausted`; (2) the operator-facing projection
carries the correct bounded settlement disposition (`blocked`, with the
blocked item and the recorded prerequisite, bounded to 10 identities and 240
characters each); (3) no false successful completion (`runtimeOutcome` is
`aborted`, `successfulCompletion` is not `true`, the disposition is not
`settled`); (4) no additional model request and no tool execution (the
witness compares the provider-settings read count and the state-mutation
count at the stop against the counts after a second stop and a second
projection — the settlement adds ZERO of both); (5) no stale settlement after
a resume or after disposal.

### NECESSITY, PROVEN BY ABLATION (executed)

The production consumer `withSettlement` was temporarily ablated (the
registry read replaced with `undefined`, the registry itself left intact)
and the witness FAILED at exactly the production-consumer assertion:

```
AssertionError: expected undefined to be defined
 ❯ src/sdk/__tests__/execution-stagnation-terminal-settlement02.ests01-correction02.test.ts:330:22
    330|         expect(settlement).toBeDefined()
```

The production file was then restored and re-verified. The witness is
therefore a PRODUCTION-CONSUMER witness: it does NOT read the registry
reader directly.

## C4 — GATES

| Gate | Result |
|---|---|
| Affected regression suite (4 suites) | 29/29 PASS |
| Canonical host typecheck — BASELINE (change stashed) | 0 diagnostics, exit 0 |
| Canonical host typecheck — WITH CHANGE | 0 diagnostics, exit 0 |
| Typecheck diff | EMPTY (see `host-typecheck-baseline.txt` / `host-typecheck-with-change.txt`) |
| Canonical lint over the changed files | 0 errors (1 pre-existing `any` info) |

The CORRECTION-01 baseline recorded 5 diagnostics in
`src/sdk/sdk-session-config-builder.ts` and
`src/sdk/task-work-ledger/resource-grant-evidence.ts` (the unrelated AER-02
resource-grant work). Those are resolved by the SDK rebuild, so both the
baseline and the with-change run are now clean and the diff is empty.

## PRESERVED

All accepted CORRECTION-01 changes are preserved, particularly the canonical
stop identity and the recovery conservation:

- the stop reason IS the canonical cause in every case
  (`execution_stagnation_recovery_exhausted`), never a free-form settlement
  string, so the downstream typed stop reason keeps its closed-vocabulary
  classification;
- the settlement DISPOSITION and the bounded obligation evidence travel in
  their OWN fields;
- the accepted ESTS-01 suite (14/14) passes unchanged in substance.

The accepted `execution-stagnation-terminal-settlement01.ests01.test.ts` file
was touched by exactly ONE line: the reader call updated to the new
run-scoped signature. A formatter-driven whitespace rewrite of that file was
REVERTED rather than delivered, so no accepted conservation test was
reopened or altered.

## LIMITATIONS

- The retained settlement records are IN-MEMORY and are NOT persisted: a host
  restart loses them, and the operator-facing projection then reports NO
  settlement (fail-closed, never fabricated).
- The settlement is attached to the incumbent operator-facing terminal
  projection. The WEBVIEW rendering of the new field is NOT implemented by
  this ACT: the field is carried on `ClineTerminalTelemetryReport` and is
  available to any consumer, but no webview component renders it yet. The
  operator-facing PROJECTION carries the disposition; the operator-facing
  RENDERING of it is out of this ACT's scope.
