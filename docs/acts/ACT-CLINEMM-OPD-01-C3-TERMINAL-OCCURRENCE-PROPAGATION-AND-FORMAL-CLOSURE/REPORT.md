# ACT-CLINEMM-OPD-01-C3 — TERMINAL OCCURRENCE PROPAGATION AND FORMAL CLOSURE

ACT_ID=ACT-CLINEMM-OPD-01-C3-TERMINAL-OCCURRENCE-PROPAGATION-AND-FORMAL-CLOSURE
TERMINAL_DISPOSITION=D2 OPD01_C3_SOURCE_QUALIFICATION_PARTIAL
C3_AUTHORITY_FORMAL_QUALIFICATION=PARTIAL — the production terminal-occurrence transport seam is repaired and qualified executably (RED reproduced → GREEN), the exact accounting linkage is repaired, C1/C2/OPD-01 fixtures are conserved truthfully; the corrected Dafny model (QF1–QF7/QF9), M1–M6 mutants, the model-derived correspondence harness (A02/B01/D02), the composed P1–P10 matrix and the canonical `--adversarial` formal gate were NOT executed in this session.
OPD01_OVERALL_DISPOSITION=D2

ENTRY_HEAD/TREE=8fd1990e880f1d54ed28978679958e1352c30fee / 9f28ef7013a8c3ae8009093f84bdba9dbb458f35
SUBJECT_HEAD/TREE=5b0756d88900f0bbfcc0f15834f33ac911eb2cbf / c0a72d8fa30ad88434dda293def040b6866f399c
FINAL_HEAD/TREE=5b0756d88900f0bbfcc0f15834f33ac911eb2cbf / c0a72d8fa30ad88434dda293def040b6866f399c (qualified source subject; this evidence root is a separate documentary commit)

## W0 — Admission and custody

- Repo root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, origin `git@github.com:s1onique/clinemm.git`, branch `main`, ENTRY_HEAD above, working tree clean at admission (0 `git status --short` entries).
- Active Git operations: none (no rebase/merge state; `AUTO_MERGE` marker only, HEAD is a normal commit).
- Protected stashes preserved and untouched: `stash@{0}` (`daf01-wip`), `stash@{1}` (`WIP on main b2bf0c6c1`).
- Foreign worktrees (all `prunable`, historical): 13 under `/private/tmp` — untouched.
- C2_CUSTODY_AND_CURRENT_RELATION: C2 reported FINAL_HEAD `6afde7aafeaaacfb463bad6a704650454ee38d97` — this object exists but is NOT an ancestor of ENTRY_HEAD; C2's change is present in ENTRY_HEAD (`8fd1990e8` = "ACT-CLINEMM-OPD-01-C2: terminal application authority …"). C1 subject `8a459aea9` IS an ancestor. No ancestry was manufactured.

## PINNED_NIX_DAFNY_Z3_READINESS_COMMAND_AND_RESULT

```bash
mkdir -p .factory/tmp/c3-nix-cache
XDG_CACHE_HOME=$PWD/.factory/tmp/c3-nix-cache nix develop path:./tools/formal-verification --command bash -c \
  'echo DAFNY=$(dafny --version); echo Z3BIN=$(command -v z3); echo NODE=$(node --version)'
```

Result (PASS): `dafny 4.11.0` (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`), `z3 4.16.0`
(`/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`), `node v22.22.3`, `npm 10.9.8`.
The bare-shell PATH has `/run/current-system/sw/bin/dafny` (4.11.0) but no `z3`/`node`/`bun`; the ambient Nix fetcher cache
is read-only (`fetcher-cache-v4.sqlite`), so `XDG_CACHE_HOME` was redirected to a workspace-local directory. This is a
readiness PROBE only; the canonical gate `tools/formal-verification/qualify.sh` (-> `gate/vtk-qualify.ts`, kernel roster
`gate/kernels.ts`, which does NOT register any `opd01*` kernel) was NOT executed in this session.

## REAL_TERMINAL_APPLICATION_PRODUCER_AND_IDENTITY_MAP

- PRODUCER: `sdk/packages/agents/src/agent-runtime.ts` run-loop terminal boundary (`run_terminated`): carries
  `status`, `stopReason`, `stagnationTerminalOutcome` (`applied` at the terminal boundary, `requested` at the request
  boundary), `stagnationTerminalEvaluationSeq`, `stagnationTerminalApplication`; identity from
  `modelBehaviorTraceIdentity()` = `{sessionId, runId: this.state.runId, iteration, modelRequestId, …}`.
- RETENTION: `sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts` — abnormal-terminal snapshots
  keyed by `identity {sessionId, taskId?, runId?}`, 8 max, terminal events never evicted.
- TRANSPORT: `CoreSessionEvent` `agent_event` `{sessionId, event: AgentEvent}`; the terminal event is
  `AgentDoneEvent` (`type:"done", reason, text, iterations, usage`). `message-translator.ts` maps
  `done(reason:"aborted")` → `MessageTranslatorState.setTurnInterrupted(true)`.
- COORDINATOR: `SdkSessionEventCoordinator` deferred marker `{sessionId, taskId, epoch, deferredAt, interrupted}`;
  `reevaluateDeferredContinuation()` interrupted branch commits
  `setTurnPhase("resumable", undefined, "session-event-turn-complete-interrupted-resumable")`.
- HOST: `SdkController` writes `TurnStateWriterIdentity` via `writerIdentity()` = `{writerId, taskId: sessionId, epoch}`;
  resolver `resolvePauseCauseForWriter(writerId, activeSessionId, expectedOccurrence)`; snapshot match requires
  `identity.sessionId === sessionId && identity.runId === expectedOccurrence`, 0 or >1 → undefined.

DEFECT ESTABLISHED: production never supplied `interruptionOccurrence`, so the interrupted-resumable writer always
resolved `unavailable` — the operator saw "Paused — reason unavailable" for a real applied stagnation stop.

## INDEPENDENT_EXPECTED_OWNER_RUN_APPLICATION

The expected occurrence is the runtime's OWN execution-run identity (`runId`), carried on the terminal `done` event
produced by the runtime (`AgentRunResult.runId`, the same identity the `run_terminated` observation carries). It is
never sourced from the retained snapshot selected by the resolver, from time, active session, epoch, latest trace, or
`deferredAt`.

DEFERRED_MARKER_Q5_TRANSPORT_AND_ACCEPTED_COMMIT: the occurrence is bound at marker DEPOSIT
(`this.options.messageTranslatorState.turnInterruptedOccurrence()`), survives unchanged through the Q5 release
(`marker.interruptionOccurrence` → 4th argument of `setTurnPhase`) into `writerIdentity` →
`TurnStateWriterIdentity.interruptionOccurrence` → `TurnStateTracker.buildPauseReason` → resolver.

## RED_POSITIVE_PRODUCTION_INGRESS_COMMAND/EXIT/EVIDENCE (R1)

Witness: `apps/vscode/src/sdk/__tests__/pause-terminal-occurrence-propagation.opd01c3.test.ts` (REAL retention, REAL
`translateSessionEvent`, REAL `SdkSessionEventCoordinator` deferred marker + `reevaluateDeferredContinuation` Q5
release, REAL `TurnStateTracker`, REAL `resolvePauseCauseForWriter`, wired as `SdkController` does).

Pre-fix command (ENTRY_HEAD) + exit 1, 2 failed:
`cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts src/sdk/__tests__/pause-terminal-occurrence-propagation.opd01c3.test.ts`
- R1 `AssertionError: expected 'unavailable' to be 'execution_stagnation_exhausted'` (phase `resumable`, writer
  `session-event-turn-complete-interrupted-resumable` reached; the reason degraded to `unavailable`).
- R2 the same `unavailable` before the detail join could be reached.

RED_DETAIL_JOIN_AND_NEGATIVE_CONTROL (R2): a request for evaluation 9 carries the accounting; the terminal record
APPLIED evaluation 11 (no linked request). Required: headline cause KNOWN, detail counts OMITTED. Positive matched
control: R1 / C2 E3 (request and terminal share evaluation 11 → 5/5, 2/2, 3/4).

## REPAIR_DELTA

1. `sdk/packages/shared/src/agents/types.ts` — `AgentDoneEvent` gains optional `runId?: string` (backward-compatible).
2. `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` — `translateRunFinished` carries `result.runId`.
3. `apps/vscode/src/sdk/message-translator.ts` — `setTurnInterrupted(interrupted, occurrence?)`, new
   `turnInterruptedOccurrence()`; the `done` case passes the event's own `runId`.
4. `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — `setTurnPhase` optional 4th arg `interruptionOccurrence`;
   `DeferredContinuation.interruptionOccurrence` bound at deposit; Q5 release and the immediate interrupted-resumable
   commit pass it.
5. `apps/vscode/src/sdk/SdkController.ts` — `writerIdentity(writerId, overrideTaskId?, interruptionOccurrence?)`;
   the `sessionEvents` `setTurnPhase` wrapper forwards the occurrence.
6. `apps/vscode/src/sdk/turn-abort-origin.ts` — `readAppliedTerminalOutcome` uses `linkedRequestPayload(snapshot,
   appliedEvaluationSeq)`: the accounting request must be the SAME run (`snapshot.identity.runId`) AND carry the SAME
   `stagnationTerminalEvaluationSeq` as the applied terminal record; zero/ambiguous/mismatched ⇒ detail omitted.

RECOVERY_DETAIL_LINKAGE_OR_OMISSION: detail requires exact applied-evaluation + same-run linkage; without it the
authoritative headline is kept and the counts are omitted (never borrowed).
REPAIR_DELTA_AND_MODEL_CAUSAL_ABLATION: executable pre/post witness = R1/R2 (RED before, GREEN after). Model-level
M1–M6 ablation NOT executed (no Dafny model this session).

## C2_NEGATIVE_REGRESSION_CONSERVATION

Preserved and passing: `pause-terminal-application-authority.opd01c2.test.ts` (12),
`pause-occurrence-authority.opd01c1.test.ts` (7), `authoritative-pause-reason-projection.opd01.test.ts` (8), plus the
new C3 file (2) = 29 passed / 0 failed, 4 files. Fixtures updated only to be truthful to the production request
boundary (request-side `stagnationTerminalEvaluationSeq` matching the terminal's applied evaluation identity).

POSITIVE_STAGNATION_REAL_PATH_AND_BOTH_SURFACES: R1 exercises producer-shaped terminal record → retention → terminal
`done` event (with runId) → coordinator deferred marker → Q5 release → writer identity → tracker → resolver, asserting
`cause=execution_stagnation_exhausted`, `sourceOccurrence=run_opd01c3_A`, detail 5/5 · 2/2 · 3/4 and the operator label
"Paused due to stagnation". The TaskHeader label helper was asserted; the webview Resume-panel render and the composed
P6 both-surface witness were NOT added.

LATE_DUPLICATE_FOREIGN_EVENT_AND_Q5_CONSERVATION: C2's E1 (unconsumed prior run), E4a/b/c (request-only/failed), E5
(missing/foreign/ambiguous), E7a/b/c (duplicate / same-phase / resume) remain GREEN. A dedicated C3 foreign/stale
ingress test on the new deferred path was NOT added.

MANUAL_AND_UNAVAILABLE_FALLBACK: unchanged — operator writers still classify from the committed writer identity alone
(C2 E6 / C1.5 GREEN); a missing occurrence degrades to `unavailable`.

RESUME_AUTHORITY_DISPATCH_AND_TWL_STAGNATION_CONSERVATION: no change. No resume action/eligibility/dispatch, hold or
continuation release semantics, lifecycle guard, stagnation policy, budget, TWL or approval code was modified. A
dedicated P7 witness was NOT added.

DAFNY_MODEL_SUBJECT_HASHES_AND_TOOLCHAIN=NOT_EXECUTED (no model authored, no gate run). Pinned readiness recorded above.
QF1_QF2_QF3_QF4_QF5_QF6_QF7_QF9_RESULTS=NOT_EXECUTED (no corrected model written).
M1_M2_M3_M4_M5_M6_ACTUAL_FAILURE_CONTROLS=NOT_EXECUTED (no mutants).
AUDIT_ASSUMPTIONS_AND_PRODUCTION_PREMISES=NOT_EXECUTED.
MODEL_ORACLE_DERIVATION_AND_CORRECTED_A02_B01_D02=NOT_EXECUTED.
P1_P2_P3_P4_P5_P6_P7_P8_P9_P10: P1/P3(partial) by the new C3 witnesses; P2/P5/P8/P9/P10 by the conserved C1/C2/OPD-01
suites; P4/P6/P7 NOT added.
CANONICAL_FORMAL_GATE_INTEGRATION=NOT_EXECUTED (no `opd01*` kernel is registered in
`tools/formal-verification/gate/kernels.ts`).

SDK_ARTIFACT_FRESHNESS_AND_CONSUMED_ROUTE=NOT_VERIFIED. Two SDK sources changed (`@cline/shared` types,
`@cline/core` runtime-event-adapter); no dist rebuild or freshness gate was run. Typechecking source is NOT proof that
fresh artifacts were executed.

FOCUSED_REGRESSION_TESTS/EXITS/COUNTS: EXIT 0, 4 files, 29 tests passed (evidence/GREEN-tests.txt).

LINT_TYPECHECK_HYGIENE_AND_CANONICAL_GATES:
- `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` → EXIT 0, 0 lines (evidence/vscode-tsc.txt).
- `bun run verify:repository-hygiene` → EXIT 0 ("repository-root hygiene gate PASS: 23121 tracked paths, 0 ephemeral root fixtures").
- `bunx biome lint --config-path ./biome.jsonc` on the 8 changed apps/vscode files → 5 warnings / 4 infos, 0 errors
  (pre-existing; none in the new C3 witness); `bunx biome lint --config-path ./biome.json` on the 2 sdk files → clean.
- `bun -F @cline/shared typecheck` and `bun -F @cline/core typecheck` → FAIL with PRE-EXISTING errors in UNRELATED
  test files; none references the files changed by this ACT.

HOST_VERIFICATION_RECEIPTS_AND_LEDGER_STATE: repository-hygiene and extension-typecheck requested via the work plane on
the committed subject; `leamas ledger` settlement was NOT performed.

DURABILITY=UNCHANGED (out of scope; no persistence proof).
INCIDENT_EXPORT=UNCHANGED (out of scope).

EVIDENCE_ROOT_AND_MANIFEST: this directory — REPORT.md, evidence/GREEN-tests.txt, evidence/hygiene.txt,
evidence/vscode-tsc.txt.

EVIDENCE_CLASSIFICATIONS_AND_PROOF_LIMITS: runtime trace records INJECTED (SYNTHETIC_REAL, incident-shaped) at the
recorder boundary; retention, translator, coordinator, tracker, resolver and writer-identity wiring are REAL production
code; no paid live provider run, no live UI render, no Dafny verification, no formal gate, no SDK-dist freshness check.

PROTECTED_STASHES_WORKTREE_CUSTODY: stashes and prunable foreign worktrees preserved; only ACT-owned files committed
(subject commit `5b0756d88`); evidence root committed separately; no push/release/VSIX/live operation.

LIVE_QUALIFICATION=PENDING_OPERATOR.

REMAINING_BLOCKERS_AND_EXACT_REOPEN_CONDITIONS:
1. W3 — corrected, source-bound OPD-01-C2/QF1–QF7/QF9 Dafny model verified with pinned Dafny 4.11.0/Z3 4.16.0, isolated
   mutants M1–M6, assumption audit, restore and rerun.
2. W4 — model-derived correspondence harness (A02 frozen manifest hashes recomputed, B01 canonical typed occurrence,
   D02 real selector + both surfaces) and the composed P1–P10 matrix (notably P4, P6, P7).
3. Canonical formal gate integration: register the `opd01*` kernel in `tools/formal-verification/gate/kernels.ts` and
   run `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial`.
4. SDK artifact freshness: rebuild `@cline/shared` / `@cline/core` dist and run the canonical freshness gate, showing
   the production consumer executes the fresh artifact.
5. `leamas ledger` settlement and the webview Resume-panel render witness.
C3 D1 is NOT claimed; no unresolved P0 supersedes the blockers above.
