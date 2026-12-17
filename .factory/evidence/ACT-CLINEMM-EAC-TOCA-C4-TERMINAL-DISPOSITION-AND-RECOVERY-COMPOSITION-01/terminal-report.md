# ACT-CLINEMM-EAC-TOCA-C4 — Terminal Disposition and Recovery Composition

Date: 2026-12-17
Parent: ACT-CLINEMM-EAC-TOCA C2 → C3 → C4 chain (terminal observation/continuation conservation)

## 0. Disposition

**D2_C4_TERMINAL_DISPOSITION_AND_RECOVERY_COMPOSITION_PARTIAL**

Executed evidence exists for D01, D02 (real admission seam), D03 (one bounded repair),
D04, D06, K12 (unavailable arm), D07, and the mandatory gates. Remaining unresolved:

- **D05 / K10 / K11 (bounded BCB recovery/intervention)** — NOT_EXECUTED. The actual
  continuation admission/termination loop (`reevaluateDeferredCompletionBarrier` /
  `reevaluateDeferredContinuation`) was not driven for the repeated-unavailable scenario.
  Reopen condition: drive the real BCB consumer with repeated typed
  `observation_unavailable` under the production continuation policy and record exact
  decision/enqueue/delivery counts.
- **D08 (successor/continuation admission with deferred observation)** — NOT_EXECUTED.
- **C3 necessity ablation (executed)** — NOT_EXECUTED (source-derived necessity only).
- **W4 original A arms A01–A09** — NOT_EXECUTED in C4 (C2/C3 predecessor probes re-run GREEN
  on the C4 subject, listed below).
- **K14 Branch B 26/26 regression set** — NOT_EXECUTED in C4 (only affected incumbent suites
  were re-run).

`ORIGINAL_RED_A=NOT_EXECUTED` (per-arm table in experiment-matrix.md).
Historical causality: UNESTABLISHED (no new exact evidence).

## 1. Repository identity (W0)

- Entry HEAD: `3a694a286a910de92915124e62f6e0d9cec2291f` (C3 evidence closure)
- Entry tree: `26d842ebfeed036508855d22dfb2cddcc248053d`
- Branch: `main`; worktree clean at entry
- Protected stash: `2419b000f533af247bce3477bbfa29118e96eb35` (SEP01-baseline-vscode) — present, untouched
- C1/C2/C3 evidence `SHA-256SUMS`: all rows verified OK against bytes
- Ancestry: entry HEAD's parent is C3 repair `1530691e3ed552939d6308afcdfc5cdff428e88a`
  (tree b2500d7a8394025ca6f0b499ddca83bbe338bc8b); predecessor evidence preserved

### Qualification subject (source/test delta committed)

- HEAD: `1470090334b87516ae4ae701f97330d60190eb03`
- tree: `0a9b1279462050f9b129ac66f3949dab47086b7a`
- Delta vs entry HEAD: 3 files
  - `apps/vscode/src/sdk/background-notify-coordinator.ts` (bounded precedence repair, §3)
  - `apps/vscode/src/sdk/__tests__/terminal-disposition-pressure-c4.probe.test.ts` (D01–D04)
  - `apps/vscode/src/sdk/__tests__/terminal-disposition-recovery-c4.composition.probe.test.ts` (D06/K12/D07)
- `git diff --check`: empty (clean whitespace)
- Evidence-only closure HEAD/tree: recorded in the closure commit (see SHA-256SUMS commit).

## 2. D01–D04 disposition pressure (terminal-disposition-pressure-c4.probe.test.ts)

Harness: REAL `CommandJobManager` subprocesses, REAL `BackgroundNotifyCoordinator`,
REAL `recordTerminalReceiptFromLifecycle`, REAL `createCommandStatusTool`
(`deferCanonicalObservationSettlement: true`), REAL `commitDeferredCanonicalObservations`.
Pressure populations are produced through the REAL admission seam (fact-before-obligation
refusal at `MAX_TERMINAL_RECEIPTS = 128`); no private map padding.

| ID | Result | Executed evidence |
| --- | --- | --- |
| D01 | PASS | J with `terminal_fact_unretained`; disposition population driven below (11), at (128), above (3× cap = 384 refusal losses, >2 turnovers). Cap respected exactly (128); J (outstanding-backed) conserved; post-pressure observation = typed `observation_unavailable`, settlement 0; exact outstanding set 129 = 128 backed + J; foreign control plain `unknown_job`; truly-unknown control plain `unknown_job`. |
| D02-A (legacy no-permit refusal arm) | PASS (boundary characterization) | With NO reservation, the unbacked marker is reclaimable property; 256 refusal losses evict it; observation degrades to plain `unknown_job` while obligation held. Identified S3 boundary — not fabricated as success. |
| D02-B (legacy no-permit reclaimed-pending arm) | PASS (boundary characterization) | Same S3 boundary for a reclaimed pending-handoff fact. |
| D02-C (REAL HTEC02 permit admission) | PASS | `tryReserveObservationCapacity` → `attachReservationToJob` → `recordNonNotifyTerminalObservation(permitId)`. Attached reservation makes `job:V` outstanding before the terminal fact; `terminal_fact_unretained(V)` conserved across 256 refusal losses; observation = exact typed `observation_unavailable`, settlement 0, blocker held. Real admission prevents the proposed pressure sequence from evicting the marker. |
| D03 | RED on unchanged source → PASS after bounded repair | Duplicate/reordered `command_job_terminal_committed` over a retained `containment_failed` disposition wrote `terminal_fact_unretained` over it (`recordTerminalDisposition` replaced in place), erasing containment authority/PGID evidence and removing the job from `irrecoverableObservationJobIdsForOwner`. Repair: existing `containment_failed` is never replaced by a weaker kind. Reverse-order control still yields `containment_failed`. |
| D04 | PASS | Loss marker does not override valid snapshot evidence: observation returned real state, commit settled exactly 1, obligation removed; repeat observation/commit did not re-settle or resurrect; non-containment disposition cleaned up on settlement (production `settleObligationCredit`). |

## 3. Bounded production repair (D03 / S2)

File: `apps/vscode/src/sdk/background-notify-coordinator.ts` — `recordTerminalDisposition`.
Added: if an existing disposition for the jobId is `containment_failed` and the incoming
kind is not `containment_failed`, return without replacing. One slot per jobId, cap unchanged,
no new store, no eviction change. Necessity: unchanged-source RED (D03) fails; patched source
passes; reverse-order control passes; C2/C3/C4 probes all GREEN.

## 4. W2 real runtime commit-callback composition

Harness: REAL `AgentRuntime` (`@cline/agents`) with a scripted `AgentModel` transport (the
ONLY substitution), REAL `createCommandStatusTool(deferCanonicalObservationSettlement: true)`,
REAL production wiring `onToolResultCommitted → commitDeferredCanonicalObservations`
(`vscode-session-host.ts:1096-1103`), REAL manager/coordinator.

| ID | Result | Executed evidence |
| --- | --- | --- |
| D06 | PASS | Five real owned jobs; exact outstanding set {J1..J5}; a single committed `allOutstanding:true` handoff; aggregate results = exact 5 ids; outstanding set emptied; unconsumed count 0; deferred observations 0; repeated commit of the same handoff settles 0. |
| K12 unavailable arm | PASS | Typed `observation_unavailable` delivered through the SAME real callback: payload observation=observation_unavailable, ok=false, no state/exitCode; exact outstanding set conserved; deferred observations 0 (zero settlement). |
| D07 | PASS | Unavailable V retained across a real callback commit; one eligible backed identity settled through the same callback; V still outstanding; no fabricated completion. |

Not executed: D05, D08 (see §0).

## 5. Gates, incumbent suites, receipts

| Gate / suite | Result | Receipt |
| --- | --- | --- |
| C2 probe (7) + C3 probe (6) + C4 pressure (6) + C4 composition (3) | 22/22 PASS, exit 0 | receipt-c4-probes-vitest.log |
| Incumbent: eac10.w2 5/5, ooa01 4/4, bjcc03c2 2/2, bjcc02c1 2/2, chrj01 12/12 | PASS | receipt-c4-incumbent-vitest.log |
| hbop01 | 8 failed / 12 (known C3 baseline HBOP/CTQC nine) | receipt-c4-incumbent-vitest.log |
| Extension typecheck (`apps/vscode: ./node_modules/.bin/tsc --noEmit`) | exit 0 | receipt-c4-typecheck.log |
| Repository hygiene (`bun run verify:repository-hygiene`) | PASS, exit 0, 18396 tracked paths | receipt-c4-repo-hygiene.log |

## 6. Evidence labels

- REAL_PRODUCTION_SEAM: D01/D02/D03/D04 coordinator probes; C2/C3 probes.
- CONNECTED_PRODUCTION_SEAM (real runtime + real callback, scripted model transport only): D06/K12/D07.
- SYNTHETIC_REAL: 128/256 setup populations via the real admission seam.
- STRUCTURAL: S3 boundary derivation (no bounded representation without reservation).
- NOT_EXECUTED: D05, D08, C3 ablation, W4 A01–A09 in C4, K14 Branch B set.
- UNAVAILABLE_FROM_TRACE / LIVE_UNOBSERVABLE: historical incident capture correlation.

## 7. Parent debt and exclusions (unchanged)

Parent Q01–Q22, FQ01–FQ08, CP01–CP10, canonical VTK exact-subject qualification, B
mandatory-generation contract, full asynchronous caller correspondence and Retry admission
qualification remain deferred, not waived. Parent remains EAC_AUTHORITY_COMPOSITION_PARTIAL.
No live qualification, release or VSIX authorization claimed.


