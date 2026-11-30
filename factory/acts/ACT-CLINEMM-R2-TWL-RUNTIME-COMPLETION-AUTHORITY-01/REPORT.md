# ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01

PRIMARY_PURPOSE: bind the Task Work Ledger (TWL) to the ACTUAL runtime completion
authority and demonstrate a complete engineering task end to end.

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06` (R2 objective freshness and adherence)

- ENTRY_HEAD: `3f8cc7e48057c175ab96888a6921ca8192c763fa`
- ENTRY_DISPOSITION: `PARTIAL_TWL_IMPLEMENTATION`
- AUTHORITY: `LEDGER_AUTHORITATIVE` (bootstrap + native validation passed before any change)
- TESTED_SOURCE_HEAD: `dc85f9470e1f5d3e779ecda6c798b44d9b1b16b5`
- TERMINAL_DISPOSITION: `TWL_RUNTIME_COMPLETION_AUTHORITY_ESTABLISHED`
- EVIDENCE_CLASS: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM` (NOT live inference)

Dogfood activation remains unauthorized. No PCK, Kurchatov, Factory/Leamas
development, VSIX packaging or unrelated cleanup was performed.

---

## W1 — the actual completion boundary (reconnaissance result)

The production completion path is:

```
AgentRuntime.run() loop
  -> model returns no tool calls
     -> getCompletionReminderMessages()          sdk/packages/agents/src/agent-runtime.ts
        -> getRequiredCompletionToolNames()      (requireCompletionTool)
        -> config.completionPolicy.completionGuard()
     -> any reminder non-empty: addUserReminderMessage(...) ; continue   <-- CONTINUATION
     -> else: finalizeActiveBoundedObjective(); finishRun("completed")   <-- TERMINAL SUCCESS
```

This boundary holds completion **before** autonomous execution terminates, and it
is the incumbent authority (`completionPolicy`), not a notification channel.

Distinguished explicitly:

- **SDK runtime completion**: the loop's own decision above.
- **UI / task-state projection**: the webview's `task.*` messages and `ClineSay`
  projection — an observation of the runtime decision, never the decision.

`evaluateCompletion()` (the Elm authority) had **no production caller** at entry:
the loop could terminate successfully while the ledger held outstanding mandatory
work. That is the load-bearing defect this ACT closes.

## W2 — mandatory RED

Reproduced with the REAL runtime, REAL tool dispatch, the compiled Elm kernel and
the incumbent completion authority; only model transport is scripted.

Discriminator (`task-work-ledger.runtime-completion-authority.test.ts`,
"W2 RED discriminator"): a ledger with an outstanding mandatory item, a model that
proposes `propose_breakdown`/`select` and then `finish: stop`, and a runtime with
**no** completion gate ⇒ `result.status === "completed"` while
`taskWorkLedgerCompletionHold(session)` still reports `Completion is HELD`.
RED is established and the control is retained, so the gate can never silently
become decorative.

## W3 — smallest production completion integration

One narrow, additive seam at the existing decision point:

1. `AgentRuntimeConfig.completionPolicy.completionGate?: (sessionId?) => Promise<string | undefined> | string | undefined`
   (`sdk/packages/shared/src/agents/types.ts`, mirrored in `agent.ts`).
2. `getCompletionReminderMessages()` is now `async` and awaits the gate **after**
   the existing `requireCompletionTool` and `completionGuard` evaluation. A
   non-empty answer is appended as a runtime reminder and the loop continues. A
   throwing gate is a conservative HOLD (an authority that cannot answer must
   never authorize success).
3. `taskWorkLedgerCompletionGate` (`apps/vscode/src/sdk/task-work-ledger/session-host.ts`)
   consumes the committed ledger by calling the REAL
   `coordinator.evaluateCompletion()`:
   - `authorize_parent_completion` → `undefined` (incumbent decision proceeds);
   - `hold_parent_completion` → bounded HOLD text (runtime continues);
   - `refused` / `commit_failed` / ambiguous / throw → HOLD (never success).
4. Wired host → `CoreSessionConfig.completionPolicy` →
   `DefaultRuntimeBuilder` (merges, never replaces, `requireCompletionTool` / team
   guard) → runtime config. Supplied by `buildSessionConfig` in
   `cline-session-factory.ts`, so every production session carries it; an
   unattached session answers `undefined` and keeps incumbent semantics.

The incumbent authority is not replaced: the gate can only constrain. Nothing is
integrated at a notification-only boundary, and no second completion architecture
or general-purpose semantic verifier was added.

Authority distinctions preserved:

| category | mechanism | can authorize success? |
|---|---|---|
| machine-verifiable condition | `exists:` / `structure:` host observation | yes (kernel promotes the item) |
| authorized semantic acceptance | explicit host disposition | no — scope disposition, not completion |
| model assertion | model tool proposals | never |
| unavailable verification | `unavailable` receipt | never (item stays outstanding) |
| explicit scope withdrawal | `withdraw_item` | never (root not verified ⇒ held) |


## W4 — bounded persistence prerequisites

**A. Exact committed-state conservation.** `reconcileExclusive()` adopted
`step.model` from the load-time `restore_snapshot` transition, which clears
`activeItemId`, sets `suspended = true` and stamps a new `lastTransitionId`
*without advancing the durable revision* — publishing changed canonical state
under the candidate's revision. Repair: reconciliation now adopts the EXACT
validated durable candidate (`this.committed = durable`); the kernel's restored
suspension is an explicitly NON-AUTHORITATIVE execution view (it is only the
projection), and any real suspension/recovery must be its own persisted
transition. All four reconciliation controls are preserved (exact-previous,
exact-candidate, different-snapshot-at-same-revision,
different-snapshot-at-next-revision), plus a new discriminator asserting
`committed snapshot === complete durable candidate`, including `activeItemId`,
`suspended`, `lastTransitionId` and all item state.

**B. Writer ownership.** Removed automatic stale-lock reclamation entirely. An
existing foreign lock is refused unconditionally — complete owner + live pid,
complete owner + demonstrably dead pid, or UNKNOWN/incomplete payload. The
pid-liveness probe was deleted from the contention path (a pid can be dead,
recycled, or another host's). Live-owner and UNKNOWN-owner refusal controls are
preserved; the former stale-reclamation positive control was updated to the
narrowed contract (refusal + byte-for-byte conserved lock).

**C. Filesystem observation.** No new sandbox framework was introduced. The
incumbent `defaultVerificationDeps` / `pathWithinRoots` boundary already follows
real paths (in-workspace symlinks cannot escape; absent/empty roots authorize
nothing), and the absent-authority and static-symlink refusal controls remain
green.

## W5 — primary end-to-end witness

`apps/vscode/src/sdk/__tests__/task-work-ledger.runtime-completion-authority.test.ts`

REAL: `attachTaskWorkLedgerForStartedSession` → `SidecarTWLSnapshotStore` →
`TaskWorkLedgerCoordinator` → compiled Elm kernel; `AgentRuntime`; SDK tool
dispatch; the production `editor` tool (`createEditorTool` +
`createEditorExecutor`) and the `task_work_ledger` model tool;
`completionPolicy.completionGate`. SYNTHETIC: model transport only.

Observed sequence (one test, one run):

1. attach TWL (root condition = `structure:<module>:export function parseAmount|throw new RangeError`);
2. model proposes a decomposition: `impl` (machine-verifiable structure) + `docs` (semantic claim);
3. model selects `impl`;
4. model executes the REAL `editor` tool and writes the required artifact **during the run** (absent at entry);
5. model prematurely `finish: stop` → the runtime consumes the ledger HOLD
   (`Completion is HELD` appears in the next model request) and CONTINUES;
6. after the hold the host performs an explicit operator scope withdrawal of the
   semantic `docs` obligation (a durable scope disposition, never fabricated
   verification) — the engineering revision advances, so the next model turn
   re-inspects rather than proposing against stale state;
7. the host observes the REAL artifact for `impl`, then for `root`; both are
   promoted by the kernel, not by the model;
8. model proposes completion again → the gate returns `undefined`
   (`authorize_parent_completion`) → the REAL runtime returns
   `result.status === "completed"`;
9. the terminal engineering disposition is durably conserved: the committed
   snapshot and the sidecar both have `status.kind=terminal`,
   `status.disposition=completed`, equal `revision`, `root=verified`,
   `docs=withdrawn`.

No pre-created deliverable, no fabricated receipt, no independently invoked
completion evaluator substituting for steps 5–8, and no root withdrawal used as a

## W6 — focused qualification (executed receipts in this directory)

| receipt | command | result |
|---|---|---|
| `01-twl-suites.txt` | `vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger` | **59/59 pass** (5 files) |
| `02-typecheck.txt` | `tsc --noEmit` (apps/vscode) | **exit 0, 0 diagnostics** |
| `03-lint.txt` | `biome check` (touched files) | **exit 0** (11 infos, 0 errors) |
| `04-baseline-comparison.txt` | pre-existing suites at entry head vs tested head | identical at both |
| `05-source-identity.txt` | kernel + artifact + production-file digests | bound to tested head |

Suite composition: `elm01` 27, `production-runtime` 9, `authority-closure` 11,
`reconciliation` 5, `runtime-completion-authority` 7. All 51 predecessor
witnesses are preserved; 8 witnesses are added.

Conservation matrix:

- disabled TWL does not affect ordinary completion — no binding ⇒ gate
  `undefined`; the W2 control proves the incumbent path still terminates;
- incomplete mandatory work prevents inappropriate successful completion —
  primary witness step 5 + "active ledger with outstanding work holds";
- legitimate completion remains reachable — primary witness steps 8–9;
- cancellation and truthful partial outcomes remain reachable — "cancellation is
  a truthful terminal disposition" + "explicit scope withdrawal is NOT
  completion";
- stale or ambiguous authority cannot manufacture success — a stale proposal is
  refused (not rebased) after the host transition; an ambiguous durable state
  returns `commit_failed` ⇒ HOLD.

Elm sources unchanged; Elm-native tests remain **NOT_EXECUTED** with the
previously established missing prerequisite. No unrelated full-repository suite
was run.

## W7 — retained successor work (explicitly NOT accepted here)

- runtime scheduling-effect consumption (`yield_to_parent`);
- exact quantum identity and accounting;
- production resume/lifecycle;
- actual compaction and task-contract projection;
- provider cache displacement;
- live engineering effectiveness.

`REC-02/05/06/09/10` acceptance stays **pending**. This ACT establishes runtime
completion authority only; it does not authorize dogfood independently of the
remaining lifecycle and scheduling requirements.

Scope correction of the predecessor: the predecessor closed W2/W3 and listed
W1/W4/W5/W6 as OPEN. This ACT closes the *runtime completion authority* portion
of W1 and W5 (completion decision reached and consumed by the real runtime), W4
(exact-candidate conservation + narrowed writer ownership) and the completion
portion of W6. Nothing historical was deleted: the predecessor ACT record and its
evidence associations are conserved unchanged.

substitute for step 8.
