# ACT-CLINEMM-HAA-02-01 — Durable admission and effect recovery: production recon

- Entry: HEAD `e043f964631b438c2367ec2013f96f387b648aca`, tree `21dc9c9a60841fec73222233dcaad7d98abe1be7`, branch `main`, origin `git@github.com:s1onique/clinemm.git`, tracked and staged clean, no active git operation, protected stashes untouched, predecessor evidence unchanged (`subjects.json`, `raw/00-custody.txt`).
- Mode: evidence-only recon. `PRODUCTION_DELTA=NONE`, `NEW_RED_REPRODUCTION=NOT_EXECUTED`, `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`, `LIVE_QUALIFICATION=NOT_EXECUTED`, `PUSH=NOT_PERFORMED`.
- Disposition: **D1 HAA02_01_DURABLE_ADMISSION_EFFECT_RECOVERY_CONTRACT_FROZEN** — selected R1–R6 chain and its authority/durability boundaries are source-established for one concrete successor; unknowns bounded; A1–A4 classified; adoption decisions recorded; custody and gates pass. D1 qualifies recon only, not durable recovery or exactly-once execution.

## Selected production chain (REAL_PRODUCTION_SEAM; NOT_LIVE)

`AgentRuntime.executeToolCalls` (sdk/packages/agents/src/agent-runtime.ts:12939; prepare-all at 12945, execute by mode at 12974)
→ `prepareToolExecution` (13114)
→ `SdkInteractionCoordinator.handleRequestToolApproval` (apps/vscode/src/sdk/sdk-interaction-coordinator.ts:414; auto-ALLOW guard composition 631-635)
→ LAST-SYNCHRONOUS admission revalidation (agent-runtime.ts:13728) → `tool.execute` (13754-13755)
→ `createVscodeRunCommandsTool` → `createShellTool` (vscode-run-commands-tool.ts:967-968; core definitions.ts:895) → executor (effect)
→ `tool-result` message part (agent-runtime.ts:13970)
→ `SdkMessageCoordinator.appendMessages` → `MessageStateHandler.addMessages` (in-memory, keyed by `ts`)
→ cancel ingress `SdkTaskControlCoordinator.cancelTask` (sdk-task-control-coordinator.ts:173)
→ readback `SdkTaskHistory.getClineMessages` (sdk-task-history.ts:614) → `host.readMessages` → `sdkMessagesToClineMessages` (626)
→ restoration `SdkSessionHistoryLoader.loadInitialMessages` (sdk-session-history-loader.ts:6)

## Strongest incumbent guarantee (established)

- Last-synchronous admission revalidation with fail-closed refusal (`admission_authority_invalidated`, executor not invoked) at agent-runtime.ts:13728–13749, captured only from an approved host callback (13453) and composed on the automatic ALLOW path (sdk-interaction-coordinator.ts:631-635).
- Occurrence identity `toolCallId` (within session/agent/conversation/run/iteration) is carried into the `tool-result` part (agent-runtime.ts:13761, 13970).
- Restoration does not treat an unknown outcome as terminal success: `finalTurnCompleted` is true only when the session status is `"completed"` (sdk-task-history.ts:640 + comment 630-641).

## First unestablished guarantee

Admission is in-memory only (`toolExecutionInvoked`, approval result, guard closure, pending slot). Nothing durable records that an occurrence was admitted. Therefore, after readback/restoration, the incumbent **cannot distinguish "admitted, outcome unknown" from "never admitted"** (effect vs result vs persistence vs authority: the effect is unobservable after the fact, the result may be lost before persistence, persistence scope is not established here, and no authority is reconstructed — and must not be).

## A1–A4 (see `discriminator-register.md`)

- **A1** — `EXISTING_EXECUTED_WITNESS` in-process (HAA-01-C2 R10b/R10c, re-executed 11/11 PASS) + `SOURCE_GAP_CANDIDATE` after restoration.
- **A2** — `SOURCE_GAP_CANDIDATE`; the consequential duplicate-settlement seams are incumbent-owned (BWA/TOCA/EAC) and already witnessed; the foreground route has no asynchronous result-redelivery ingress and no authoritative settlement record.
- **A3** — `SOURCE_GAP_CANDIDATE`; the selected route cannot report partial/indeterminate effect; a throw is reported as `invoked` + error result.
- **A4** — `SOURCE_SUPPORTED_AT_BOUNDARY` for honest unknown-outcome styling; `SOURCE_GAP_CANDIDATE` for the isolated real readback that would settle HAA-01's I3 residue.

## Decision and one successor (see `adoption-and-successor.md`)

HAR C1 DEFER, C2 ALREADY_SUBSUMED (+ ADOPT_FOR_WITNESS as honest-status assertion), C3 DEFER, C5 DEFER; HAR-06 CAND-02/SLICE-3 REJECT wholesale adoption (HAR-06 itself defers to HAA-01/C1), unknown-settlement principle DEFERRED to the successor witness. No new journal/engine/queue/database/replay worker/protocol/formal model.

**Successor HAA-02-02 — A4 persisted transcript readback vs authority (test-only confirmation; NOT AUTHORIZED by this ACT):**
- seam: `SdkTaskHistory.getClineMessages` / `getSessionStatus` over the real `host.readMessages` route, injected options over a disposable tmp data dir;
- positive control: persisted `completed` session with one `tool-result` part of known `toolCallId` → occurrence joined, `finalTurnCompleted=true`;
- falsifier: persisted status `idle`/`running`/`pending`/missing, or a tool-call without its `tool-result` → `finalTurnCompleted=false`, no terminal success, no safe-retry assertion;
- observable counts/identities: `tool-result` row count, `toolCallId` set, `finalTurnCompleted` boolean;
- non-claims: no crash/power-loss durability, no restart recovery, no effect receipt, no approval reconstruction, no exactly-once, no live qualification.

## Gates and execution actually observed

- SDK artifact freshness (gate): `sdk/packages/agents/dist/index.js` and `sdk/packages/shared/dist/llms/tools.d.ts` were **stale** at entry (0 hits of `admission_authority_invalidated` / `admissionRevalidation` while committed source has them; dist mtime 2026-12-17 < source commit 2026-12-19). Rebuilt from committed source with the incumbent build (`sdk/packages/shared`, then `sdk/packages/agents`; both exit 0; gitignored → no tracked delta). After rebuild: 1 / 1. `sdk/packages/core/dist` NOT rebuilt (not needed by the selected guard witness). See `raw/01-artifact-freshness.txt`.
- Existing focused witness, executed on this HEAD after the rebuild: `apps/vscode` `bunx vitest run --config vitest.config.ts src/sdk/__tests__/act-clinemm-haa-01-c2.composite-decline-stop-result-correlation.host.test.ts` → 11 passed (11), exit 0 (`raw/02`). REAL_PRODUCTION_SEAM with declared substitutions (scripted model transport, counted shell executor that spawns nothing, fixture `this`, inert StateManager reader, mocked `@core/storage/disk.saveClineMessages`) — NOT a durable effect receipt and NOT readback.
- `bun run verify:repository-hygiene` → PASS, 21178 tracked paths, 0 ephemeral root fixtures, exit 0 (`raw/03`).
- `cd apps/vscode && bun run check-types` → exit 0 (`raw/04`).
- NOT executed: incumbent VTK-AA/BWA/TOCA/EAC/work-ledger/storage suites; any new witness; formal models; live qualification.

## Limits

- Static source reading is not executed behaviour; line-anchored claims are REAL_SOURCE, not runtime proofs.
- `sdk/packages/core/dist` freshness not re-established; the shell executor's spawn line was not traced (bounded).
- Write ordering/durability of the SDK session messages file, process-restart readback and crash/power-loss durability are NOT_ESTABLISHED / NOT_CLAIMED.
- Comparison with predecessors uses exact blob identity at the entry tree (no ancestry assumed for their delivery SHAs).
