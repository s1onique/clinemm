# ACT-CLINEMM-VCC-01 — completion convergence: reproduction and causal discrimination

ACT_ID: ACT-CLINEMM-VCC-01-COMPLETION-CONVERGENCE-REPRODUCTION-01
EPIC: EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID: VCC-01
AUTHORIZATION: RECON_AND_TEST_ONLY (PRODUCTION_SEMANTIC_DELTA_REQUIRED=0)
TERMINAL_DISPOSITION: VCC01_COMPLETION_CONVERGENCE_CAUSALLY_ESTABLISHED (D1)

## G01 — Provenance

| Item | Value |
| --- | --- |
| Incident | `manual-incident-mxqe9rhx-1-96uosr` (2026-12-16) |
| Archive | `~/Downloads/clinemm-incident-manual-incident-mxqe9rhx-1-96uosr.zip` |
| Archive SHA-256 | `a82159be35e01a05044eee4fcbbecaa9b1dd9e8bf1de02972a314915a66684cd` — **VERIFIED, exact match** |
| Companion report | `Pasted text(20261216-171827).txt` — **NOT FOUND** in `~/Downloads`; not primary authority |
| Installed extension | 4.1.26-a13db8a0e, Darwin ARM64 |
| Incident source HEAD | `a13db8a0e2edb54ec8213c7280fdd3489d1b2d06`, tree `85c9bd39f11ea2c550b54f98e75535a839fd2bc6` — **present, tree matches the frozen tree exactly** |
| ENTRY_HEAD | `722629c40f6b46a0ae2ebf45bb8d2956e5168a5b`, tree `e2ee5ed62f1e62d6424c1f034f8f2032423f8224` |

**INCIDENT_SOURCE_RELATION.** `a13db8a0e` is the **immediate parent** of ENTRY_HEAD
(`git rev-list --count a13db8a0e..HEAD` = **1**). The single intervening commit
(`722629c4`) adds **only** evidence/markdown under `.factory`
(`git diff --stat a13db8a0e HEAD` = 5 files, 543 insertions, 0 deletions).

Therefore **the current source is identical to the installed incident source at every
production seam**. `RED_CURRENT` and `RED_HISTORICAL` are the same measurement; no
detached worktree was required and no ancestry floor was created.

## G02 — Real production seam (owners established from source)

| Boundary | Owner | Identity key |
| --- | --- | --- |
| Completion-barrier membership | `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner` (`background-notify-coordinator.ts:3787`) | `ownerKey(sessionId, taskId)`; union of `notificationMarkers` + `heldTerminalResults` + `nonNotifyTerminalObservations`; `reservedMarkers` deliberately excluded |
| Observation registration | `recordNonNotifyTerminalObservation` (`:4008`) | `jobId` |
| Deferred settlement RECORD | `recordDeferredCanonicalObservation` (`:6813`), called from `command-status-tool.ts:392` | `deferralRoot ?? toolCallId` |
| Deferred settlement COMMIT | `commitDeferredCanonicalObservations` (`:7024`) | `handoff.toolCallId` |
| Commit handoff producer | `agent-runtime.ts:7398 notifyToolResultCommitted`, invoked **only** inside the `state.messages.push(toolMessage)` commit loop (`:7376-7398`) | `part.toolCallId` |
| Wiring | `vscode-session-host.ts:1096` `onToolResultCommitted` → coordinator | — |
| Fallback discharge | `settleDeliveredNonNotifyObservations` (`:3963`) from `host-owned-job-observation-delivery.ts:323` (`afterModel`), fed by `pendingNonNotifyDeliveriesForOwner` (`:3890`) | `ownerKey` |

Key identity finding: `deferralRoot` equals the committed `toolCallId` for both the
single-job and `allOutstanding` paths (`command-status-tool.ts:596-598`, inner calls
pass `canonicalObservationDeferralRoot` = the outer id), so **there is no key mismatch**.

## G03/G04 — RED and the exact blocking identity

The incident snapshot is the decisive join:

- `evidence-observation-capacity.jsonl`: `distinctOutstandingObligations: 1`,
  `nonNotifyObservations: 1`, `attached: 1`, `heldTerminalResults: 0`,
  `primaryReceipts: 0`, `secondaryReceipts: 0`.
- `evidence-completion-flight-recorder.jsonl`: the completion attempt held with
  "one unconsumed owned terminal job, zero unresolved containment failures,
  zero active notify".
- `evidence-background-job-liveness.jsonl`: **9** `terminal_observation_deferred`
  records, `phase: registered`, `resolution: canonical_status_observed`,
  9 distinct invocation ids — and **0** `terminal_observation_commitment` records.
  Both events are emitted by the *same* `captureTerminalObservationDiagnostic`
  channel, so the capture was ON and the commit path genuinely never ran.
- `evidence-model-behavior-trace.jsonl`: 95 `tool_start`/95 `tool_finish`
  (results **produced**), plus `run_abort_requested` and `run_terminated`.

**EXACT_BLOCKING_IDENTITY_JOIN.** The single outstanding obligation is a *non-notify*
terminal observation (`nonNotifyObservations: 1`, receipts 0, held 0), and
`unconsumedOwnedTerminalJobIdsForOwner` is the conjunct the barrier consults. The
identity is `cmd_mxqe117a8kp5sq2d` under owner `(1797441046122_iq9lx, 1797441046122_iq9lx)`.
It is NOT attributed to the suspect job on chronology or cardinality alone: the
membership *representation class* is pinned by the capacity snapshot (non-notify,
no receipt, no held result), and that class is exactly what the witness reproduces.

## G05/G06 — Progress, the first failed authoritative transition, and necessity

**FIRST_FAILED_AUTHORITATIVE_TRANSITION.** `agent-runtime.ts:7376` — the
`state.messages.push(toolMessage)` + `notifyToolResultCommitted(toolMessage)`
commit loop. The tool results were **produced** (`tool_finish` ×95) but the
aborted/terminated run never reached the commit loop, so
`commitDeferredCanonicalObservations` was never invoked for any of the nine
registered invocation ids.

**Why that is fatal rather than merely deferred.** A non-notify observation has
exactly two legal discharge transports, and the incident had neither available:

1. **Committed `command_status` handoff** — requires the commit loop above.
   Unavailable: the run was aborted before commit (0 commitment records).
2. **HOJO-01 host-owned delivery fallback** — `pendingNonNotifyDeliveriesForOwner`
   (`:3912-3918`) begins `if (!receipt) continue`. The incident snapshot records
   `primaryReceipts: 0` and `secondaryReceipts: 0`, so **no fact is ever pending**,
   `beforeModel` never claims, and `settleDeliveredNonNotifyObservations` can never
   run. Structurally unavailable — not a scheduling accident.

Both paths are simultaneously unavailable while the obligation remains inside
`unconsumedOwnedTerminalJobIdsForOwner`. The held barrier is therefore CORRECT as
a safety decision; the defect is the **upstream unfulfilled prerequisite**: a
non-notify observation can be registered with no terminal receipt and no reachable
commit, leaving it permanently unsettleable within that run.

**CAUSAL_DISCRIMINATOR.** The terminal receipt (`primaryReceipts: 0`). It is the
single condition that gates the only fallback capable of discharging the obligation
independently of the aborted turn.

**NECESSITY_ABLATION** (real seam, one condition varied, all else fixed):

| Arm | Varied condition | Observed |
| --- | --- | --- |
| R02 control | committed handoff supplied | `settled = 1`, `barrierBlockers() → []` |
| Necessity | only the committed handoff differs | failing arm blocks, passing arm releases |
| Primary discriminator | only the terminal receipt differs | no receipt → `pendingNonNotifyDeliveriesForOwner() → []`; receipt → `[jobId]` |
| R03a | committed result names a different job / foreign owner | `settled = 0`, obligation untouched |
| R03b | `isError: true` | `settled = 0`, obligation untouched |
| R04 | repeated observations, no handoff | no progress; settlement clears |

No arm mutates the outstanding set directly; every input is a legal production
input (a real `CommandJobStatusOutput`, a real handoff, a real receipt).

## G07 — Conservation

Normal completion is admitted (`R02`, `R04` → `settled = 1`, blockers empty) and
genuine blockers are never silently consumed or converted into success (`R03a`,
`R03b` → `settled = 0`, blockers retained). Exactly one logical obligation is
discharged per settlement.

## DOUBLE_COMPLETION_COMMIT_ESTABLISHED = NO

The live symptom is a *held* completion, not two authoritative completion commits.
No duplicate authoritative commit is established by this ACT. The publication
records in the incident do not prove duplicate commits, and publication is not
receipt, containment success, delivery or consumption.

## R04 — CONTINUATION_CHARACTERIZATION (secondary boundary)

Disposition: **CAPTURE_INSUFFICIENT** for the full stagnation/continuation join.
Established from source + trace: `continuation` events record
`not_eligible_no_marker` with `predicates: { hasBarrierMarker: false }` for the
active identity, and the three `wake_created` records in
`evidence-continuation-cardinality.jsonl` name `cmd_mxqe1eq4c8k2ri9t`,
`cmd_mxqe3aeasacs5ptp`, `cmd_mxqe4jtt6w42ak94` — **all different from the suspect
job `cmd_mxqe117a8kp5sq2d`**, so the suspect job did not create those wakes.
`continuation-summary.json` is `unavailable / no_matching_records`.
The bounded witness arm R04 reproduces only the local fact that repeated
observations without a committed handoff produce no progress while one genuine
settlement does. The full stagnation→continuation composition is NOT claimed.

## G08 — Executable gates

| Gate | Command | Result |
| --- | --- | --- |
| Witness | `bun x vitest run src/sdk/__tests__/completion-convergence-vcc01.real-seam.test.ts` | **7/7 passed**, exit 0 |
| Repository hygiene | `bun run verify:repository-hygiene` | **PASS**, exit 0 (18245 tracked paths, 0 ephemeral root fixtures) |
| Extension typecheck | `bun run check-types` | recorded in the terminal account |

Toolchain note: `bun` and `node` are not on `PATH`; the authoritative binary is
`~/.bun/bin/bun`.

## G09 — Scope and hygiene

- `PRODUCTION_SEMANTIC_DELTA = 0`. No production source file was edited; the only
  added files are the witness test and this evidence record.
- No `.proto`, wire, or public API change. No new framework, DSL or orchestration.
- Protected stashes untouched: `stash@{0}` (`daf01-wip`, `cb839fdf`), `stash@{1}`
  (WIP on `b2bf0c6c1`). No pop/drop/apply/reset/checkout.
- Raw provider captures and private logs were NOT committed; the incident archive
  was read from `~/Downloads` and extracted only to `/tmp/vcc01`.

## Classification of evidence

| Claim | Class |
| --- | --- |
| Archive identity, source relationship, capacity snapshot, deferred/commitment counts | LIVE (incident archive) |
| The two discharge transports and their gates | REAL_PRODUCTION_SEAM (source + deterministic test) |
| The 7-arm witness outcomes | REAL_PRODUCTION_SEAM (deterministic, synthetic job command) |
| Full stagnation→continuation composition | UNAVAILABLE_FROM_TRACE / CAPTURE_INSUFFICIENT |
| Installed bundle behaviour | NOT_CLAIMED — this is not live qualification |

## VCC-02 authorization

Authorized: a bounded repair at the identified seam — a registered non-notify
observation whose terminal receipt is absent (or whose committed handoff can never
arrive) must remain discoverable by at least one legal discharge transport, without
weakening completion safety. VCC-02 must invert these assertions: the failing arm
must become `settled = 1` / `barrierBlockers() → []`, with no genuine blocker
converted to success.

## Reopen condition

Reopen if (a) the capacity snapshot's `nonNotifyObservations: 1` / receipts `0`
join is contradicted, (b) `pendingNonNotifyDeliveriesForOwner` stops requiring a
receipt (restoring a fallback), or (c) a committed handoff for one of the nine
incident invocation ids is ever produced.
