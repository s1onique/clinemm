# ACT-CLINEMM-APPLICATION-VERIFICATION-04 — terminal report

**Terminal disposition: `APPLICATION_VERIFICATION_HOST_CONTINUATION_QUALIFIED`**

Source head (the implementation that was qualified): `cd4b6f54d4c93d74d7f84a8232bec1175fa94979`.
Publication head: the commit that adds this report. Entry head: `e926a80c6`.

Evidence class: **REAL_PRODUCTION_SEAM** — the model transport is scripted and the child
process is a deterministic double at the manager's `spawnFactory` seam; everything else —
the host, the queue, the notification authority, the wake callback, the command manager, the
run_commands tool — is the REAL production code.

Production semantic delta: **zero**. No production source file was modified by this ACT.

## 0. What this ACT qualifies — and what it does NOT

**QUALIFIED:** the REAL production-host background wait and the REAL autonomous continuation
it enables. An application task was PARKED in the production background-wait condition — the
background job was still running, the notification obligation was outstanding, and the host's
own queue refused to drain — and it was resumed by the production notification path ALONE. No
driver-issued resume, continue, run or submit occurred. The production wake prompt reached
the model and the model consumed the correlated terminal outcome.

**NOT QUALIFIED:** the GUI/webview presentation surface; the live-provider boundary (the
model transport is scripted); the sandboxed spawn path (the Seatbelt sandbox is bypassed with
the documented break-glass value); an OS-level child process (the child is a deterministic
double at the manager's `spawnFactory` seam, while the manager's own admission, wait
budget, deadline, terminal classification and lifecycle emission all run for real); and a
live `sdkHost.send` into a running extension host.

## 1. Did a real production notification resume a PARKED application?

**Yes.** The sequence below was executed against the real production chain, in this order,
and each step was observed at its authoritative boundary.

| Step | What happened | Observed at |
|---|---|---|
| 1 | The task was submitted | the real `LocalRuntimeHost.runTurn` |
| 2 | The model issued the real `run_commands` tool | the production `createVscodeRunCommandsTool` factory, `backgroundExec` mode |
| 3 | A real child process was spawned | the real `CommandJobManager` |
| 4 | The RUNNING result returned normally to its caller | the tool's own payload `{"status":"running","jobId":...}` — asserted, never intercepted or delayed |
| 5 | The application entered its production background-wait condition | the manager's own `status()` projection said `running`; the job was still in the manager's active set |
| 6 | The notification obligation was outstanding | `activeNotifyCountForOwner` == 1; the marker was registered (`reserve` → `attached` → `registered`) |
| 7 | The test-owned child-process barrier was released | the test owns this and nothing else |
| 8 | The real command settled | the manager emitted `command_job_terminal_committed` (`jobState:"exited"`, `exitCode:0`) |
| 9 | The real notification authority admitted the notification | the PRODUCTION consumer (the tool's own terminal listener) called `consumeTerminal`; the coordinator's own decision was `drained` |
| 10 | The real production wake callback invoked the actual host transport | the wake carried the job id, `State: exited`, `ExitCode: 0` |
| 11 | The actual host lifecycle authorized the continuation | the production capture ring fired C4/C5/C6 (dequeue and dispatch) and C7 (turn start) with the correlated job id — no driver call |
| 12 | The subsequent model request received the correlated notification | the agent's real input |
| 13 | The model consumed the original terminal outcome | the agent's real input carried the job id, `State: exited` and `ExitCode: 0` |
| 14 | The obligation settled | `activeNotifyCountForOwner` returned to 0 |

## 2. The causality — and the controlled discriminator

One job id links the whole chain, and each link is a PRODUCTION-emitted identity, never the
witness's own bookkeeping: the id the manager minted, the id the production wake callback
threaded into `sdkHost.send`, the owner triple the coordinator admitted under (read from the
coordinator's own `recordNotifyDecision` audit sink), and the job id observed at the
production C7/C8 capture seams and inside the model's own input.

The five stages are DISTINCT observations, not one:

- **Admission** — the coordinator's own recorded verdict (`drained`).
- **Transport acknowledgement** — the coordinator's own trackers (`wasWakeDelivered` true,
  `wasWakeDispatchFailed` false).
- **Continuation authorization** — the production capture ring, with the correlated job id.
- **Runtime execution** — the agent's `continue` was invoked.
- **Model consumption** — the agent's real input carried the correlated terminal outcome.

**THE DISCRIMINATOR (the applicable negative control).** The same sequence with ONLY the
notification **delivery route** withheld — the one controlled seam the existing production
seam permits, and the same seam the qualified APPVERIF-03 control uses. The control
observed:

- the command REALLY SETTLED (`manager.status` → `exited`, exit code 0) — the settlement is
  not suppressed, which is what makes it a control rather than a different scenario;
- the notification WAS STILL ADMITTED (the coordinator's own audit record shows `drained`
  under the same owner triple);
- the wake WAS REQUESTED but NOT DELIVERED (`wasWakeDelivered` false,
  `wasWakeDispatchFailed` true);
- and therefore NO CONTINUATION OCCURRED: no job-id-bearing wake reached the production
  queue, no continuation turn started, the model was asked exactly once, and the agent's
  `continue` was never called. The application STAYED PARKED.

With the delivery present the application resumes; with it withheld and everything else
identical it stays parked. The difference is attributable to the **delivery**, not to the
settlement.

## 3. What is real, and what the test owns

**REAL production code, exercised:** the `LocalRuntimeHost`; the `PendingPromptsController`
and its drain; the `BackgroundNotifyCoordinator` with the real Elm policy; the
`CommandJobManager`; the `createVscodeRunCommandsTool` factory; the
`buildSdkControllerEnqueueTerminalWake` factory that production `Controller` calls; the
production pending-prompt capture ring (C4–C8); the real agent seam.

**Test-owned, and ONLY this:** the child-process settle barrier (the test decides WHEN the
real child exits, and nothing about how the application waits or resumes) and the scripted
model transport.

**The ACT's forbidden list, each checked by reading the committed witness:** the
run_commands wrapper is not parked; the RUNNING result is not intercepted or delayed;
`enqueueTerminalWake` is not replaced; there is no test-owned pending-prompt array; there is
no replacement `consumePendingUserMessage`; the driver issues no resume/continue/run/
submitTask after waiting begins; the model does not poll to cause the wake; and no expected
lifecycle observation is assigned as a constant.

## 4. The gate receipts

All gates were run against the **committed** executable subject.

| Gate | Command | Result |
|---|---|---|
| The narrow host witness | `cd apps/vscode && bunx vitest run --config vitest.config.c2-4-c-bridge.ts src/sdk/__tests__/application-host-continuation01.avhc01.c24-c-bridge.test.ts` | `Test Files 1 passed (1)` / `Tests 2 passed (2)` — the positive witness and the discriminator |
| The verify-clinemm suite | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts` | `Test Files 6 passed (6)` / `Tests 85 passed (85)` — including the untouched APPVERIF-03 N1/N2, O1–O4 and V-N1…V-N13 witnesses |
| The feature-map consistency check | `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` | `verify-clinemm feature-map consistency: OK (3 features, 3 ids)` |
| The bridge typecheck | `cd apps/vscode && bun run check-types:c2-4-c-bridge` | 4 observed diagnostics vs 5 in the baseline — the difference is a **REMOVED** baseline entry (`src/sdk/automatic-incident-export.ts` `archiver` implicit-any), confirmed to be a PRE-EXISTING environment artifact: the same removal reproduces at the parent commit `e926a80c6` in a separate worktree. **No diagnostic was ADDED** by this ACT. The baseline was NOT rewritten, because refreshing it would fold an environment artifact into the frozen baseline. |

**A PRE-EXISTING RED, PRESERVED AND CLASSIFIED (not repaired).** The sibling witness
`background-command-notify-on-terminal01.bcnt01-wire-03-real-callback.c24-c-bridge.test.ts`
fails one assertion: "logs warn on send() synchronous throw and does not throw". This is a
**stale witness expectation, not a production regression**. Commit `fcc09973f`
(BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 ROUND 3, closing
`HALT_WAKE_DELIVERY_ACK_PROMOTED`) deliberately changed the production transport from
fire-and-forget `void active.sdkHost.send(...).catch(...)` to an awaited
`Promise<{kind:"delivered"|"rejected"|"session_gone"}>` that forwards the acknowledgement.
Under that intended contract a synchronous throw propagates; the witness's "does not throw"
assertion was written against the superseded contract and was never updated. The RED was
observed at 09:12, BEFORE this ACT's first commit (09:45), so it is inherited. It was left
RED and classified rather than repaired speculatively, because repairing it is a separate
bounded correction outside this ACT's mandate. The three-state ack semantics are intact and
load-bearing.

## 5. The APPVERIF-03 evidence binding — resolved

The three hashes in the ACT's brief are **three consecutive stages of one qualification**,
not three competing claims:

- `742bede03` — the CAPTURE source head, stamped into the captured evidence under
  `.factory/evidence/av3-notification-delivery/`.
- `fd3dac7fd` — the REGISTERED source head, stamped into all eight
  `.leamas/ledger/evidence/AV3-NOTIFICATION-DELIVERY-*.json` records. It is the corrected
  implementation that landed BETWEEN capture and registration, which is exactly what the
  ACT's instruction to "execute N1/N2 from the committed corrected implementation" requires.
- `386d474b1` — the PUBLICATION head.

**The registered report drift is exactly diagnosed.** `AV3-NOTIFICATION-DELIVERY-REPORT.json`
declares sha256 `6dec8449…` at 25772 bytes with source head `fd3dac7fd`. At `fd3dac7fd` the
file IS exactly 25772 bytes with exactly that digest — the registration was accurate at its
source head. The drift was introduced later by commit `e926a80c6`, which appended the gate
receipts and terminal disposition AFTER the evidence had already been registered (the
report's size history: 16378 → 25772 → 28199 bytes). The other two registered artifacts
still match byte-for-byte on disk right now (`artifact.bin` 38 bytes, `capture-manifest.json`
2531 bytes).

**The remedy applied:** the historical registered content is preserved as an IMMUTABLE
artifact (the git objects `2022c044…` and `fd3dac7fd…` for that path, cited in the APPVERIF-03
report's own header), and the successor evidence records below register the CURRENT published
bytes. The eight existing APPVERIF-03 records were NOT hand-edited.

## 6. The verification skill

The EXISTING `verify-clinemm` skill gained ONE executable recipe and truthful boundary
coverage — no copied verifier, no new diagnostics framework, no new ledger, no new journey
framework:

- `SKILL.md` gained the "Application-host background-wait continuation (Level 5)" command row
  and the matching verification level, which names the REAL host wait boundary and the fact
  that the production notification path ALONE authorized the continuation.
- `features/f1-task-command-job-lifecycle.md` gained the "Level 5" section: the exact
  command, the nine-step recipe, the withheld-delivery discriminator, the
  causality-by-production-identity rule, the ACTUAL exercised boundaries, and the unqualified
  boundaries.

The feature map itself needed no status change: it already scopes F1 to the command-job
boundary, F2 to the flight-recorder boundary and F3 to the TWL host-verification boundary,
each explicitly NOT `LIVE_QUALIFIED`, and none claimed notification-driven autonomous
continuation.

## 7. Conservation of the existing authority

- The qualified connected verifier and the notification-specific predicates were **read and
  reused, not copied**: the witness asserts production-emitted facts directly (the
  coordinator's own decision record, the coordinator's own delivery trackers, the production
  capture ring) rather than re-implementing predicate logic.
- APPVERIF-03's coordinator-ownership suite (O1–O4) and its synthetic negative witnesses
  (V-N1…V-N13) were **not** repeated; they remain untouched and still pass (85/85).
- The existing cancellation and execution-ownership witnesses were not reused, because their
  exercised boundaries do not match this one.
- No production source was modified: the production semantic delta is zero.

## 8. Reopen conditions

The remaining boundaries reopen when: a live `sdkHost.send` into a running extension host is
exercised (the host-wake transport end to end); the GUI/webview presentation surface is
exercised; the live-provider boundary is exercised; the Seatbelt-sandboxed spawn path is
exercised on a substrate that provides the helper; and the stale
`bcnt01-wire-03` synchronous-throw witness expectation is corrected in its own bounded
correction.

