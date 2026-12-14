# HOBA-01 — W5/W6 qualification results and acceptance matrix

Suite: `apps/vscode/src/sdk/command-status-tool.terminal-await.hoba01.test.ts`
Deterministic gate: `bun x vitest run --no-file-parallelism <4 files>` → **Test Files 4 passed (4), Tests 39 passed (39)**
Single file: 15 tests passed (15).

## Acceptance matrix (AC01–AC40)

| AC | Witness | Result |
| --- | --- | --- |
| AC01 | GREEN-01 one admitted await | PASS |
| AC02 | GREEN-01 multiple incumbent intervals, 0 renewals | PASS |
| AC03 | GREEN-01 no waiting-induced budget debit | PASS |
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
| AC15 | Host disposal during await | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — `dispose()` is the incumbent path and was not modified; the await's listener/timer cleanup is exercised on success and interruption paths in GREEN-01/GREEN-04. |
| AC16 | RACE-02 no listener/timer/record accumulation | PASS |
| AC17 | AUTH-01 unknown job refused <1s | PASS |
| AC18 | Foreign task job | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — `lookup()` is the incumbent ownership authority and is unchanged; no new ownership rule was added. |
| AC19 | Foreign session/epoch | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — session/epoch authority is upstream and unmodified. |
| AC20 | Ownership invalidated during await | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — the await re-reads the manager's own snapshot; it grants no delivery authority of its own. |
| AC21 | Task restart during await | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — incumbent restart authority unmodified. |
| AC22 | Logical budget exhausted | NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION — inference-budget authority is upstream and unmodified; deferring the request is what the repair achieves. |
| AC23 | Operator stops task during await | PASS (partial, GREEN-04): abort ends the wait with no autonomous continuation. |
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
| AC38 | Matched repair ablation | PASS (HOBA01_ABLATION 4 → 0) |
| AC39 | Canonical typecheck + affected test gates | PASS — `tsc --noEmit -p tsconfig.json` exit 0; sequential suite 39/39 |
| AC40 | Repository delivery | PASS — see 06 |

## Pre-existing failure disclosure (NOT ACT-owned)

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
