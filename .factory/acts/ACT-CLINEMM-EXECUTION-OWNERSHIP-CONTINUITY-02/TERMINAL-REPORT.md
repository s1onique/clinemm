# TERMINAL REPORT — ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02

## A. Disposition

**`EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`**

**Historical incident classification:**
**`ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN`**

Live qualification is outstanding and is **not** declared complete. The ACT does not
claim `EXECUTION_OWNERSHIP_CONTINUITY_LIVE_QUALIFIED`.

---

## B. Original failure

| Property | Value |
|---|---|
| Incident | `manual-incident-mx8rqf84-2-j172a0` |
| Archive SHA-256 | `5198416c91b415b8239c7831e7c858140d138969de3ff3310fffe04b464e24f2` |
| Task/session | `1796372076972_7x820` |
| Epoch | `6` |
| Incident source HEAD | `4f8faba0d50946927539e09d9aa124fef32233cf` |
| Runtime instance | `extension-host-14084-mx8mu4fu` |
| Running bundle SHA-256 | `f2480bbfbc9be17a9d40ce3f8e5c0f8a43a290b7fa89bce87ed0346c3b6c67a9` |
| Capture timestamp | `2026-12-04T09:15:39.028Z` |

**Recorded writer:** `session-event-turn-complete-resumable-straggler-preserve`
committed `streaming → awaiting_followup` at `2026-12-04T09:14:06.765Z`
(`previousSeq 44861 → committedSeq 93598`).

**Relevant live observations:** an asynchronous command returned a `running` receipt
with stable `jobId: cmd_mx8ri2t992qalugx` (`elapsedMs 15002`,
`deadlineRemainingMs 584998`); the command card displayed `Completed`; five repetitive
messages about checking the extension gate followed; the header selector reported
`selectedPhase: awaiting_followup` while `canonicalShadowPhase: completed` and
`publicationShadowBinding: UNBOUND`.

**Original evidence gaps:** host-ownership diagnostics were disabled; background-job
liveness selected 0 of 256 records; model behavior 0 of 4358; the manifest lacks
resolved session/epoch/barrier/coordinator identities. The missing observation that
would settle causality is the incident job's `ownerSessionId` at the commit instant.

---

## C. Causal result

**Proven defect.** At the `done`-without-committed-terminal-response boundary, the
LHOWA01 predicate collapses an **unknown** job-owner identity into **"no running job"**
(`?? false`, `sdk-session-event-coordinator.ts:5959`). The collapse licenses
`awaiting_followup` even though the authoritative `CommandJobManager.active` map still
holds a `state === "running"` job. The boundary relinquished execution ownership on
*missing evidence of a running owner* rather than on *evidence of no running work*.

The violated invariant is stated by the same file for the same kind of authority:
`reevaluateDeferredContinuation` fails **closed** on an unknown owner for containment
failures ("OWNER-SCOPE FAIL-CLOSED … RETAINED"), while Site B failed **open** on the
same unknown owner.

**Actual production seam.** `CommandJobManager.start()` (`:2582` admission,
`:2566` `ownerSessionId: context?.sessionId`) → `hasRunningBackgroundJobForOwner`
(`:3860-3870`, true only for an exact owner match) → coordinator `done` handler
Site B (`:5940-6118`) → `TurnStateTracker.setWithWriter`.

**Why it caused the reproduced failure.** With `job.ownerSessionId === undefined`, the
owner-match predicate at `:3865` is unsatisfiable and the degenerate argument is
rejected at `:3861-3863`, so `ownerStillRunning` is structurally `false`; the remaining
terms were false, so `outstandingAutonomousWork` was `false` and the writer committed.

**Necessity / discriminating evidence.** Four witnesses differing **only** in the
stamped owner identity: this-session owner ⇒ retained (0 commits); unknown owner ⇒
committed (RED); different-known-session owner ⇒ committed; no job ⇒ committed. Only the
unknown-owner world is unjustified. Ablation at the test boundary: invert only the owner
identity ⇒ defect disappears; restore ⇒ defect returns. H1–H8 all excluded with
discriminating evidence (see `W2-CAUSAL-DISCRIMINATION.md`).

**Original historical causality: NOT ESTABLISHED.** Mechanism is consistent with every
checkable incident point (same writer id, same `previousPhase: "streaming"`, same async
running-receipt shape, same unfinished obligation, and a BOCOR capture that exists
precisely to classify OC1/OC2/OC3), but the incident cannot distinguish which producer
condition (absent `AgentToolContext.sessionId` / identity drift / unwired guard) occurred.

---

## D. Production delta

**Changed source files (1):**

| File | Change |
|---|---|
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `+49 / −1`. One added predicate term plus its docblock; the BOCOR capture reuses the single snapshot |

**Changed authority.** The LHOWA01 `outstandingAutonomousWork` predicate at the
`done`-without-committed-terminal-response boundary now includes
`unattributableRunningJob` — a fail-closed term over the already-wired
`getActiveJobOwnershipSnapshot`:

```ts
const activeJobOwnershipSnapshot = this.options.getActiveJobOwnershipSnapshot?.() ?? []
const unattributableRunningJob = activeJobOwnershipSnapshot.some(
    (job) => job.state === "running" && job.ownerSessionId == null,
)
```

**Preserved authorities (unchanged):** Site A
`reevaluateDeferredContinuation`; the completion barrier /
`reevaluateDeferredCompletionBarrier`; the cancel-fence
(`getTurnPhaseWriterId` / `bcbHoldResumablePublished`); the error branch; the
completion-marker gates; `deferredContinuation` dedup and epoch/task/session
invalidation; background-notify wake authority; cancellation, approval, timeout and
containment semantics; TWL allocation/quantum policy (never consulted by the repair).

**Explicit non-goals:** no UI suppression of `awaiting_followup`; no "Running" shown
without an owner; no forced provider request; no suppression merely because TWL has
outstanding items; no new retry/poll/continuation loop; no timeout increase; no second
decision-maker or ownership registry; no new wire/protocol/public API; no change to
Site A, cancellation, approval, epochs or TWL.

**Temporary diagnostic status: none.** No temporary instrumentation was added, so none
required removal. The repair in fact *reduces* observation calls from two to one per
decision by reusing `activeJobOwnershipSnapshot` for the BOCOR record.

---

## E. Executable evidence

| Gate | Command / receipt | Result | Classification |
|---|---|---|---|
| RED (W1) | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts` on unmodified source | **1 failed \| 3 passed** — `EOC02-RED-OC1`: expected `'awaiting_followup'` not to be `'awaiting_followup'` | `SYNTHETIC_REAL` |
| GREEN (W3) | same command, repair applied | **4 passed (4)** | `SYNTHETIC_REAL` |
| GREEN re-confirm | same, after stash round-trip | **4 passed (4)** | `SYNTHETIC_REAL` |
| Conservation C01/C05/C12 | included in the 4 | pass before **and** after repair | `SYNTHETIC_REAL` |
| Predecessor characterization | `bcafg01` + `btcont01` | pass unchanged | `SYNTHETIC_REAL` |
| Adversarial baseline | focused batch with vs without repair | **39 failed \| 168 passed (207)** vs **39 failed \| 164 passed (203)** — identical failure set, **+4 = new witnesses**; ACT-owned failures **0** | `SYNTHETIC_REAL` |
| Typecheck | `bun x tsc --noEmit` (direct, true exit to file) | **`TSC_EXIT=0`**, log 0 bytes | `REAL` |
| Build | `bun esbuild.mjs --production` | **`BUILD_EXIT=0`** | `REAL` |
| Repository conservation | `git status --short`, `git diff --stat` | 1 modified file (+49/−1) + 2 untracked; no generated dirt | `REAL` |
| Stash conservation | `git stash list` | empty (both baseline stashes popped) | `REAL` |
| Ledger | `leamas ledger validate` | **`ledger validation PASSED`** | `REAL` |
| Live (in-extension) | — | `NOT_EXECUTED` | `NOT_EXECUTED` |
| Natural-model dogfood | — | `NOT_EXECUTED` | `NOT_EXECUTED` |

**Methodology correction recorded:** an earlier typecheck invocation piped through
`tail` produced a meaningless `exit 0` (tail's status). It was **not** accepted; the
gate above is the direct run with a captured compiler exit code.

---

## F. Live qualification

**State: `NOT_EXECUTED`.**

| Item | Value |
|---|---|
| Tested runtime identity | none — no live run |
| Provider/model route | none — no live run |
| Actual workload | none |
| Exercised ownership boundary | **not exercised live** |
| Job and continuation evidence | none |
| Final outcome | n/a |

Not performed because driving the deterministic witness inside a live extension host
would require a new test-runner platform (forbidden by this ACT), and no
natural-model dogfood session was available in this environment. Nothing is invented
or substituted: source qualification is **not** live qualification.

**Outstanding live witness (the decisive observation):** a provider turn ending while a
background job is still running must not commit `awaiting_followup`.

**Operator procedure:** install `apps/vscode/dist/extension.js` (v`4.1.26`, SHA-256
`85180558f4089d809df6d9e9d61550e2613b8c2090d545a46be73b3d71bd6dc5`); start a bounded
autonomous task whose first step is `sleep 20; printf '%s\n' eoc02-live-witness`; let
the turn end without `attempt_completion`; confirm the phase does **not** become
`awaiting_followup` while the command card still shows the job running with a Cancel
affordance; let the job terminate; confirm the agent consumes the terminal result,
continues, and can still reach `completed`; capture task/session/epoch, `jobId`,
running receipt, settlement, continuation decision, ownership transitions and final
phase.

---

## G. Exact-head identity

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| `SUBJECT_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` (repair is an uncommitted working-tree delta on top) |
| `DOGFOOD_SOURCE_HEAD` | not applicable — no dogfood run |
| Final HEAD | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` (no commit created by this ACT) |
| Artifact version | `4.1.26` |
| Artifact path | `apps/vscode/dist/extension.js` |
| Artifact bytes | `27080621` |
| Artifact SHA-256 | `85180558f4089d809df6d9e9d61550e2613b8c2090d545a46be73b3d71bd6dc5` |
| Installed/running identity | not verified — no install or run performed |

**No future commit hash is predicted.** Because the terminal documentation lives in the
working tree and no commit was created, the packaged source HEAD and the final
documentary HEAD are both `b0a59c771…`. The artifact was **not** built from a later
commit.

**Provenance limitation, disclosed:** `dist/extension.js.map` is stale (Dec 3, predating
this ACT, 0 occurrences of `unattributableRunningJob`), so byte-level sourcemap proof of
repair inclusion is unavailable. Established instead: repaired-source SHA-256
`0edc722e…bc07`, build exit 0 on the repaired tree, and a `+7817`-byte bundle delta
consistent with `+49/−1` source lines.

---

## H. Conservation

| Item | Status |
|---|---|
| Working-tree status | **OK** — exactly 1 modified tracked file (`sdk-session-event-coordinator.ts`, `+49/−1`) + 2 untracked (ACT directory, new witness file). No unexpected tracked dirt ⇒ no `HALT_REPOSITORY_AUTHORITY` |
| Protected stashes | **OK** — both baseline stashes popped; `git stash list` empty |
| Protected worktrees | **OK** — `.worktrees/act-pr-p0-01` @ `3bbe576d2` (unrelated branch) untouched |
| Predecessor evidence conservation | **OK** — no predecessor ACT document, evidence file or generated ledger projection was modified or deleted; `.factory/acts/` used as the canonical directory and no parallel Factory directory created |
| Ledger validation | **`PASSED`** (`leamas ledger validate`) |
| Outstanding obligations | Only the live qualification of the repaired boundary (see I) |
| Remaining findings | **P1**: OC3 fail-open — a host wiring *neither* `hasRunningBackgroundJobForOwner` nor `getActiveJobOwnershipSnapshot` (Hub/Remote omit both by design) still cannot distinguish unknown-owner from no-work. **P2**: `ACAS01.2` pre-existing drift-pin failure; 39 pre-existing harness-incompleteness failures; historical causality `CONSISTENT_BUT_UNPROVEN` |

Non-blocking residue, deliberately not treated as halts: the stale `dist/extension.js.map`,
and the pre-existing test failures proven at baseline.

---

## I. Outstanding actions

1. **Live qualification of the repaired boundary** — execute the operator procedure in
   §F and capture the flight recorder. Until then the ACT remains
   `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`; it must **not** be
   reported as `LIVE_QUALIFIED`.
2. **Commit the repair** (if the maintainer intends it as the packaged subject) — this
   ACT created no commit and did not push.
3. **P1 follow-up (optional, separate authority):** decide whether an unavailable
   ownership authority should fail closed, which would supersede the frozen
   `BCAFG01-BYPASS` expectation.
4. **Provenance follow-up (optional):** regenerate `dist/extension.js.map` so future
   artifact→source proof is available.

Nothing above is declared done.

---

## Evidence artifact index

| Artifact | Purpose |
|---|---|
| `W0-PRODUCTION-RECON.md` | seam localization + ownership map |
| `W1-RED-RECEIPT.md` | executed RED (exit 1) with production call chain |
| `W2-CAUSAL-DISCRIMINATION.md` | mechanism, ablation, H1–H8 exclusions, repair boundary |
| `W3-REPAIR-RECEIPT.md` | the change, RED→GREEN, predecessor conservation |
| `W4-CONSERVATION-RECEIPT.md` | conservation matrix, adversarial baseline, gates |
| `W5-ARTIFACT-RECEIPT.md` | exact-head artifact identity, live qualification status |
| `TERMINAL-REPORT.md` | this document |


