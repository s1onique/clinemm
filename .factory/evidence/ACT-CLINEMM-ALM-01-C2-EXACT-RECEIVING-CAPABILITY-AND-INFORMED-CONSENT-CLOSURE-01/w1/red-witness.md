# W1a — P0-A causal RED reproduction at the REAL receiving boundary

Date: 2026-12-29
Subject (unchanged C1 bytes): HEAD 2b7f2397150a618afb753492233e00f894ac5caa,
tree 62d3755d6d125e6e27b0ef63b7465f5987cf7ec1. `git status --short` empty at
the time of this run except the newly added ACT-owned witness file.

Witness file (ACT-owned, new):
`apps/vscode/src/sdk/__tests__/alm01c2.w1.receiving.red.test.ts`

Production chain exercised (all REAL production code):
AgentRuntime → requestToolApproval → SdkInteractionCoordinator →
buildSdkControllerEvaluateCommandToolApproval → composeLearnAdmission →
createVscodeRunCommandsTool (registered `run_commands`) → CommandJobManager.start
→ capability build (safeYoloCapabilitySource read at start) → fixture
`SandboxBackend.prepare` (OBSERVED, deterministically gated) → fixture
`spawnFactory` (OBSERVED fixture starts).

No OS process spawned (fixture supervisor), no live model call, no dangerous
command. The gate is a deferred barrier — no sleep, no chronology inference.

Command actually run:

```
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode && \
  /opt/homebrew/bin/node \
  /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/node_modules/vitest/vitest.mjs \
  run --config vitest.config.ts src/sdk/__tests__/alm01c2.w1.receiving.red.test.ts
```

Observed result: `Test Files 1 failed (1)` · `Tests 4 failed | 1 passed (5)`.

```
[alm01c2-w1-r1]  {"approved":true,"mandatory":true,"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r2]  {"authorizedNetwork":"deny","receivingNetwork":"allow","prepareCalls":1,
                  "fixtureStarts":1,"events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r3]  {"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r3b] {"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny","fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
```

## Per-arm discrimination

| Arm | What it drives | Observed on unchanged C1 bytes | Verdict |
| --- | --- | --- | --- |
| **R1** | stable consent + matched capability | admission, ONE prepare, ONE fixture start, `mandatorySeatbeltExecution:true`, shadow `ask` preserved, 1 reserved record | **PASS** (positive control) |
| **R2** | effectful setting (`clinemmSafeYoloAllowNetwork` equivalent, through the incumbent injected `safeYoloCapabilitySource`) changed AFTER the Learn admission and BEFORE the receiver builds its capability | `authorizedNetwork:"deny"` vs `receivingNetwork:"allow"`; capability **handed to prepare and started** (`fixtureStarts:1`) | **VIOLATION** `expected 'allow' to be 'deny'` |
| **R3** | consent revoked through the incumbent task store WHILE the real `backend.prepare` await is genuinely paused | prepare entered, then `setOverride("none")`, then gate released → **fixture start happened** | **VIOLATION** `expected 1 to be 0` |
| **R3b** | loss → re-enable (ABA) during the paused prepare await | generation advanced, consent re-selected, yet the **stale admission still started** | **VIOLATION** `expected 1 to be 0` |
| **R4** | effective authority/capability source changed during the paused prepare await, with the stored consent digest/binding still apparently unchanged | **fixture start happened** | **VIOLATION** `expected 1 to be 0` |

## Causal site (source, verified on the admitted subject)

- `apps/vscode/src/sdk/alm01c1.learn-admission.ts:408-418` — the
  `admissionRevalidation` closure reads ONLY the store
  (`getLearnConsentToken` / `isLearnConsentTokenValid` / generation and
  `getLearnEnvelopeBinding` digest+generation).
- `sdk/packages/agents/src/agent-runtime.ts:14156-14180` — that guard is invoked
  BEFORE the executor; the executor is then invoked at `:14186`.
- `apps/vscode/src/sdk/command-job-manager.ts:2358-2372` — the capability that
  actually reaches `prepare` is rebuilt at start from
  `safeYoloCapabilitySource()` + `experimentalSandboxWorkspaceRoots`; `:2393-2397`
  adds the per-command `createOnlyRoots`; `:2401` awaits `backend.prepare`;
  `:2474` calls `spawnFactory`. **There is no Learn-specific final check
  between the prepare await and the spawn.**

`P0-A` is therefore REPRODUCED, not merely source-suspected: an effectful
capability change after admission is prepared and started, and a revocation or
ABA during the prepare await does not prevent the start.
