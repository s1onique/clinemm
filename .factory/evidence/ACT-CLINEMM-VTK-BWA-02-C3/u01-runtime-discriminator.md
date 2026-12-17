# ACT-CLINEMM-VTK-BWA-02-C3 — U01 runtime unavailable/recovery discriminator (executed)

Date: 2026-12-17
Subject at execution: HEAD 903ac2ba94f3bfe4c02b988645b25703cfa8b4f1
Witness: `apps/vscode/src/sdk/__tests__/structured-command-join01.bwa02c3.u01.test.ts`
Receipt: `receipts/u01-runtime-discriminator.log` (EXIT=0, 3 tests passed)
Toolchain: node v26.0.0, bun 1.3.14, dafny 4.11.0

## What it executes

REAL `AgentRuntime` + scripted `AgentModel` transport (each `stream()` call =
one provider dispatch) + REAL `run_commands` + REAL `CommandJobManager` +
controlled supervisor. Every branch is driven through the real production join
seam (`createVscodeShellExecutor` / `resolveStructuredJoinDisposition`).

## Observed results (SYNTHETIC_REAL — real runtime + real command lifecycle, scripted transport)

1. UNAVAILABLE arm — `manager.awaitTerminal` injected `{ ok:false, code:"unknown_job" }`
   at the real authority seam:
   - runtime ADMITS a next provider request (error recovery): dispatch count = 2;
   - next-request payload carries the explicit `Structured command join outcome
     unavailable` error; NO running envelope; NO `success:true`;
   - one launch only (no implicit detach / relaunch);
   - ownership remains reachable: the live fixture job is still in the manager
     active set (`isJobActive === true`), released only after fixture exit.
2. SUCCESS control — a real terminal result yields exactly one post-terminal
   continuation (dispatch count = 2) whose payload consumes the terminal output.
3. CANCELLATION control — manager cancel resolves to a truthful cancelled
   continuation with no running envelope and no relaunch.

## Semantic consequence (frozen by evidence)

- (a) continuation consuming a TERMINAL command fact: only after a terminal fact.
- (b) delivery of an explicit OBSERVATION-UNAVAILABLE error and authorized
  error recovery: the runtime admits a next provider request; it does NOT claim
  the command terminalized and does NOT release ownership.
- (c) task completion eligibility; (d) detached running-envelope continuation.
  None of these implies another.
