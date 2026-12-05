# ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 — W4 / A5 Repair Report

**Status:** SOURCE-QUALIFIED for the `awaiting_followup` (RED-A) path.
**ENTRY_HEAD:** `045da5123205ec81b058cdb83daafc5fd884014d`.
**Disposition path:** `AUTONOMOUS_TURN_OWNERSHIP_SOURCE_QUALIFIED_LIVE_PENDING`
(live qualification NOT attempted — see §6).

---

## 1. The repair in one paragraph

The runtime's **interruption** classification (`done` with reason `aborted`) was
**dropped at the translator boundary**, so the session-event coordinator could
not distinguish "the agent yielded to the operator" from "the runtime
abandoned the run", and committed the **user-owned** `awaiting_followup` phase
("Your turn") for the latter. The repair **preserves** that classification
across the translator, **carries** it on the deferred-continuation marker, and
makes the coordinator publish the **existing truthful stopped phase**
(`resumable`) instead of a false handoff. No new state machine, no new wire
field, no new dispatch mechanism, and **no automatic continuation**.

## 2. Files changed (production)

| File | Change |
|---|---|
| `apps/vscode/src/sdk/message-translator.ts` | `MessageTranslatorState` gains a turn-scoped `turnInterrupted` flag (`setTurnInterrupted(interrupted)` / `wasTurnInterrupted()`), cleared by `clearTurnOutcome()` at the next user-turn boundary. The `done` case now **assigns** `state.setTurnInterrupted(event.reason === "aborted")` — the classification that was previously dropped. |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | (a) `DeferredContinuation` gains a readonly `interrupted: boolean`, populated at registration. (b) **Site A** (the "done with no committed terminal response" branch): when the turn was interrupted, publish `resumable` via the new writer instead of `awaiting_followup`. (c) **Site B** (`reevaluateDeferredContinuation`): the release honours `marker.interrupted` and publishes `resumable` instead of `awaiting_followup`. |
| `apps/vscode/src/shared/turn-state-writer-provenance.ts` | Registers the new writer identity `session-event-turn-complete-interrupted-resumable` in the closed `TurnStateWriterId` union. |
| `apps/vscode/src/sdk/turn-phase-contract.ts` | Maps the new writer identity to the `resumable` phase in `TURN_PHASE_WRITER_MAP`. |

**New writer identity:** `session-event-turn-complete-interrupted-resumable` → phase
`resumable`. `resumable` is the **EXISTING** production affordance for "the run
was abandoned before it produced a terminal response" — the same phase the
cancel path (`controller-cancel-task`), the containment-failure hold
(`session-event-turn-complete-containment-failed-resumable`) and the BCB hold
(`session-event-bcb-hold-resumable`) already publish. The operator keeps the
**Resume** affordance; the task is no longer falsely handed over.

## 3. Why `resumable` and not `awaiting_followup` (and not `error`)

* `awaiting_followup` asserts *"the agent stopped on its own terms; the operator
  may respond"*. An interrupted run asserts the opposite — **nobody chose to
  stop**. Committing it is a false handoff.
* `completed` is forbidden: the completion authority did not fire.
* `error` is wrong: the runtime did not surface a provider/agent error
  (`wasErrorSeen()` is false), and the error phase advertises Retry / Start New
  Task.
* `resumable` is the truthful **stopped** state and is the phase the codebase
  already uses for exactly this shape of event.

This satisfies the ACT's conservation invariant:

> Every nonterminal task must either possess a valid progress obligation or
> expose a truthful stopped/failure state.

An interrupted run now exposes a truthful stopped state instead of a false
handoff.

## 4. Safety properties preserved

| Invariant | How it is preserved |
|---|---|
| **Explicit operator cancellation never causes a resume.** | The cancel path commits `resumable` through `controller-cancel-task` **before** the abort. Site A additionally refuses to write when the committed phase is already an authoritative terminal phase (`resumable` / `error` / `completed`) — the same PHCF01 straggler posture the deferred path already applies. So a cancelled turn's `resumable` and its **seq** are preserved (T-06). **No automatic continuation is introduced anywhere**, so no cancellation can be resumed by this repair. |
| **A genuine user-owned yield is preserved.** | `done(reason: "completed")` leaves `turnInterrupted === false`, so site A takes the unchanged `awaiting_followup` path (RED-A-02 control). |
| **The BCB hold remains the only writer of a terminal phase for a held obligation.** | The BCB hold's own release path is untouched; site A's new branch only fires when there is no committed terminal response. |
| **Containment safety untouched.** | The containment-failure hold (site B's earlier branch) still publishes `resumable` through `session-event-turn-complete-containment-failed-resumable` and is not modified. |
| **Epoch / session / task isolation.** | The deferred marker still carries `{sessionId, taskId, epoch}` and the release path still enforces the identity triple; the new field is additive and does not weaken any fence. |
| **Completion authority.** | Untouched. No `completion_result` is synthesized, `wasTerminalResponseCommittedThisTurn()` is not consulted differently, and no `completed` is fabricated. |
| **Continuation deduplication.** | Untouched — the marker is still exactly ONE per coordinator instance and is still cleared on commit. |
| **No diagnostics added.** | The repair adds **no** logging, counters, capture seams or wire fields. It only reuses existing phase/writer machinery. |

## 5. Executable evidence

All commands run from `apps/vscode`; `bun` is invoked as `~/.bun/bin/bun` (not
on `PATH` in this shell).

### 5.1 The witness: RED → GREEN

```
bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts
```

| State | Exit code | Result |
|---|---|---|
| **Before the repair** (RED) | **1** | `Tests 2 failed | 2 passed (4)` — RED-A-01 and RED-A-03 observed `awaiting_followup` where `resumable` was required; RED-A-02 (control, `done(reason:"completed")`) passed. |
| **After the repair** (GREEN) | **0** | `Tests 4 passed (4)` — RED-A-01, RED-A-02, RED-A-03, RED-A-04. |
| **Ablation** (repair reverted, witness retained) | **1** | `Tests 3 failed | 1 passed (4)` — RED-A-01, RED-A-03, RED-A-04 all fail again. The repair is **necessary** for the witness to pass. |

The ablation was executed by `git stash push` of **only the four production
files** (the witness and the reports were untouched), re-running the witness,
then `git stash pop`. The stash was popped successfully and `git status`
confirms the changes are restored.

### 5.2 Regression suites (actual exit codes)

| Suite | Exit | Result |
|---|---|---|
| `src/sdk/__tests__/turn-phase-contract01.tpc01.test.ts` + the witness | **0** | `64 passed (64)` — includes **G0** (every production writer identity mapped to exactly ONE phase) and **G1** (every mapped writer present in the `TurnStateWriterId` union). |
| `src/sdk/message-translator.test.ts`, `message-translator-approval-denial.test.ts`, `message-translator.output-limit-recovery.projection.test.ts` | **0** | `199 passed (199)` |
| `bun run check-types` (protos + `tsc --noEmit` + compat project + webview `tsc`) | **0** | clean |

### 5.3 Pre-existing failures (NOT caused by this repair)

`src/sdk/sdk-session-event-coordinator.test.ts` reports two failures:

* `CPL02: done with committed terminal response AND attempt-completion transitions to completed`
* `OWN01 RED: bare done + no terminal commit + no attempt_completion + no user-yield authority MUST NOT yield to awaiting_followup`

Both were verified **pre-existing** by stashing the four production files and
re-running the same suites: the baseline reports `Tests 2 failed | 87 passed`
with the **same two** tests failing. With the repair applied the same two fail
and no others. **The repair neither causes nor masks any of them.**

### 5.4 One repair-author-introduced defect, found and fixed

The first run of the contract suite failed **G0** with
`writer "aborted" must be mapped to a phase`. Cause: the G0 completeness test
scrapes quoted lowercase tokens out of the `TurnStateWriterId` union **source
text**, so the quoted word `"aborted"` inside a new source comment was parsed
as a writer identity. Fixed by removing the quotes from that comment
(`reason aborted` instead of `reason "aborted"`); G0 then passed. This is
recorded here because it is a real constraint of that test, not a transient.

## 6. What is NOT done (live qualification)

* **SUPERSEDED BY W7 (see `artifact-binding.md`).** This report was written
  before the W7 step. The candidate HAS since been built and bound: source HEAD
  `faf9ad9e2086413b1fc6c14c0aa33ba6b320451a`, extension version `4.1.26`,
  candidate `dist/clinemm-4.1.26-faf9ad9e.vsix`, 50,322,081 bytes, SHA-256
  `349b8d4b54f4b493a23a3cadcf597f7a28bfd5af3659fe672769e1f6982601d6`, with the
  installed extension's bundle SHA-256 byte-identical to the packaged bundle.
* **The GUI live dogfood was NOT performed** (the Electron process dies with
  `SIGSEGV` on this substrate and no provider credential is configured), but a
  **packaged-artifact SYNTHETIC_REAL qualification against the INSTALLED
  exact-head VSIX PASSED**
  (exit 0, `ALL CHECKS PASSED`): the SHIPPED coordinator commits the truthful
  `resumable` stop for an interrupted turn and never commits `awaiting_followup`,
  while a genuine user-owned yield still commits `awaiting_followup`. The
  aggregate disposition is therefore
  `AUTONOMOUS_TURN_OWNERSHIP_AND_CONTAINMENT_RECOVERY_SOURCE_QUALIFIED_LIVE_PENDING`.
  See `artifact-binding.md` for the full binding and the per-path dispositions.
* **The containment-failure branch (Amendment A, RED-B) is NOT addressed by
  this repair.** That branch already commits `resumable` through
  `session-event-turn-complete-containment-failed-resumable` and is a
  *legitimate* safety stop; it was not reproduced as a defect here and no
  change was made to it. Its own witness (`a3-red-b`) remains outstanding.
* **Abort ORIGIN remains unclassified.** The runtime records the abort origin
  upstream (`AgentRuntime`), but the origin is not carried to this boundary.
  The repair therefore deliberately does **not** authorize any automatic
  resume — it publishes a truthful stopped state and leaves the successor
  decision to the operator. Classifying the origin (and only then
  considering an authorized continuation) is a separate, still-open
  obligation.

## 7. Files added by this repair

| Path | Role |
|---|---|
| `apps/vscode/src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts` | The production-seam witness (RED-A-01/02/03/04). |
| `docs/acts/ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01/causality-report.md` | W3/A4 causal discrimination (D1–D6 + ablation). |
| `docs/acts/ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01/repair-report.md` | This report. |
