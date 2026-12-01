# ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `df156c48dc19121625994670132bdb68d0974fc3`

TERMINAL DISPOSITION: **`PASS_FAILED_VERIFICATION_OWNERSHIP_RECOVERY_REPAIRED`**

## Question

Can consuming an unsuccessful host-verification receipt leave TWL permanently
without an execution owner while ordinary engineering execution continues?

**Yes — reproduced, causally isolated and repaired.** The kernel transition is
correct; two independent pieces of *host* transient bookkeeping in
`apps/vscode/src/sdk/task-work-ledger/session-host.ts` measured the bounded
continuation window against quantities that do not survive the runtime's own run
boundary, and the round identity used to charge execution was not scoped to the
run either.

## What the historical session recorded (frozen evidence, operator-supplied)

At revision 15: `phase0.state = in_progress`, `phase0.assuranceRequirement =
host_verification`, `activeItemId = null`, `pendingRequestRevision = null`, six
charged rounds, two `unverified` receipts (receipt revisions 11 and 15), last
transition `consume_verification`. At revision 25: still `activeItemId = null`,
total charged rounds still six, twelve child obligations unresolved, thirty
evidence references, and twelve more committed revisions of ordinary engineering.

**Limitation, stated explicitly:** the durable snapshots and the UI observations
for LIVE_SESSION `1796084199002_v17t8` / RUN_ID `run_9D7JDtCI` are **not**
available in this checkout, and they are not atomically correlated with one
another. Their request-time state cannot be reconstructed here. They are retained
as operator evidence establishing the *observed divergence*, not its mechanism.
Every causal claim below is made from a reproduction in this repository, not from
the historical snapshots.

## The Elm kernel is NOT defective

`apps/vscode/elm/task-work-ledger/src/Transition.elm` `consumeVerification`
already does exactly the right thing for an unsuccessful receipt:

```
VerdictUnverified  -> InProgress
VerdictUnavailable -> AwaitingVerification
```

and `pendingRequestRevision` is cleared for both. `requestVerification` clears the
active slot by contract ("the item is now waiting for the host, not being
executed"). So after a failed verification the item is `in_progress`, has no

## First failing production boundary

`ensureInitialSchedulingOwner` (session-host.ts) is the host's only
ownership-recovery mechanism. Its bounded grace was written as

```ts
if (iteration - since < grace) return
```

where `since` was a stored `turn-started` ordinal. That comparison is between two
**different runs**: `AgentRuntime.execute()` resets `state.iteration = 0` at the
start of every run (`sdk/packages/agents/src/agent-runtime.ts`), while the
scheduling bookkeeping is keyed by **session**. A boundary first observed at
ordinal 4 of an earlier run therefore needs a *later* run to reach ordinal 7 of
its own before the grace can elapse. A session issuing ordinary requests of three
or four turns each — precisely the observed dogfood shape — **never** recovers an
owner, and it charges no round because `activeItemId` is `null`.

That is the exact recorded signature: six charged rounds, then `activeItemId =
null` for ever while the ledger keeps accumulating engineering commits.

### Second layer (same family) — sticky attempt flag

`continuationAttempted` was cleared only when ownership was observed **at a turn
boundary**. A host continuation commits *inside* the turn, and the same turn's
model tool call can release the quantum again by contract
(`request_verification` clears the active slot). That leaves
`continuationAttempted` set for the rest of the session, and every later boundary
is silently denied its one permitted continuation. A **correct** model action
therefore produced permanent ownerlessness.

### Third layer — round accounting did not survive the run boundary either

`roundIdentity` was `${sessionId}:rev${baseline}:turn:${iteration}`. The
activation baseline only advances when a round is charged, so within one
activation every run shared it — and the second run's `turn:1` collided with the
first run's `turn:1`. The kernel, correctly for a replay, refused to charge it
(`NoEffect` → `quantumAdvanced: false`). **Accounting therefore stopped after the
first run of an activation**: ownership could recover and still never be charged.
This is the "ownership resumes without accounting" branch of the RED definition.

## Correction (bounded, three orderings — no new machinery)

| Surface | Change |
|---|---|
| continuation grace | `ownerlessSince: number \| null` → `ownerlessTurns: number`, a COUNT of ordinary turns observed with the boundary open. Run-independent, so the documented grace ("3 ordinary turns from the moment the boundary was observed") actually elapses. |
| boundary close | extracted `observeCommittedOwnership()` and also called it with the **same-turn** committed ownership in `feedTaskWorkLedgerRuntimeRound`, so ownership established and released within one turn closes its boundary. |
| round identity | `feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId?)`; `roundIdentity` adds the runtime's own `runId` when supplied. `canonical-event-subscription` passes `event.snapshot?.runId`. Without a runId the identity is byte-identical to the previous format. |

Reused verbatim: the compiled Elm kernel and every transition, `select_item`,
`selectContinuationTarget`, `TWL_SCHEDULING_GRACE_TURNS = 3`, the quantum limit,
the one-attempt-per-boundary rule, the scheduling-notice contract, the
active-objective projection, the completion gate, the sidecar snapshot store.

Not done — as required: no second scheduler, no second reducer, no new lifecycle
state, no progress-sensitive scheduling, no quantum-limit change, no automatic
attestation, no obligation withdrawal, no forced sibling selection, no swallowed
verification failure, no provider-request-as-round equivalence, no revision
meaning change, no assurance relaxation, no filesystem-authority broadening, no
extra model invocations, no prompt text as a substitute for recovery.

pending request, is a legitimate continuation candidate, and the obligation is
conserved. **No Elm file was modified by this ACT.**


## Evidence

All under `.factory/evidence/ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01/`.

| File | Content |
|---|---|
| `01-entry-head.txt` | ENTRY_HEAD, branch, tracked state, authority mode, ledger validation |
| `02-rec06-state.txt` | REC-06 lifecycle / acceptance at entry |
| `03-w2-w5-green-discriminator.txt` | 10/10 GREEN discriminator (W2, W3 A–G, W5) |
| `04-twlsuites-green.txt` | 236/236 TWL suites |
| `05-ablation-red-causal-correction-reverted.txt` | ablation: exactly 3 discrimination tests RED, 7 controls pass |
| `06-ablation-green-correction-restored.txt` | correction restored: 10/10 GREEN |
| `07-connected-bridge-witnesses.txt` | 9/9 connected bridge witnesses (real host seams) |
| `08-typecheck.txt` | `check-types` exit 0 |
| `09-bridge-typecheck-baseline.txt` | bridge typecheck WITH correction |
| `09b-bridge-typecheck-at-entry-head.txt` | bridge typecheck AT ENTRY_HEAD — identical diagnostic set |
| `10-lint.txt`, `11-format.txt` | touched-file lint and format clean |
| `12-source-identity.txt` | changed-file diffstat + sha256; kernel untouched |

## Gates executed vs skipped

Executed: the new discriminator; TWL scheduling-authority, engineering-intent,
verification-admissibility, active-objective and completion suites; connected
bridge witnesses; typecheck including the bridge typecheck wrapper; touched-file
lint and format; `leamas ledger validate`; board projection drift check.

Skipped, with reason: **native Elm tests** — the kernel was not changed, so no Elm
gate applies. **VSIX packaging** — forbidden by the ACT.

## Pre-existing failure, separated

`bun run check-types:c2-4-c-bridge` exits 1 on the single diagnostic
`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts:730:21` (TS2352).
It is **identical at ENTRY_HEAD with the correction stashed** — the diagnostic set
is byte-identical before and after this ACT. It is a pre-existing regression from
an earlier ACT in a file this ACT did not touch; the baseline was deliberately
**not** refreshed, so it stays visible instead of being masked.

## Conservation

The original `unverified` receipt is retained; the later `verified` receipt is an
additional distinct receipt; no settlement substitution or duplication; no
duplicate round charge (all charged identities pairwise unique); no fabricated
charges for the historical ownerless turns; no retroactive attribution; no
cross-session leakage; resumed accounting on the recovered quantum; the
active-objective instruction reflects the actual committed owner; TWL-disabled
behaviour untouched (no binding ⇒ `null` before any of this code runs); terminal,
suspended and blocked ledgers are never scheduled.

## Interpretation limits

A charged round identifies execution ownership; it does not prove that the model's
semantic actions matched the owned objective. Ownerless grace rounds keep their
existing accounting semantics. **No live-model adherence claim is made.** This is
`SYNTHETIC_REAL / REAL_PRODUCTION_SEAM`, not installed-extension LIVE
qualification. REC-06 acceptance remains **pending**.
