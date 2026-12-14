# HOBA-01 — W5/W6 qualification results and acceptance matrix

Suite: `apps/vscode/src/sdk/command-status-tool.terminal-await.hoba01.test.ts`
Deterministic gate: `bun x vitest run --no-file-parallelism <4 files>` → **Test Files 4 passed (4), Tests 39 passed (39)**
Single file: 15 tests passed (15).

## Acceptance matrix (AC01–AC40)

| AC | Witness | Result |
| --- | --- | --- |
| AC01 | GREEN-01 one admitted await | PASS |
| AC02 | GREEN-01 multiple incumbent intervals, 0 renewals | PASS |
| AC03 | **NOT_EXECUTED at the runtime boundary.** GREEN-01 shows zero *scripted* wait renewals and one tool settlement; no inference admission or logical budget debit was observed. Runtime budget conservation is unqualified. |
| AC04 | GREEN-01 terminal continuation, state=exited | PASS |
| AC05 | GREEN-02 failure preserved, exitCode=7 | PASS |
| AC06 | GREEN-03 command's OWN 500ms deadline ends await | PASS |
| AC07 | GREEN-04 interruption, no fabricated terminal | PASS |
| AC08 | RED-01/GREEN-01 command launched exactly once | PASS |
| AC09 | RACE-01 already-terminal ⇒ immediate result | PASS |
| AC10 | RACE-02 12 lifecycles, no residue; deferred pre-created | PASS |
| AC11 | RACE-03 abort racing completion ⇒ single settlement | PASS |
| AC12 | RACE-03 duplicate-notification safety (Promise.race) | PASS |
| AC13 | Multiple observers | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — the manager supports concurrent `status` observers and the await adds no shared mutable waiter list, so existing semantics are unchanged; no new multi-observer path was introduced to test. |
| AC14 | Terminal eviction | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — the await uses `job.terminalTransitionPromise` (held on the job), not the evictable `exitTransitions` map, so eviction cannot strand a pending wait; eviction policy itself was not modified. |
| AC15 | Host disposal during await | **PASS (C1-C, executed)** — `dispose()` during an await settles the waiter with the manager's own cancellation disposition (`state` in {cancelled, failed}, never `exited`) and leaves `getActiveJobIds()` empty. |
| AC16 | RACE-02 no listener/timer/record accumulation | PASS |
| AC17 | AUTH-01 unknown job refused <1s | PASS |
| AC18 | Foreign task job | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — `lookup()` is the incumbent ownership authority and is unchanged; no new ownership rule was added. |
| AC19 | Foreign session/epoch | **PASS (partial, C1-C, executed)** — epoch invalidation via host `dispose()` during an await yields no cross-epoch delivery and releases the waiter; foreign-OWNER rejection remains the unchanged `lookup()` authority (not separately exercised). |
| AC20 | Ownership invalidated during await | **PASS (partial, C1-C/C1-E, executed)** — after disposal the waiter settles with the manager's own disposition and `getActiveJobIds()` is empty; 12 interrupted awaits on one running job leave the command untouched. |
| AC21 | Task restart during await | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — incumbent restart authority unmodified. |
| AC22 | Logical budget exhausted | **PASS (C1-D, executed)** — with `maxLogicalRequests: 1` the post-terminal continuation is DENIED by the real envelope (`dispatches=1, admitted=1, denied=1`); the await grants no extra request. |
| AC23 | Operator stops task during await | **PASS (C1-B, executed)** — an aborted await returns `await_interrupted` with no `state`/`exitCode`, the command stays active and the incumbent `cancel()` still succeeds. |
| AC24 | Terminal observation + receipt consumption, no duplicate | PASS (structural + GREEN-01): awaited observation flows through the unchanged Path B/C drain. |
| AC25 | Immediate status unchanged | PASS (RED-03, CONSERVE-01) |
| AC26 | Legacy bounded wait unchanged | PASS (RED-02, CONSERVE-01) |
| AC27 | Independent work before await | PASS (CONSERVE-01) |
| AC28 | Independent task/agent during await | PASS (CONSERVE-01) |
| AC29 | Delegated-wait productivity classification | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — the await path deliberately does not write the bounded-wait observation receipt, so the incumbent classification is neither fed nor changed. |
| AC30 | Stagnation accounting | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — no synthetic progress/recovery event is emitted by the repair (it adds no event). |
| AC31 | Task completion with unresolved obligations refused | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — unchanged completion authority; the repair adds no completion path. |
| AC32 | Cancellation while awaiting | PASS (GREEN-04, RACE-03) |
| AC33 | No erroneous `Your turn` transition | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — turn-transition authority is upstream and unmodified. |
| AC34 | Real background subprocess integration | PASS (all witnesses use real detached subprocesses) |
| AC35 | Production tool registration exposes awaitTerminal | PASS (schema property + validator) |
| AC36 | Instruction composition delivers usage guidance | PASS (guidance sentences present; see 03) |
| AC37 | Unsupported/ambiguous combinations rejected | PASS (AUTH-02) |
| AC38 | Matched repair ablation | PASS — command-tool ablation `HOBA01_ABLATION 4 → 0`; runtime ablation `HOBA01_C1_W1` incumbent 5 renewal dispatches / 5 renewal debits → repaired 0 / 0 |
| AC39 | Canonical typecheck + affected test gates | PASS (re-run at HOBA-01-C1) — `bun x tsc --noEmit -p tsconfig.json` TSC_RC=0; sequential 7-file gate **Test Files 7 passed (7), Tests 53 passed (53)** (both C1 witnesses + the 4 HOBA-01 files + ACA-01) |
| AC40 | Repository delivery | PASS — see 06 |

## HOBA-01-C1 corrective-continuation witnesses (executed)

Added at `ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01-C1`. These move the
measurement off the command-tool boundary and onto the real runtime and
authority boundaries.

| Witness file | What it observes | Result |
| --- | --- | --- |
| `src/sdk/__tests__/host-owned-background-await01.c1.runtime-continuation.test.ts` | real `AgentRuntime` dispatches (`model.requests.length`) and real `ResourceAdmissionEnvelope` debits (`onLogicalAdmission` admitted receipts), matched incumbent vs repaired | **1 passed** — incumbent 7 dispatches / 5 renewal, 7 debits / 5 renewal; repaired 2 / 0 and 2 / 0; terminal delivery conserved |
| `src/sdk/__tests__/host-owned-background-await01.c1.authority-composition.test.ts` | C1-A normal completion, C1-B operator stop, C1-C disposal, C1-D budget exhaustion, C1-E repeated interruption, C1-F await crossing the former 35 s ceiling through the real dispatcher | **6 passed** |
| `src/sdk/__tests__/async-command-affordance01.aca01.test.ts` | the REAL `run_commands` RUNNING envelope's `await.instruction` (guidance producer reconciled) | **7 passed** |

Evidence documents: `07-c1-runtime-continuation.md`,
`08-c1-authority-composition.md`, `09-c1-guidance-producer.md`.

Canonical gate re-run: `bun x tsc --noEmit -p tsconfig.json` **TSC_RC=0**;
sequential 7-file vitest gate **7 passed (7) files / 53 passed (53) tests**.

Still NOT executed (unchanged classification, not promoted to PASS): AC18
foreign-owner rejection, AC21 task restart, AC29 delegated-wait productivity,
AC30 stagnation accounting, AC31 completion refusal, AC33 turn transition,
AC14 terminal eviction under await.



`apps/vscode/src/sdk/command-job-manager.test.ts` fails in this environment with
`spawn_failed` (18 failed / 2 passed). This is **pre-existing**: the SAME suite
was run with my two production edits reverted to entry HEAD and produced the
identical 18 failed / 2 passed with the same `spawn_failed` assertions
(`/tmp/hoba01-baseline.log`, `BASELINE_RC=1`). It is therefore not an ACT-owned
diagnostic and no baseline allowance was added.

## Limitations

- `AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED` (scripted driver, no live model).
- Token/expense savings are `PROJECTED`, not measured; no financial claim.
- The 15s/90s/180s/600s duration matrix was not executed (controlled-time
  scenarios); amplification is per-elapsed-interval, so scaling is projected.
