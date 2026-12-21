# ACT-CLINEMM-OPD-01-C3-C5 — Controller-to-UI Correspondence and Canonical Gate Closure

- **ACT_ID**: `ACT-CLINEMM-OPD-01-C3-C5-CONTROLLER-TO-UI-CORRESPONDENCE-AND-CANONICAL-GATE-CLOSURE-01`
- **DATE**: 2026-12-21
- **PREDECESSOR**: `ACT-CLINEMM-OPD-01-C3-C4-TERMINAL-INGRESS-AND-OWNER-AUTHORITY-QUALIFICATION-01`
- **DISPOSITION**: **D2 — `OPD01_C3_C5_COMPOSED_QUALIFICATION_PARTIAL`**
  - W0a completed; W1 real `SdkController` seam built and executed (C1, C3, C4 GREEN; **C2 RED reproduced — owner premise NOT discharged at the real ingress**); W2 (rendered UI / action) **NOT EXECUTED**; W3 (registered canonical OPD kernel + adversarial run) **NOT EXECUTED**.
  - `OPD01_OVERALL=D2`; `DURABILITY=NOT_DELIVERED`; `INCIDENT_EXPORT=NOT_DELIVERED`; `LIVE_QUALIFICATION=PENDING_OPERATOR`.
- **PRODUCTION RUNTIME DELTA**: **NONE** (no production source file changed by this ACT).

## 1. Identity and custody

| Item | Value |
| --- | --- |
| ENTRY HEAD | `695e2e9951ffe97cbdc40228a43b93b208f15c02` |
| ENTRY TREE | `d733f4264fd978003a8554a743bdd0d9d54eb7b2` |
| Branch / workspace | `main`, `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (origin `s1onique/clinemm`) |
| Tracked tree at ENTRY | clean; no git operation in progress; protected stashes `stash@{0}` (`daf01-wip`) and `stash@{1}` untouched; pre-existing worktrees untouched |
| W0a commit | `456eecf25c72b99128cea6dbb81709d0330c846c` (tree `464abf1125df58185b00b99867297150e4adc1d1`) — baseline-only test repair |
| W1 commit | `c1865805efe71567b2df1029e4013da1d585386b` (tree `a1ffd6bca8a50bccdebad3642a980a4b1cc11aea`) — ACT-owned witness + route config + base-route exclude entry |
| Evidence commit | the committed follow-up that adds this evidence root (documentary only; no runtime participant byte changes) |
| Predecessor ancestry | C3-C4 reported `FINAL_HEAD 46155e49…` is **NOT ancestral** to ENTRY (concurrent history: the same C3-C4 commits were rewritten as `90e35432d`…`695e2e995`). Reconciliation was done by BYTES, not by ancestry: `sha256sum -c` of the C3-C4 manifest → 19/19 participant/evidence files OK except the one file this ACT deliberately extends (see below) |

**Frozen C3-C3 custody**: `sha256sum -c docs/acts/ACT-CLINEMM-OPD-01-C3-C3-.../SHA256SUMS`
→ **23/23 OK** (exit 0) — `evidence/predecessor-c3c3-checksums.txt`
(model `opd01c3c3.terminal-application-authority.dfy` sha `f0cda86b…dddcd`, oracle, harness, manifests, M1–M10 mutants all byte-exact).

**Frozen C3-C4 custody**: `sha256sum -c docs/acts/ACT-CLINEMM-OPD-01-C3-C4-.../SHA256SUMS`
→ 19 OK + **1 expected mismatch** — `evidence/predecessor-c3c4-checksums.txt`:
`apps/vscode/vitest.config.ts: FAILED` is the ONLY difference. It is the deliberate, additive base-route exclusion entry for the new C3-C5 witness (the base `@cline/core` stub alias is a different module instance). All C3-C4 evidence, REPORT, SHA256SUMS, route config, fixture test, route-control and `tsconfig.json` are byte-identical.

## 2. W0a — narrow baseline repair (committed separately)

**Before** (observed at ENTRY, `Bun 1.4.4`, `apps/vscode`, `bunx tsc --noEmit -p tsconfig.json`):
```
src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts(211,10): error TS2322: Type '"host_mode_all_opaque_authority_indeterminate"' is not assignable to type 'never'.
```
This is the same diagnostic the predecessor recorded in `g5-extension-typecheck.txt`.

**Repair (test-only, no production change)**: added the new `CommandDecisionSource` union variant to the `AskSourceFamily` union and an explicit `case` in `classifySource`
(`apps/vscode/src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts`). The variant is a mode-ALL opaque-representation **ASK** downgrade (`command-policy-types.ts` doc comment); it carries its own family and is NOT folded into `allow-source` or the `host_mode_all` ALLOW sources. No policy, allow/deny, security or approval code changed; no blanket default; no test weakening.

**After**: `bunx tsc --noEmit -p tsconfig.json` → EXIT 0 (empty output); targeted test
`darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts` → **5/5 passed**
(`evidence/w0a-recon01-targeted-test.txt`). The test's regenerated `.factory/evidence/…` artifacts were restored to HEAD so no unrelated tracked dirt was committed.

**Full reported host chain** (`bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`)
→ **EXIT 0**, all four stages executed — `evidence/host-check-full.txt`.

**Repository hygiene** (`bun factory/scripts/check-repository-hygiene.ts`) → PASS, 23361 tracked paths, 0 ephemeral root fixtures — `evidence/hygiene.txt`.

**Previous ledger settlement (W0b)**: NOT settled by this ACT. C3-C4's ledger is not addressable from this task's work plane (this ACT owns its own root + `repository-hygiene` + `extension-typecheck` children); no force settlement, no fabricated receipt. The old ledger remains unclosed; the predecessor REPORT's printed D1 predates its own refusal and is not claimed as settled here. Operator reopen remains required for the old ledger.

## 3. W1 — REAL `SdkController` authority seam

**New ACT-owned route**: `apps/vscode/vitest.config.opd01c3c5.ts` (base config with `@cline/core` aliased to the COMPILED `node_modules/@cline/core/dist/index.js`, `setupFiles: []`, include = the C3-C5 witness; base-route exclusion entry added to `apps/vscode/vitest.config.ts`).

**New ACT-owned witness**: `apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts`.

**Composition (what is real vs synthetic)**:
- REAL: `new Controller(stubContext)` — the actual `SdkController`; the ONLY mocked boundary is the VSCode host (same proven mock set as the incumbent AOC02/AOPC02 `c24-c-bridge` harness: Logger, distinctId, McpHub, ClineAccountService, AuthService, OcaAuthService, BannerService, `@core/storage/disk`) plus a controlled `activeSession.sdkHost` surface.
- REAL: the controller's own `sessionEvents` (`SdkSessionEventCoordinator`), `turnStateTracker` (wired to `resolvePauseCauseForWriter`), `writerIdentity`, and `getStateToPostToWebview()` publication.
- REAL producer: `AgentRuntime` with the production stagnation policy (5 / 2 / 4), real `createHostExecutionProgressClassifier`, real `decideExecutionStagnationTermination`, real `modelBehaviorTraceSink`; ONLY the model transport is a deterministic scripted `AgentModel`.
- REAL ingress payload: the producer's own `run-finished` translated by the REAL `RuntimeEventAdapter` (never hand-written).
- CLASSIFICATION: `REAL_PRODUCTION_SEAM` + `SYNTHETIC_REAL`. **NOT LIVE**.
- Per-test isolation uses the real lifecycle (`await controller.clearTask()` → idle).

**Fixture command**: `cd apps/vscode && bunx vitest run --config vitest.config.opd01c3c5.ts`
**Result**: **6 passed / 1 failed** (the failure is the reproduced C2 RED) — `evidence/w1-c3c5-fixture.txt`.

| Witness | Result | Observed |
| --- | --- | --- |
| **C1** positive terminal application | **GREEN** | real producer `status=aborted`, termination `execution_stagnation_recovery_exhausted`; published `turnState.phase=resumable`, `pauseReason.cause=execution_stagnation_exhausted`, `sourceOccurrence === producer.runId`, `detail.stopReasonCode=execution_stagnation_recovery_exhausted`, numeric `finalUnproductiveRounds`; label `Paused due to stagnation`; committed writer `session-event-turn-complete-interrupted-resumable`; retained snapshot carries the producer runId |
| **C2** owner switch (A retained, B streaming, late A event) | **RED (defect reproduced)** | after A's stagnation stop commits `resumable` and B legitimately activates via real `pending_prompt_submitted` (`phase=streaming`), a late A `done` rewrites the committed phase to **`resumable`** (`expected 'streaming' received 'resumable'`) — i.e. it stops/mislabels the current B turn and would publish A's stagnation reason under B |
| **C3** deferred continuation (deposit / policy release) | **GREEN** | with a running owned background job (`sdkHost.hasRunningBackgroundJobForOwner=true`) the real controller deposits the marker and commits NO phase/pauseReason; after release (`reevaluateDeferredContinuation`) the committed `resumable` carries `cause=execution_stagnation_exhausted`, the deposited occurrence and the exact stop reason |
| **C3** obsolete marker (epoch bump) | **GREEN** | bumping the shared `MessageIdMinter.epoch` discards the deferred marker: no phase write, no `pauseReason`, `seq` unchanged |
| **C4** accepted manual cancel | **GREEN** | `controller.cancelTask()` commits `resumable` with `pauseReason.cause=operator_interruption` (`Paused manually`), `sourceOccurrence` absent, writer `controller-cancel-task` — replaces a prior stagnation reason |
| **C4** foreign session event | **GREEN** | a `done` for a non-active session is ignored by the real ingress: no phase change, no diagnosis |
| **C4** unknown interruption | **GREEN** | an interrupted `done` whose occurrence has no retained applied evidence degrades explicitly to `unavailable` / `Paused — reason unavailable` |

**C2 source cause (NOT repaired in this ACT)**: `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — the `done` + `wasTurnInterrupted()` branch (~L7629-7646) writes `resumable` with the interrupted occurrence whenever the committed phase is not ALREADY terminal (`resumable|error|completed`). When the committed phase is `streaming` (a newer turn) that branch has no guard, and the coordinator carries no run-generation fence (no `runId` tracking anywhere in the coordinator; the translator only records the interruption occurrence). The scenario is reachable through the REAL public ingress (`handleSessionEvent` checks only `payload.sessionId === activeSession.sessionId`), driven here by a genuine producer-generated `done`. No production change was made: authoring a bounded repair + requalifying the affected qualified participant bytes and the frozen model/correspondence/gate was not completed in this ACT. The residual **owner premise is UNDISCHARGED at the real ingress**.

## 4. W2 — rendered UI and resume action: NOT EXECUTED

No `TaskHeader` / `ActionButtons` render, no DOM interaction, no `executeButtonAction` dispatch witness was produced. A2 and A3 are unfulfilled gates. (Webview test infrastructure exists — `webview-ui` with `@testing-library/react` + jsdom — but no ACT-owned witness was authored/executed.)

## 5. W3 — registered canonical OPD qualification: NOT EXECUTED

- The OPD kernel was **NOT registered** in `tools/formal-verification/gate/kernels.ts` (no `opd01*` kernel entry exists; the gate CLI is `tools/formal-verification/gate/vtk-qualify.ts` via `qualify.sh [--adversarial] [--kernel <id>]`).
- **No Dafny proof/audit, no M1–M10 mutant campaign, no correspondence runner, no freshness receipt, no canonical adversarial run** was executed in this ACT. The historical C3-C3 600s `deadline_exceeded` unregistered full-gate run therefore remains **not a pass**.
- Only fixture-level regression was run: the C3-C4 dedicated route still passes **11/11** (`cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.opd01c3c4.ts`) — `evidence/c3c4-fixture-regression.txt`.
- A4 is an unfulfilled gate.

## 6. W4 — gate status

| Gate | Status |
| --- | --- |
| A0 | PARTIAL: clean subject, predecessor evidence intact, narrow baseline fix committed, full host chain green; truthful C3-C4 settlement status reported (old ledger NOT closed) |
| A1 | **NOT SATISFIED**: C1/C3/C4 GREEN; **C2 RED undischarged owner premise** |
| A2 | NOT EXECUTED (rendered TaskHeader + resume panel) |
| A3 | NOT EXECUTED (real resume action dispatch / conservation) |
| A4 | NOT EXECUTED (no registered canonical OPD gate run) |
| A5 | PARTIAL: host chain + hygiene green on committed subject; exact source/artifact custody recorded; ledger settlement per §7 |

## 7. Residual reopen conditions (exact, ordered)

1. **C2 owner premise**: author ONE bounded repair at the coordinator `done`/interrupted branch (a real run-generation/owner fence so a stale interrupted `done` cannot overwrite an actively `streaming` newer turn) — or formally establish that the tuple is unreachable through the real runtime — then rebuild the compiled `@cline/*` artifacts, re-freeze the participant checksums, and re-run C1–C4.
2. **W2**: author and execute ACT-owned rendered witnesses (real `TaskHeader` + `ActionButtons` from the publication → state ingress → selector; D1–D3, including the real `Resume Task` click → `executeButtonAction` → host/controller dispatch) plus D4 regressions.
3. **W3**: register a single authoritative OPD kernel in `gate/kernels.ts` bound to the frozen C3-C3 model; run the canonical adversarial gate (proof+audit, M1–M10, correspondence runner, C3-C4 fixture, C3-C5 composition) with a permitted deadline and record the authoritative verdict.
4. **W0b**: operator reopen of the C3-C4 ledger (separate work plane); this ACT's independently verified outcome does not retroactively close it.
5. Live qualification remains a separate operator action (`LIVE_QUALIFICATION=PENDING_OPERATOR`).

---

**Evidence classification summary**: `REAL_PRODUCTION_SEAM` (real `SdkController`, real coordinator/tracker/resolver, real `AgentRuntime` producer, real adapter) + `SYNTHETIC_REAL` (deterministic scripted model transport; mocked VSCode host boundary). No `LIVE` claim. No packaging/push/release/VSIX/dogfood performed. No new formal-model iteration started.

**Raw evidence**: `evidence/` — `w1-c3c5-fixture.txt`, `c3c4-fixture-regression.txt`, `host-check-full.txt`, `hygiene.txt`, `w0a-recon01-targeted-test.txt`, `predecessor-c3c3-checksums.txt`, `predecessor-c3c4-checksums.txt`.
