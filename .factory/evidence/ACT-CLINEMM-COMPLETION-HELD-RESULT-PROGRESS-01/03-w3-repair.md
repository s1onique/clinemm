# CHRP-01 — W3 conditional repair

**Item:** `chrp01-w3-repair`
**Repair:** `apps/vscode/src/sdk/background-notify-coordinator.ts` (+79 / −1)
**Witness:** `apps/vscode/src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts`

## The repair (smallest, at the authoritative boundary)

The authoritative boundary for obligation settlement is
`BackgroundNotifyCoordinator.resolveObligation` — the method the canonical
observation consumer (`command_status` Path B) calls. The repair is one
bounded block inside it, plus one read-only helper.

1. **New read-only helper** `heldTerminalResultsHasJob(jobId)` — reports
   whether a terminal notification for `jobId` is PARKED in the held queue.
   It never mutates and never inspects a sibling's identity.
2. **In `resolveObligation`**, after the existing live-marker settlement
   block: when there is NO live marker, and the jobId has BOTH a reserved
   marker AND a parked held notification, and the reserved marker's
   launch-time owner triple matches the caller, the repair calls the
   coordinator's EXISTING single authoritative settlement path
   `settleObligationCredit(jobId)` and records the wake authority as
   settled. The return decision now reports `resolved` for that case.

Nothing else changed. No new subsystem, no new ledger, no new policy.

### Why the two guards make it safe

- **Parked-only gate.** The repair fires only when the jobId is actually
  PARKED in the held queue. During Path A's in-flight decision window the
  held queue has no entry for the jobId yet, so the repair cannot settle an
  obligation whose terminal verdict is still being decided (no race with
  the effect interpreter's held-queue push).
- **Owner-isolation gate.** The reserved marker's launch-time owner triple
  must equal the caller's — the same identity semantics as the pre-existing
  live-marker guard. A foreign owner still gets `no_marker`.

### Constraints honoured

| Constraint | How it is honoured |
| --- | --- |
| No unconditional completion release | The repair settles ONLY the OBSERVED jobId. The barrier still holds while ANY owned unconsumed terminal result remains, and while the owner has a running job (witness D). |
| No blind automatic continuation loop | No continuation, scheduler, dedupe, or Elm policy code was touched. The continuation behaviour is unchanged. |
| No change to TWL completion policy / model reasoning policy | The diff is confined to `BackgroundNotifyCoordinator.resolveObligation` + one private helper. |
| Conserve result ownership and delivery semantics | The owner guard uses the launch-time identity; the wake-authority bookkeeping mirrors the existing live-marker branch; the wake discard arbitration below is untouched. |
| Conserve legitimate completion holds | Witness D proves a genuinely running owner still holds the barrier after the parked result is observed. |

## Necessity demonstration

The repair was stashed (`git stash push -- apps/vscode/src/sdk/background-notify-coordinator.ts`)
and the same witness suite was re-run:

| Build | Result |
| --- | --- |
| WITHOUT the repair | `5 failed | 2 passed (7)` — CHRP-01-B, D, E, F, G all RED |
| WITH the repair | `7 passed (7)` |

The mechanism is therefore NECESSARY for the observed behaviour, and the
witnesses are not vacuously GREEN. (CHRP-01-A and CHRP-01-C pass in both
builds: A is the GREEN control, C is the discriminator probe whose
assertions are about observations, not about repaired behaviour.)


## Conservation matrix (all seven witnesses, one suite)

| Witness | What it proves | Result |
| --- | --- | --- |
| CHRP-01-A | GREEN control: an owned unconsumed result in the NON-NOTIFY observation ledger IS drained by the canonical observation and attempt #2 commits. The repair does not change this path. | PASS |
| CHRP-01-B | **GREEN through the original witness**: the parked owned result, barrier held, continuation DELIVERED, canonical observation executed, the SAME jobId is released from the held ledger, count → 0, attempt #2 COMMITS. | PASS |
| CHRP-01-C | The W2 discriminator probe still holds: the obligation occupies the reserved-marker/held-notification/receipt class, and the release happens through the single authoritative settlement path. | PASS |
| CHRP-01-D | **Genuinely running owner**: with a live owned job, the parked result IS observed and released (count drops by exactly one) but the completion is STILL HELD by the running-owner conjunct; once the owner has no running job the completion commits. A legitimate hold is conserved. | PASS |
| CHRP-01-E | **Same-cardinality replacement**: after the original result is released, a NEW terminal result is parked. The held set has the SAME cardinality (one) but a DIFFERENT identity, and the replacement still holds the barrier and receives its own continuation. Identity — not count — governs. | PASS |
| CHRP-01-F | **Duplicate delivery**: the second observation of the SAME jobId is a no-op — count stays 0, held set stays empty, and no spurious second continuation is enqueued. | PASS |
| CHRP-01-G | **Stale marker**: observing an ALREADY-SETTLED jobId does not release a live sibling obligation — the sibling's identity is still in the held set and the count is unchanged. | PASS |

## Regression evidence (no regressions introduced)

Every suite below was run twice — once WITH the repair and once with the
repair stashed — and the counts are IDENTICAL, so no existing contract was
broken by the change:

| Suite set | With repair | Without repair (stashed) | Verdict |
| --- | --- | --- | --- |
| BCB01 + BCB01-C2/C3/C4 + PCCA01 + BCCA (6 files) | `7 failed / 27 passed (34)` | `7 failed / 27 passed (34)` | identical — pre-existing failures only |
| HTEC01 + observation-capacity-discriminators + BCNT01 + BCCOC01 + CCHSP01/02/03/04 (8 files) | `11 failed / 80 passed (91)` | `11 failed / 80 passed (91)` | identical — pre-existing failures only |

The pre-existing failures are an ENVIRONMENT artifact of this sandbox, not a
code defect: the failing assertions are all
`SyntaxError: JSON Parse error: Unexpected identifier "Command"` produced by
`run_commands` returning `[Command exited with code 1]` — the host shell
cannot spawn a background child under the vitest worker here. The CHRP-01
harness avoids that artifact by driving the same production seam through the
established `CommandJobManager.spawnFactory` test seam.

Typecheck: `bun run check-types` (protos + `tsc --noEmit` + compat
project + webview-ui `tsc --noEmit`) — **exit code 0**.

## Scope

The diff is confined to `apps/vscode/src/sdk/background-notify-coordinator.ts`
(+79 / −1) and the new witness suite. Packaging remains operator-owned; no
artifact was built or published by this ACT.
