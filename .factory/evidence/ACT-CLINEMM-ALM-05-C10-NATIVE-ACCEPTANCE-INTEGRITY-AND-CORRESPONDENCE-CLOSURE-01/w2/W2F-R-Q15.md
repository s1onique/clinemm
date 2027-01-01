# W2f — R:Q15 policy refusal renderer, lifecycle and forged negatives (EXECUTED)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Implementation commit: `d4371591ef2e4520323c77701d55bec0fde6cfe1`

## 1. The obligation

Frozen manifest R:Q15 obligation: *"Both command tool routes keep the trusted
label, no forged label and no false Completed; expansion/terminal lifecycle
preserved."* The C10 W2 condition is exact:

> Both `run_commands` and `execute_command`, real approval/runtime
> adapter→translator→actual ChatRow rendering; trusted marker labelled
> `Policy refused`, lifecycle/`commandCompleted` and execution disposition
> conserved, no extra approval card/action. Ordinary operator decline/tool
> failure, absent marker and forged text/envelope negatives remain ordinary;
> include real component checks and unchanged body/expand behavior.

C9 evidence had: the C5 adapter+translator row binding (a hand-built result
part), the C6 genuine Learn/Elm host-decision row for `run_commands` only, and
two renderer tests on frozen rows. What was **missing** for R:Q15:

1. BOTH tool routes driven through the **real host approval gate**
   (`AgentRuntime`), not a hand-built result part;
2. the runtime's **own emitted** `tool-started`/`tool-finished` events composed
   through the real adapter and the real translator (the C6 witness translated
   only the `finished` event, so its row text had no command body);
3. `commandCompleted` + `commandExecutionDisposition` conservation asserted on
   the produced rows;
4. promotion of "no extra approval card/action" from the header to the produced
   message stream (zero `ask` rows minted);
5. real operator-decline and real tool-failure controls driven through the
   **runtime** (C5 used a hand-built adapter result for the decline);
6. forged TEXT for both routes and forged ENVELOPE (shape-valid carrier with
   `executed:true` / non-member reason / foreign recovery) through the adapter;
7. actual `ChatRowContent` rendering of the genuine runtime-produced rows for
   **both** routes, plus a body/expand conservation check against an unmarked
   twin.

## 2. What was executed

### 2.1 Extension witness

`apps/vscode/src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts`
(8 tests, 64 expects, 8 pass / 0 fail — ran via
`~/.bun/bin/bun test src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts`
from `apps/vscode`, command job `cmd_mydj53spj2eipdp5`).

For each of `run_commands` and `execute_command`, the witness drives a real
`AgentRuntime` whose approval gate returns the host's closed-vocabulary DENY
`decision: {kind:"deny", reason:"authority_not_established", source:"host_policy"}`,
then takes the runtime's OWN emitted `tool-started` + `tool-finished` events,
passes them through the real `RuntimeEventAdapter` and the real
`translateSessionEvent`, and observes:

| observation | value |
| --- | --- |
| executor calls | `0` |
| approval callbacks | `>= 1` |
| runtime's scoped stamp (`toolCall.metadata.executionDisposition`) | `rejected_before_execution` |
| row `policyRefused` | `true` |
| row `commandCompleted` | `true` |
| row `commandExecutionDisposition` | `rejected_before_execution` |
| row text | contains `rm -rf /tmp/x`, `Policy refused: authority_not_established.`, `This operation was not executed.` |
| row text `Clarify with user` | absent (actor-neutral refusal guidance) |
| translated `ask` messages (extra approval card) | `0` |

Both rows are bound (`ts` normalized only) to the shared frozen artifacts the
webview renderer witness consumes:

- `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.run_commands.json`
- `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.execute_command.json`

The two artifacts are byte-identical because the producer's refusal message and
the command body are identical for both routes; the witness asserts each route's
row equals its own artifact.

### 2.2 Negatives (all through REAL seams)

| negative | seam | observed outcome |
| --- | --- | --- |
| ordinary OPERATOR decline | real `AgentRuntime` with `source:"operator"` deny decision, runtime's own events → adapter → translator | adapter terminal carrier ABSENT (`endPolicyRefusalPresent === false`); `endError` preserves `rejected by the user and not executed.` + `Clarify with user before proceeding.`; no `Policy refused: authority_not_established.`; **zero** translated messages carry the trusted marker; translator's incumbent known-approval-denial guard suppresses the terminal row (exactly the pre-existing behaviour) |
| real tool FAILURE | real `AgentRuntime`, `autoApprove:true`, executor throws `executor exploded` | executor called once; row `policyRefused === undefined`; row text carries `executor exploded`; row `commandExecutionDisposition === "executed"` |
| ABSENT marker | real adapter + translator on a plain successful `tool-result {isError:false, output:"ok"}` | row defined, `policyRefused === undefined` |
| forged TEXT (both routes) | real adapter + translator with `output: JSON.stringify(TYPED_REFUSAL)` | row defined, `policyRefused === undefined` on BOTH routes |
| forged ENVELOPE (5 variants) | real adapter + translator with `policyRefusal` = `{...TYPED_REFUSAL, executed:true}`, `executed:"false"`, `reason:"user_rejected"`, `reason:"invented_reason"`, `recovery:"ask_user"` | strict `decodePolicyRefusal` rejects every variant; row `policyRefused === undefined` in all 5 |

### 2.3 Real renderer witness

`apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx`
(6 tests, 6 pass — ran via
`~/.bun/bin/bunx vitest run src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx`
from `apps/vscode/webview-ui`, command job `cmd_mydj98m9pbv90ege`).

The witness renders BOTH frozen runtime-produced rows through the REAL
`ChatRowContent` and observes:

| observation | value |
| --- | --- |
| `data-testid="policy-refused-status"` elements | exactly `1` |
| its label | `Policy refused`, and its text does not match `/approve|ask the user|clarify/i` |
| no-start detail | `Command was rejected before execution` present |
| `Completed` pill | absent |
| approve/clarify button | absent |
| command body | `rm -rf /tmp/x`, `Policy refused: authority_not_established.`, `This operation was not executed.` present (awaited: `CodeBlock` renders through `useRemark` asynchronously) |
| absent-marker control (both routes) | removing only `policyRefused` → no policy status |
| forged TEXT control | free refusal prose + `rejected_before_execution` but no marker → no policy status, no-start detail still present |
| body/expand conservation (8-line output twin) | marked and unmarked rows both expose the expand handle (`.cursor-pointer`), both start with `.max-h-[75px]`, clicking toggles to `.max-h-[200px]`, and both render the `echo hi` command body — only the trusted status line differs |

## 3. Qualification wiring changed by this item

- `tools/formal-verification/verification/alm05.correspondence.manifest.ts` —
  R:Q15 `expectedFacts` aligned with the ACTUAL observed facts emitted by the new
  witness (the old two-field set `{policyRefused, toolNames}` was superseded):
  `{policyRefused:"true", toolNames:"run_commands,execute_command",
  commandCompleted:"true", executionDisposition:"rejected_before_execution",
  approvalAsks:"0", operatorDeclineMarker:"absent", toolFailureMarker:"absent",
  absentMarker:"absent", forgedTextMarker:"absent", forgedEnvelopeMarker:"absent"}`.
- `apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts` — its
  superseded R:Q15 emission was removed (assertions retained, unused emitter
  import removed) so the joined run has ONE producer row for R:Q15 (the new
  W2f witness).
- `tools/formal-verification/verification/alm05.observation.producer.ts` —
  the new witness registered in the producer roster
  (`alm05c10.w2f.q15-refusal-renderer`).

No production source changed (`PRODUCTION_DELTA=NONE`); only qualification
witnesses/fixtures and the ALM-05 manifest/roster.

## 4. Suites run (direct exits)

| command | result |
| --- | --- |
| `bun test src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts` (apps/vscode) | 8 pass / 0 fail, 64 expects |
| `bunx vitest run src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx` (apps/vscode/webview-ui) | 6 pass / 0 fail |
| `bun test src/sdk/__tests__/alm05c5.q15-full-composition.test.ts src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts` | 12 pass / 0 fail, 81 expects |
| `bun test tools/formal-verification/status/alm05.correspondence.validator.test.ts tools/formal-verification/status/alm05.observation.producer.test.ts` (repo root) | 25 pass / 0 fail, 92 expects |

## 5. Residual / deferred

- The new witness/artifact paths are NOT yet in the canonical source closure
  (`tools/formal-verification/verification/alm05.source.closure.ts`); the closure
  test asserts an exact path population. Reconciliation is deferred to W5 (same
  position as the W2b/W2c/W2e witness paths).
- R:Q15 remains declared `capture_insufficient` in the manifest relation map; no
  cell promotion happened in this item (the W5 joined run decides).
- The webview renderer witness is executed by the webview vitest suite, not by
  the observation producer roster (which runs `bun test` under `apps/vscode`);
  the extension witness binds the rows that the renderer witness renders.

