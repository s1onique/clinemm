# ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — Task Work Ledger (Elm)

**Authority:** Factory Work Ledger (`LEDGER_AUTHORITATIVE`), `.leamas/ledger`.
**Primary item:** `EPIC-CLINEMM-IECR/REC-06` (R2 objective freshness and adherence).
**Related items:** `REC-02`, `REC-05`, `REC-09`, `REC-10`.
**Predecessor:** `ACT-CLINEMM-R2-TASK-WORK-LEDGER-RECON-01`.
**Frozen contract:** `TWL-CONTRACT-FREEZE-01` (reconnaissance `REPORT.md` W4–W6).

## W0 — Entry and reuse inventory

| Fact | Value |
|---|---|
| ENTRY_HEAD (discovered, not assumed) | `63c8027296e520d6277c253a94c6afdc49f0991c` |
| Historical reviewed anchor | `63c8027296e520d6277c253a94c6afdc49f0991c` (identical) |
| Worktree at entry | clean (`git status --short` empty) |
| Ledger bootstrap | `factory/scripts/fwl/ledger-bootstrap.sh` → `ledger validation PASSED` |
| Ledger size at entry | 22 epics / 103 work items / 326 ACT records / 101 evidence refs |

### Elm kernels inspected and REUSED (no second toolchain)

| Concern | Reused authority |
|---|---|
| Kernel layout | `apps/vscode/elm/<kernel>/{elm.json,src/*.elm,tests/,scripts/,vendor/}` |
| Compiler | one tracked Elm **0.19.2** binary (`apps/vscode/elm/completion-authority/vendor/elm`); the new kernel's `build-elm.sh` exports it as `ELM_BIN` and still resolves through the shared `scripts/elm_toolchain.sh` (pinned 0.19.2, fail-closed on drift) |
| Build | `scripts/build-elm.sh` (same shape; emits bundle + `.sha256` sidecars) |
| Tests | `elm-explorations/test` + elm-test, same invocation contract |
| Worker/port bridge | `Platform.worker` with `inbound`/`outbound` JSON ports |
| Host loading | sandboxed namespace evaluation (`.call(namespace, namespace)`) so it never collides with `globalThis.Elm` |
| Packaging | `scripts/build_dogfood_vsix_lib.py::_ELM_KERNELS` → `runtime-assets/task-work-ledger.js`, pinned at activation in `extension.ts` |

**No second Elm compiler distribution, no alternative bridge framework, no
independent build system.** PCK/Kurchatov work was not touched.

### Two reconnaissance overclaims corrected (native knowledge update)

1. The absence of `verifyObjective` establishes that **verified recovery is
   unreachable through that authority**. `objective_rounds_exhausted_without_verification`
   is the outcome when execution actually reaches its round limit — not
   necessarily every possible terminal outcome.
2. R2's system-prompt rewriting establishes **prefix modification**. Actual
   cache displacement and attributable latency remain **unqualified** without
   correlated evidence.

## W1 — RED at the real runtime boundary

The predecessor behaviour was established from the reconnaissance's executable
fixtures and re-confirmed here (unchanged fixtures, 23 tests passing):

- `sdk/packages/agents/src/agent-runtime.bounded-objective-verification-amendment01.test.ts`
- `sdk/packages/agents/src/agent-runtime.bounded-objective-recovery02.test.ts`

D1/D2/D3/D4 hold as the reconnaissance recorded them: expiry clears the
objective, production has no host verification authority, read-only evidence is
classified as unproductive, and returning to the parent establishes no durable
structured obligation. **No historical objective text was manufactured.** The
new kernel-level discriminators are executable in
`apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm` and
`apps/vscode/src/sdk/__tests__/task-work-ledger.elm01.test.ts`.

## W2 — Elm Task Work Ledger kernel

`apps/vscode/elm/task-work-ledger/` — four modules, pure, no effect execution:

| Module | Responsibility |
|---|---|
| `src/Domain.elm` | frozen vocabulary, snapshot model, pure projections |
| `src/Transition.elm` | **the sole engineering-transition authority** (`apply`) |
| `src/Codec.elm` | inbound operation decoder, outbound model/effect/projection codec, strict snapshot decoder |
| `src/Main.elm` | `Platform.worker` + two ports; no logic |

Work states: `pending`, `in_progress`, `blocked`, `awaiting_verification`,
`verified`, `decomposed`, `withdrawn`.

**Execution-quantum expiry is a scheduling event.** `YieldQuantum` can only
leave an item `in_progress`, `blocked` or `pending`; it cannot reach `verified`,
`withdrawn` or `decomposed`, and it never fabricates a checkpoint or a next
action. Expiry of a dispositioned item is refused
(`quantum_expiry_as_completion`).

Operations: `initialize`, `restore_snapshot`, `propose_breakdown`,
`decompose_item`, `select_item`, `observe_progress`, `checkpoint_item`,
`yield_quantum`, `block_item`, `unblock_item`, `request_verification`,
`consume_verification`, `withdraw_item`, `suspend`, `resume`,
`evaluate_completion`, `cancel`.

Invariants are **enforced violations**, not comments: no silent deletion (there
is no delete operation; withdrawal needs a reason → `silent_deletion`), no
implicit scope expansion (`implicit_scope_expansion`), no duplicate active
execution, no cyclic/self dependency, no stale-revision mutation, no
verification from model assertion / command exit / structure
(`verification_not_from_host`), no verification without a request, no
completion because children exist (the `root` item stays outstanding), no
quantum-as-completion, and restore grants no execution authority (accepted only
into an uninitialized ledger, `suspended`, active execution cleared).

Effects are **predictions** emitted as JSON: `persist_snapshot`,
`yield_to_parent`, `authorize_parent_completion`, `hold_parent_completion`,
`refuse_transition`, `no_effect`.

## W3 — Persistence and restore

Carrier: `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts`.

The current session persistence contract persists `sessions.db`, `<id>.json`,
`<id>.messages.json`, `<id>.compaction.json` and offers no additive
engineering-state field; the frozen contract therefore permits the smallest
compatible task-local sidecar, which is what is used:

    <sessions-dir>/<sessionId>.work-ledger.json   (atomic: temp + fsync + rename)

Snapshot contents: session/task identity, `schemaVersion`, ledger revision,
parent authority (objective + completion condition), item identities/states,
dependencies, blockers, evidence references, checkpoints, next actions,
receipts, quantum and yield accounting.

Commit ordering (`coordinator.ts`):

    transition requested → candidate evaluated (Elm) → snapshot persisted
      → acknowledgement bound (session + task + revision + transitionId)
        → committed projection

A failure or mismatch returns `commit_failed` with the PREVIOUS committed model;
the candidate is never published and dependent work is never authorized. A
snapshot for another session, a malformed snapshot, or an unsupported schema
version fails closed for an initialized TWL task. Legacy tasks (TWL absent) are
untouched.

## W4 — Ordinary inference integration

- One stable, bounded operation surface (the 17 operations above); **no**
  dynamic per-item tool schema changes and **no** dedicated planner request.
- The model-facing surface is a bounded, derived suffix
  (`projection.ts`, ≤1200 chars) appended at a protocol-safe incremental
  boundary — `applyLedgerSuffix` cannot rewrite the prefix.
- The canonical ledger lives in durable state, never in the projection.
- The model can propose breakdown/checkpoint/next action/blocker/verification
  request; it cannot manufacture receipts, evidence authenticity, scope
  authorization, approval, persistence success or terminal acceptance.

## W5 — Recovery and productivity integration

- Quantum expiry → conserve item, preserve evidence references, persist the
  supplied checkpoint, retain the next action (or record that it is `null`),
  then `yield`/`continue`/`block`/`refine` under existing authority.
- `observe_progress` distinguishes **evidence-bearing** progress (new evidence
  references) from tool activity: activity with no new referencing evidence is
  `no_effect` and bumps no revision, so repeated identical inspection stays
  eligible for stagnation detection (REC-02 addressed at the smallest seam).
- REC-10 episode suppression, activation limits and task-level limits are not
  modified; no unbounded retries are introduced.
- Non-TWL behaviour is unchanged (TWL is opt-in; see W9).

## W6 — Production verification and completion authority

`apps/vscode/src/sdk/task-work-ledger/host-verification.ts` binds the host
authority to per-item verdicts. Supported contracts (machine-checkable,
evidence-bound): `artifact_exists`, `artifact_structure`,
`evidence_refs_resolve`. `semantic_claim` is answered **`unavailable`** — the
first three never establish semantic correctness. There is no structural
fallback.

The only path to `verified` is a `host_observation` receipt consumed by the
kernel against an item that requested verification, with a non-replayed receipt
identity. Parent completion consults committed state: any outstanding,
awaiting-verification or blocked item holds it; all-dispositioned but root not
host-verified holds it (`parent_completion_condition_unverified`); an explicitly
withdrawn root is a scope withdrawal, not completion.


## W7 — Compaction and resume conservation

- Work identities survive compaction: the snapshot is durable, versioned and
  revision-guarded; the compaction summary is NOT authoritative.
- The runtime's `runtimeBoundedObjective` message recogniser is not used to
  reconstruct state (it remains unreachable in the SDK seam, as the
  reconnaissance established).
- Restart restores the exact committed revision; a stale pre-restart update is
  refused by the kernel's revision guard (`stale_revision`).
- TWL functions with PCK disabled or failed: no PCK file, path or behaviour was
  modified.

## W8 — Executable qualification

### Elm-native (real transition kernel, elm-test)

    apps/vscode/elm/task-work-ledger/scripts/test-elm.sh
    → TEST RUN PASSED — 15 passed, 0 failed

T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T13, T14, T15, T18, T20.

### TypeScript (real compiled kernel through the real host bridge)

    apps/vscode: bun x vitest run src/sdk/__tests__/task-work-ledger.elm01.test.ts
    → 16 passed, 0 failed

Covers T1, T2, T8, T9, T11, T12, T15, T16, T17, T18, T19, T21, T22, plus the
adversarial negative (structure absent) and the `unavailable` semantic-claim
case and the kernel-absent negative control.

| Control | Where |
|---|---|
| T1 quantum expiry conserves work | Elm T1 + TS T1 |
| T2 yield/resume conservation | Elm T2 + TS T2/T8 |
| T3 decomposition ≠ parent satisfaction | Elm T3 |
| T4 missing prerequisites explicit | Elm T4 |
| T5 repeated stagnation not progress | Elm T5 |
| T6 evidence-bearing read-only progress | Elm T6 |
| T7 compaction/restore conservation | Elm T7 |
| T8 restart restores committed revision | Elm T8 + TS T2/T8 |
| T9 parent completion cannot discard work | Elm T9 + TS T9 |
| T10 cancellation/approval conserved | Elm T10 |
| T11 TWL-disabled path unchanged | TS T11 (session seam) |
| T12 no extra inference / mutual exclusion | TS T12 |
| T13 verification authority not weakened | Elm T13 + R2 fixtures (23 passed) |
| T14 stale revision rejected | Elm T14 |
| T15 cross-session rejected | Elm T15 + TS T15 |
| T16 persistence failure cannot publish | TS T16 |
| T17 delayed/duplicate ack cannot advance | TS T17 |
| T18 model claim ≠ host receipt | Elm T18 + TS T18 |
| T19 production host positive verification | TS T19 |
| T20 determinism (identical snapshots) | Elm T20 |
| T21 prefix unchanged at the wire boundary | TS T21 |
| T22 existing Elm build + host loading | `build-elm.sh` (4 modules, exit 0) + TS T22 |

### Gates run

| Gate | Result |
|---|---|
| `apps/vscode: bun run check-types` | exit 0, 0 errors |
| `bun x biome lint` on new files | clean |
| `bun x vitest` TWL suite | 16/16 |
| `elm-test` TWL suite | 15/15 |
| R2 verification/recovery fixtures | 23/23 |
| kernel smoke probe (`scripts/smoke-test.mjs`) | all PASS |

### Necessity / negative control

Reverting the kernel asset makes the bridge and the coordinator throw
`TWLKernelUnavailableError` (TS T22) — there is no TypeScript reducer that could
substitute for it, so the Elm integration is load-bearing rather than
decorative.

## W9 — Dogfood handoff

- **Opt-in:** `CLINEMM_TASK_WORK_LEDGER=1` (same composition as the existing
  experimental conventions). Off by default → legacy path byte-identical.
- **Mutual exclusion:** with TWL on, the predecessor R2 `boundedObjectivePolicy`
  key is absent for that activation (`allowsBoundedObjectiveRecovery()`), so the
  two recovery architectures cannot run together and no extra planning request
  is issued.
- **Operator projection:** active objective, verified/outstanding/blocked
  counts, current item, current checkpoint, suspension state, remaining
  mandatory work — derived from the committed ledger, no React state machine.
- **Launch procedure:** build the kernel (`scripts/build-elm.sh`), start the
  extension host with `CLINEMM_TASK_WORK_LEDGER=1`, open a task; the ledger
  sidecar appears at `<sessions-dir>/<sessionId>.work-ledger.json`. Live dogfood
  is an explicit successor observation, not claimed here.

## Explicit non-goals respected

No Leamas runtime dependency, no second FWL, no generalized workflow engine, no
new database or service, no event-sourcing framework, no autonomous multi-agent
scheduler, no TypeScript transition authority, no legacy focus-chain
resurrection, no PCK/Kurchatov modification, no unrelated Elmization, no Factory
infrastructure development, no history rewrite. No VSIX was built.

## Bounded limitations (stated, not hidden)

1. **Model-facing tool dispatch is not yet registered in the SDK tool surface.**
   The bounded operation schema and its validation exist and are exercised, but
   the SDK agent loop does not yet expose a `work_ledger` tool call; until it
   does, the ledger is driven by the host (session binding), not by tool calls
   from the model.
2. **The runtime's own expiry branch is not replaced in `@cline/sdk`.**
   For TWL-enabled sessions the R2 policy is not attached and the ledger owns
   quantum dispositions, but the SDK runtime code still contains its
   pre-existing branch (unreachable for a TWL activation, since the policy key
   is absent).
3. **Live dogfood not performed** (explicitly a successor observation).
4. **Semantic correctness is not machine-verifiable** and is reported as
   `unavailable` by construction.

→ Terminal disposition: **`PARTIAL_TWL_IMPLEMENTATION`** (limitations 1–2 are
mandatory-integration items W4/W5 that remain open; the kernel, persistence,
host verification and production binding are complete and executable).

