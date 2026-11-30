# ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01

PRIMARY_ITEM: EPIC-CLINEMM-IECR/REC-06
ENTRY_HEAD: 76ac6523fefc902a31fb659995c6e58a9e6850dd (matches REVIEWED_HEAD)
AUTHORITY: LEDGER_AUTHORITATIVE
DOGFOOD ACTIVATION: remains unauthorized (not performed)

TERMINAL DISPOSITION: TWL_RUNTIME_SCHEDULING_AUTHORITY_ESTABLISHED

## What this ACT established

Quantum expiry is a PRODUCTIVE SCHEDULING BOUNDARY, not abandonment of
unfinished engineering work. The committed Elm `yield_to_parent` effect is now
CONSUMED by the actual runtime at its next ordinary model turn, and the runtime
continues productive engineering work from the conserved outstanding scope.

Preserved, unchanged: Elm transition authority; stateless committed-snapshot
evaluation; the existing coordinator and sidecar; the single model-callable
`task_work_ledger` tool; the established runtime completion seam; exact-candidate
reconciliation; conservative foreign-lock refusal; all admissible predecessor
witnesses. No new workflow engine, planning service, persistence subsystem or
generalized scheduling framework was introduced.

## W1 — bounded completion-authority correction

W1.A INCUMBENT CONSTRAINT COMPOSITION (defect reproduced through the REAL
runtime, then corrected at the existing decision seam):
the runtime consulted the asynchronous TWL `completionGate` even while an
incumbent constraint (required completion tool / `completionGuard`) already
refused success. Because `evaluateCompletion()` is state-mutating (it can durably
commit `authorize_parent_completion`), a durable terminal success could be
recorded while the runtime refused it. Fixed by ordering: incumbent constraints
first; the gate only while nothing incumbent refuses. Both
`requireCompletionTool` and `completionGuard` are covered.

W1.B ATTACHMENT AND SUCCESS-PATH AUTHORITY:
(a) absence of an in-memory binding no longer substitutes for positive evidence
that TWL is disabled — the attachment seam's own decision is recorded and the
gate holds when the ledger is REQUIRED but not attached (or still being
attached); (b) the TERMINAL TOOL success path (`submit_and_exit` when enabled)
previously finished the run without ever consulting the gate — now it consults
the same gate and holds the terminal disposition while conserving the already
dispatched tool result.

## W2 — the actual scheduling boundary (recovered)

A chargeable round is one `turn-started` iteration: emitted once per logical
model round, before dispatch. Provider retries, auxiliary PCK/compaction
inference and tool execution are NOT rounds. The smallest existing seam where a
committed effect can influence the next productive action is the host
`beforeModel` hook (the same sanctioned request-shaping seam the adjudication
contract uses). The current turn's charge is awaited there, so accounting is
exact rather than racy, and the notice is one appended user-role message: the
stable system prompt and tool schema are untouched.

## W3/W4/W6 — RED discriminator and primary witness

The RED discriminator reproduces the defect with the consumer absent: the
durable ledger commits the boundary (`activeItemId === null`, item
`in_progress`), the runtime keeps dispatching item-scoped proposals, no request
ever carries the scheduling effect, and the run cannot reach a truthful
completion. With the consumer installed, the same fixture completes: one
consumed notice, TWO committed selections of the same item (it crossed the
boundary and received another quantum), a held inappropriate completion, then an
authorized one, `status === "completed"`, and the durable sidecar agreeing at the
same revision.

Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).

## W5 — exact quantum accounting

Six controls: the eighth round reaches the boundary; the same round identity is
never charged twice (`quantumAdvanced === false`); a round cannot be charged to
another item; a stale effect cannot change current ownership; failed persistence
publishes no transition; TWL-disabled sessions keep incumbent semantics.

## W7 — semantic completion reachability

SEMANTIC_COMPLETION_AUTHORITY_UNAVAILABLE (recorded, bounded obligation
preserved). A semantic root condition yields an `unavailable` verdict and stays

## Qualification (W8)

| Gate | Result |
| --- | --- |
| TWL suites (6 files) | 69 passed (59 predecessor + 10 new) |
| Completion-authority composition | 4 passed |
| Core completion-policy wiring (3 files) | 135 passed |
| apps/vscode typecheck (`tsc --noEmit`) | exit 0, no diagnostics |
| sdk/packages/agents typecheck | exit 0, no diagnostics |
| Touched-file lint + format | clean |
| agents suite baseline | HEAD 46F/705P → this ACT 43F/708P (no regression; 3 fewer failures) |
| `cline-session-factory.test.ts` baseline | HEAD 46F/46P → this ACT 46F/46P (identical) |
| Elm-native tests | NOT_EXECUTED (previously established missing prerequisite) |

Receipts: `01-twl-suites.txt`, `02-typecheck.txt`, `03-lint.txt`,
`04-regression-baseline.txt`, `05-source-identity.txt`,
`06-completion-authority-composition.txt`,
`07-primary-scheduling-witness.txt`, `08-semantic-completion-authority.txt`.

## Retained successor work (not discharged here)

production resume and lifecycle; actual compaction and task-contract projection;
unresolved semantic completion authority; exact-head packaging; ordinary live
dogfood (unauthorized); measured provider-cache displacement; model
effectiveness. REC-02/05/06/09/10 acceptance remains pending.

## Files

Modified:
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (attachment authority,
  scheduling notice, exact in-flight charge, honest `quantumAdvanced`)
- `apps/vscode/src/sdk/cline-session-factory.ts` (consume the committed effect at
  the next ordinary model turn via the existing `beforeModel` seam)
- `sdk/packages/agents/src/agent-runtime.ts` (incumbent-first composition;
  terminal-tool success path consults the same gate)

Added:
- `apps/vscode/src/sdk/__tests__/task-work-ledger.runtime-scheduling-authority.test.ts`
- `sdk/packages/agents/src/agent-runtime.completion-authority-composition.test.ts`

`awaiting_verification`; the only incumbent route is operator scope withdrawal,
which is neither verification nor a legitimate mandatory path to ordinary
completion. No verifier was designed, no predicate weakened, no operator
authorization manufactured. See `08-semantic-completion-authority.txt`.
