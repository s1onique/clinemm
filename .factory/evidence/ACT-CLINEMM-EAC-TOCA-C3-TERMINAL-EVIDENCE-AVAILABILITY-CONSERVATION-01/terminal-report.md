# ACT-CLINEMM-EAC-TOCA-C3-TERMINAL-EVIDENCE-AVAILABILITY-CONSERVATION-01

TERMINAL REPORT — Branch A′ (terminal evidence availability) bounded repair.

## Disposition

**D1_C3_TERMINAL_EVIDENCE_AVAILABILITY_SOURCE_QUALIFIED** — A′ only. Not parent
D1, not live.

## Identities

- ENTRY_HEAD = `15cad0fbaf8bf53730d03669402d04e7f17a0360` (C2 closure),
  ENTRY_TREE = `537f1e73e9a0fb35d893f96a302acd0d0b1baa6d`.
- SUBJECT_HEAD (qualification: repair + tests) = `1530691e3ed552939d6308afcdfc5cdff428e88a`,
  SUBJECT_TREE = `b2500d7a8394025ca6f0b499ddca83bbe338bc8b`.
- FINAL_HEAD = closure commit of this report (explicit, not predicted; see
  `SHA-256SUMS` and git log). Evidence-only closure differs from subject only
  by this evidence directory (source/test correspondence verified below).
- Accepted B repair `b77ee9424a71a1e0e6f999a2353f10da6b5db6c9` (tree
  `569ac9bd6845b52501559611ff83601edbf7b698`) IS an ancestor of SUBJECT_HEAD
  (`git merge-base --is-ancestor` exit 0). Contract of B conserved; B's
  admission-generation fence untouched.
- INCIDENT_SOURCE_HEAD `0b8e1670b95ab1e25cf70c67865271253244c0a7` — NOT present in
  the checked repository (`git cat-file -t` fatal). Historical source
  availability: UNAVAILABLE; not treated as proof of non-ancestry. No fresh
  broad historical search repeated.
- Protected stash `2419b000f533af247bce3477bbfa29118e96eb35` (SEP01-baseline-vscode)
  intact; no stash mutation. Worktree clean at admission.

## Source/test delta (subject commit)

- `apps/vscode/src/sdk/background-notify-coordinator.ts` (+75/-1): bounded repair
  (see below).
- `apps/vscode/src/sdk/__tests__/terminal-observation-discharge-c2.probe.test.ts`
  (A09 evolved to the repaired contract).
- `apps/vscode/src/sdk/__tests__/terminal-observation-evidence-availability-c3.probe.test.ts`
  (new, 6 tests: RED-U, RED-U forced no-evidence, RED-R, RED-X, below-cap
  control, K09/K10-lite).
- No temporary diagnostic residue. No new public protocol/wire field (the new
  `terminal_fact_unretained` is an INTERNAL `TerminalDisposition` variant; the
  agent-facing output reuses the existing `observation_unavailable`).

## Repair scope and necessity

Cause (source-derived): `retainTerminalFactForLaterObligation` silently refused
at `terminalReceipts.size >= MAX_TERMINAL_RECEIPTS` (128) and recorded nothing.
A later-registered obligation then had no receipt; when the bounded
`CommandJobManager` FIFO evicted the heavy snapshot, `command_status` →
`consumeTerminalReceipt` → `orphanedObligationDisposition` found NO
`terminalDispositions` entry → returned `not_present` → plain `unknown_job` for
an owned outstanding blocker.

Minimal repair (local to the proven seam; no new store, no raised caps):
1. New internal disposition kind `terminal_fact_unretained` (evidence observed
   by the host but not retainable within bounded stores).
2. `retainTerminalFactForLaterObligation`: on the capacity-refusal branch record
   `terminal_fact_unretained` (owner = launch-time input triple) instead of
   returning silently.
3. `reclaimRetainedUnbackedFact`: record `terminal_fact_unretained` for the
   reclaimed pending-handoff victim BEFORE deleting its receipt. Reclaim policy
   itself unchanged (oldest unbacked fact; accepted C09b/C09c preserved).
4. `orphanedObligationDisposition`: for `terminal_fact_unretained`, return the
   EXISTING typed `observation_unavailable` (owner-isolated; disposition NOT
   consumed; obligation stays held; NO settlement).

Preserved: bounded primary/secondary/registry/reservation/disposition limits
(unchanged), owner isolation, completion barrier (unavailable is CONTAINMENT,
not discharge), no fabricated state/exitCode/output success.

## RED / outcome summary (see experiment-matrix.md)

- RED-U (all-backed A09 desired contract) — ESTABLISHED pre-fix (plain
  `unknown_job`), GREEN post-fix (`observation_unavailable`, obligation held,
  commit 0, snapshot absent) — retention path unreachable under all-backed cap;
  missing-evidence path yields typed containment.
- RED-U forced no-evidence (both stores at cap) — exact typed
  `observation_unavailable`, no fabricated success, no settlement.
- RED-R (reclaimable inverse ordering, measured on J) — honest outcome.
- RED-X (delayed victim V) — V not moved into unknown_job; typed unavailable.
- Control (below cap) — retained and discharges (settled 1).
- K09/K10-lite — repeated unavailable idempotent; foreign owner safe rejection.

## Typed unavailable and BCB consumer behaviour

`observation_unavailable` is produced via the existing BCB
`orphanedObligationDisposition` (decision log
`wake_dispatch_rejected:orphaned_observation_authority:...`). The disposition is
NOT consumed, so repeated `command_status` calls return the same typed
`observation_unavailable` (idempotent, bounded — no re-enqueue of continuation
is driven by this path, no fabricated completion). The obligation stays held.

## Production profile correspondence (K12 boundary)

`SdkController` constructs `BackgroundNotifyCoordinator` with NO
`consumeTerminalAuthority` override → production uses `defaultElmAuthority`
(Elm kernel). `legacyConsumeTerminalPolicy` (selected by the C2/C3 harness) is a
TEST SEAM only and gates the Path A wake drain (`consumeTerminal`), NOT the
`consumeTerminalReceipt` / `orphanedObligationDisposition` path this repair
touches. The C3 witness drives the real `CommandJobManager` subprocess, real
`recordNonNotifyTerminalObservation`, real `recordTerminalReceiptFromLifecycle`,
real `createCommandStatusTool` with `deferCanonicalObservationSettlement: true`,
and real `commitDeferredCanonicalObservations`. Missing link (honest): the full
`AgentRuntime` `onToolResultCommitted` + runtime-builder dogfood wiring callback
was not re-plumbed in this ACT; the narrower component-seam pass is claimed.

## Gates (exact subject; receipt-c3-gates.log)

- `bun run verify:repository-hygiene` (root) → PASS (18390 tracked paths, 0
  ephemeral root fixtures), exit 0.
- `./node_modules/.bin/tsc --noEmit` (apps/vscode) → exit 0.
- `biome check` on the 3 changed files → exit 0 (2 pre-existing infos).
- `git diff --check HEAD~1 HEAD` → clean.
- C3 probe 6/6 + C2 probe 7/7 = 13/13 on subject.
- Incumbent suites: retention 7/7, reclamation 6/6, OOA-01 4/4, OOA-02 4/4,
  capacity-correction PASS, Branch B accepted 38/38; broader batches pass except
  PRE-EXISTING failures (HTEC01/HTEC02 reproduced identically on pristine HEAD;
  bcapt01 registry-string unrelated; command-job-manager spawn_failed unrelated).

## Manifest

`SHA-256SUMS` covers the actual raw receipts and reports in this directory;
verified against bytes.

## Outstanding / deferred (NOT waived)

Parent Q01–Q22, FQ01–FQ08, CP01–CP10, canonical VTK exact-subject qualification,
B mandatory-generation contract, asynchronous caller correspondence, Retry
admission qualification, and live qualification remain deferred. Parent stays
EAC_AUTHORITY_COMPOSITION_PARTIAL; LIVE_QUALIFICATION=OPERATOR_PENDING.
W6 original Branch A arms (A02/A03/A05/A06/A07/A08, composed A09) NOT EXECUTED
in this ACT (bounded follow-through not required for the A′ D1). No new valid
RED-A recorded. No release/push/packaging/install/live task mutation.

## Executable work-ledger settlement

Repository engineering state (this report) is distinct from the host task
work-ledger: root (semantic attestation) and its host-verified children
(repository-hygiene, extension-typecheck) were settled via the task-ledger
mechanism on the committed subject.

