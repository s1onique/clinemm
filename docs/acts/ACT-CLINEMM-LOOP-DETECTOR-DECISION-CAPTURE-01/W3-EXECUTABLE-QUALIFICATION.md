# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — W3 Executable Qualification

**Purpose.** Executable evidence that the LDC-01 capture reports the reason the
production boundary ACTUALLY reached.

**The predicate under investigation is NOT substituted.** The witnesses drive
the REAL production predicate
(`apps/vscode/src/sdk/observation-eligibility.ts` →
`CommandJobManager`), the REAL `SessionRuntime` orchestrator (real
`LoopDetectionTracker`, real adjudication boundary, real abort writer) and the
REAL `CommandJobManager` with real subprocesses. The only test-owned seam is
the model transport.

---

## 1. The witness

`apps/vscode/src/sdk/__tests__/loop-decision-capture.ldc01.c24-c-bridge.test.ts`
— 12 witnesses, registered in `vitest.config.c2-4-c-bridge.ts`, included in
`tsconfig.c2-4-c-bridge.json` and excluded from the base `tsconfig.json`
(exactly the pattern the pre-existing AOL-01 connected witness uses, because
the `@cline-internal/core/...` alias resolves under the bridge project only).

## 2. The eight required minimum witnesses

| # | Required witness | Result | Reason asserted |
|---|---|---|---|
| 1 | Authorized owned running job | **PASS** | `authorized_bounded_observation`; **no escalation** even past `hardThreshold`; the real job id, `jobState: "running"` and `operationClass: "observation"` are carried |
| 2 | Terminal or unknown target | **PASS** | `unknown_or_stale_target` (see the source-derived refinement in §3) |
| 3 | Foreign owner | **PASS** | `owner_mismatch` for a job owned by another session; `absent_caller_identity` when the predicate has no session identity |
| 4 | Ordinary repeated action | **PASS** | `non_observation_operation`; `operationClass: "other"` |
| 5 | Multi-job / all-outstanding path | **PASS** | `invalid_observation_arguments` with `requestMode: "all_outstanding"`; plus a malformed-input case with the same reason |
| 6 | Hard escalation correlated to the responsible decision | **PASS** | the real `abortOrigin: "loop_detector_escalation"`, the `hard` verdict class, the tool name on every record, and the decision naming the SAME reason; plus `authority_predicate_absent` |
| 7 | Disabled instrumentation preserves incumbent behavior | **PASS** | with the capture off, **no** decision record is produced at all and the incumbent escalation occurs identically |
| 8 | Privacy and bounded retention | **PASS** | only the nine privacy-safe keys are present; no command content; every captured string is ≤ 64 characters |

## 3. A SOURCE-DERIVED REFINEMENT OF WITNESS 2

The authority has two distinct "not observable" branches: C2
(`unknown_or_stale_target`) and C3 (`terminal_target`). The REAL manager
assigns the terminal lifecycle state **inside** `finalize()`
(`command-job-manager.ts:3235`, `job.state = terminalState`) and removes the
job from the authoritative active map **in the same call**
(`:3332`, `this.active.delete(job.id)`).

Therefore, when the adjudication boundary observes a terminalized job, the job
is **no longer in the active map**, and the authority reaches **C2**, not C3.
Branch C3 is reachable only in the narrow window inside `finalize()`, between
the state assignment and the active-map deletion.

The witness consequently asserts the reason the production authority **actually
produces** (`unknown_or_stale_target`) and **records** the distinction rather
than asserting a branch the manager cannot reach from the adjudication
boundary. This is a qualification of the *witness*, not of the production
reason vocabulary: `terminal_target` remains a real source-supported token.

## 4. A REAL REGRESSION FOUND AND FIXED DURING W3

The first W2 implementation widened `isAuthorizedBoundedObservation` to return
a **decision object** instead of a bare boolean. That broke the pre-existing
AOL-01 connected witness (12 failures), because it asserts the bare boolean:

```
AssertionError: expected { eligible: true, …(4) } to be true // Object.is equality
```

**The fix.** The incumbent boolean contract is restored **byte-for-byte**, and
the reason moved onto a **separate** companion:

| Surface | Contract |
|---|---|
| `ObservationEligibility.isAuthorizedBoundedObservation` | `boolean` — **UNCHANGED** from the incumbent |
| `ObservationEligibility.describeObservationDecision` | **NEW** — reports the source-derived reason |

Both are built on **one** shared `evaluate()` function inside
`createAuthorizedBoundedObservationEligibility`, so the boolean and the reason
can never disagree.

The adjudicator consults `describeObservationDecision` **instead of** the
boolean predicate — never in addition to it — so the reason still comes from
the **SAME evaluation** and there is still **no second eligibility
evaluation**.

The same separation was applied on the SDK side
(`AgentConfig.execution.describeObservationDecision`,
`session-runtime-orchestrator.ts`) and the host side
(`CommandJobManager.describeAuthorizedBoundedObservationTarget`).

---


## 5. Verification — measured against a stashed baseline

The baseline was established by `git stash push --include-untracked` and
re-running each gate, then restoring.

| Gate | Baseline (changes stashed) | With the changes | Delta |
|---|---|---|---|
| Full bridge suite (`vitest.config.c2-4-c-bridge.ts`) | 15 failed files / **23 failed** tests / **326** passed | 15 failed files / **23 failed** tests / **338** passed | **+12 passing = exactly the 12 new witnesses; failure count IDENTICAL** |
| LDC-01 witness | — | **12/12 passed** | — |
| AOL-01 connected witness | 14/14 | **14/14 passed** | unchanged (was 12 failures before the fix) |
| `@cline/core` focused suites (AOL-01 loop, AOL-01 conservation, LDOL-01 liveness) | 35/35 | **35/35 passed** | unchanged |
| `@cline/core` typecheck (`tsc -p tsconfig.dev.json --noEmit`) | 47 pre-existing errors elsewhere | **0 errors** in the changed SDK files | unchanged |
| `apps/vscode` base typecheck (`bunx tsc --noEmit`) | — | **0 errors** in the changed files | — |
| `apps/vscode` bridge typecheck (`tsc -p tsconfig.c2-4-c-bridge.json`) | — | **0 errors** for the new witness | — |
| `sdk/packages/shared` typecheck (`tsc -p tsconfig.json --noEmit`) | — | **clean** | — |
| Canonical lint (biome) on the changed files | 2 infos in `command-job-manager.ts` (pre-existing, lines 2334/2407) | **same 2 infos**, **0 new** | unchanged |
| Canonical format (biome) on the changed files | — | **clean** (the repo's own formatter was applied) | — |
| Repository hygiene (`bun factory/scripts/check-repository-hygiene.ts`) | — | **PASS** — 16 969 tracked paths, 0 ephemeral root fixtures | — |

The 23 baseline failures and the 116 unrelated `@cline/core` baseline failures
were **not** repaired — repairing them is an explicit non-goal of this ACT.

## 6. What W3 does NOT claim

* **No live qualification.** The original incident's refusal reason remains
  **unobserved** (CORRECTION01 §1): the incident archive carries no
  `toolName` and no reconstructible argument fingerprint. The capture is
  **prospective**.
* **No repair.** The loop thresholds, the tracker, the abort path, the
  continuation machinery, the TWL allocation and the job lifecycle policy are
  all untouched.
* **No claim about the incident's specific reason.** The witnesses establish
  that the capture reports the reason the production boundary reached — they
  do not establish what the incident's boundary reached.
