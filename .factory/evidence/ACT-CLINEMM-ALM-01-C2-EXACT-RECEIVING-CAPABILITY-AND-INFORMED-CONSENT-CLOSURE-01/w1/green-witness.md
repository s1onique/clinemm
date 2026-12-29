# W1b — P0-A bounded repair and GREEN witnesses

Date: 2026-12-29
Predecessor RED: `.factory/evidence/…/w1/red-witness.md` (W1a), reproduced on
unchanged C1 bytes (HEAD 2b7f2397150a618afb753492233e00f894ac5caa).

## What the repair changes (smallest bounded delta)

| File | Change |
| --- | --- |
| `sdk/packages/shared/src/llms/tools.ts` | new `LearnReceivingBinding` (`authorizedCapabilityDigest`, `revalidate()`), plus `ToolApprovalResult.learnReceivingBinding?` — a closed runtime-owned typed slot in the SAME family as `executionCapability` / `mandatorySeatbeltExecution` / `admissionRevalidation`. Never derived from `mandatorySeatbeltExecution`. |
| `sdk/packages/shared/src/agent.ts` | `AgentToolContext.learnReceivingBinding?` (the closed runtime-owned receiver slot). |
| `sdk/packages/shared/src/index.ts` | barrel re-export of the type. |
| `sdk/packages/agents/src/agent-runtime.ts` | capture `approval.learnReceivingBinding` on the approved path only; carry it on `PreparedToolExecution`; stamp it into `AgentToolContext`. |
| `apps/vscode/src/sdk/alm01c2.learn-receiving.ts` | NEW. Single narrow canonical projection over the ACTUAL `CommandCapability` (all effect-bearing fields: readonly/writable/denyRead/create-only roots, network, ssh-agent authority, environment mode+allow), the authorized-envelope projection into the SAME shape, and `learnReceivingCapabilityConserved`. Pure canonicalization; no authority of its own. |
| `apps/vscode/src/sdk/alm01c1.learn-admission.ts` | minimal adaptation: `ComposedLearnAdmission.authorizedCapabilityDigest` (the AUTHORIZED observation, projected from the operator-confirmed envelope identity). |
| `apps/vscode/src/sdk/SdkController.ts` | Learn-admitted return now carries `learnReceivingBinding` = `{ authorizedCapabilityDigest, revalidate }`. |
| `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` | composes the owner session+epoch fence into the binding's `revalidate`, so the receiver sees the same owner-qualified liveness the coordinator does. |
| `apps/vscode/src/sdk/command-job-manager.ts` | the actual RECEIVING seam: (1) pre-prepare — `revalidate()` and exact capability conservation against the capability actually built for THIS job (including the typed per-command `createOnlyRoots` addition); (2) post-prepare FINAL SYNCHRONOUS START BOUNDARY — `revalidate()`, the prepared capability re-checked, AND the CURRENT effective capability re-observed through the incumbent builder + injected `safeYoloCapabilitySource`; refusal releases the incumbent `prepared.cleanup` and returns the ordinary fail-closed result; no await between the final validation and `spawnFactory`. New private `buildLearnFinalCapability` reuses the incumbent builder/source only. |

Conservation: no Seatbelt profile or backend policy changed; no new authority;
no unsandboxed fallback; ordinary ENFORCE / ALL / SAFE / manual / hard DENY /
R5 / independent-consent paths carry NO binding and are byte-identical.

## Observed GREEN result (same witness, same fixture, same gate)

Command actually run:

```
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode && \
  /opt/homebrew/bin/node \
  /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/node_modules/vitest/vitest.mjs \
  run --config vitest.config.ts src/sdk/__tests__/alm01c2.w1.receiving.red.test.ts
```

`Test Files 1 passed (1)` · `Tests 5 passed (5)`.

```
[alm01c2-w1-r1]  {"approved":true,"mandatory":true,"prepareCalls":1,"fixtureStarts":1,
                  "events":["prepare:enter","prepare:exit","start"]}
[alm01c2-w1-r2]  {"authorizedNetwork":"deny","receivingNetwork":"NOT_PREPARED",
                  "prepareCalls":0,"fixtureStarts":0,"events":[]}
[alm01c2-w1-r3]  {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
[alm01c2-w1-r3b] {"prepareCalls":1,"fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
[alm01c2-w1-r4]  {"authorizedNetwork":"deny","receivingNetwork":"deny","fixtureStarts":0,
                  "events":["prepare:enter","prepare:exit"]}
```

| Arm | Before repair (RED) | After repair (GREEN) |
| --- | --- | --- |
| R1 positive | admission, 1 prepare, 1 start | **unchanged**: admission, 1 prepare, 1 fixture start, `mandatorySeatbeltExecution:true`, shadow `ask` preserved, 1 reserved record |
| R2 capability changed after admission | prepare + **start** with an expanded capability | **refused before prepare**: `prepareCalls:0`, `fixtureStarts:0` |
| R3 consent revoked during the real prepare await | **start** happened | prepare ran, **no start**; cleanup released |
| R3b ABA (loss→re-enable) during prepare | **start** happened | prepare ran, **no start** |
| R4 authority/capability changed during prepare | **start** happened | prepare ran, **no start** |

The repair is therefore causal at both sites: capability conservation before
preparation (R2) and live consent/authority revalidation after the prepare
await, synchronously before the spawn (R3/R3b/R4).

## Artifact freshness

The SDK runtime is loaded from `sdk/packages/{shared,agents}/dist`. The first
GREEN attempt still showed RED because the dist bundles predated the source
change; both packages were rebuilt through the incumbent route
(`bun run --cwd sdk/packages/<pkg> build`) and the GREEN run above is on the
rebuilt artifacts. `shared`'s delta is type-only (erased at runtime); `agents`
carries the runtime capture/stamp.
