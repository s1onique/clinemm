# ACT-CLINEMM-EAC-TOCA-C5-C3 — W0 Recon

ACT_ID: ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01

## Source identity (W0.1)

- Repo root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Branch: `main`
- ENTRY_HEAD: `985efeb0b28ba2ef7b17e9d6fe563038431f97db`
- ENTRY_TREE: `658e8a0858c56d4d79e0bb2e32f55e005b4fd8c4`
- `git status --porcelain=v1 --untracked-files=all`: clean at entry
- No merge/rebase in progress; `git stash list` empty (no protected stashes on this clone)
- No fetch/push performed

## Incident provenance (W0.2–W0.3)

| Capture | Original archive | Re-computed SHA-256 | Match |
| --- | --- | --- | --- |
| I1 retry | `clinemm-incident-manual-incident-mxrpae84-2-zp9h2o.zip` | `8871990cc033bdb28468d6d9e6c510288100ba2680b0e05342b2cca6a10a1a2d` | YES |
| I2 paused | `clinemm-incident-manual-incident-mxrpccvk-3-zl1yzl.zip` | `51867e12478b59725682e7e460e26a8319b3004d6bf389db22090ee34b4d4df2` | YES |

Both archives carry build identity: `sourceHead=b5aaed65878527a45645ffc21e5b3a4a1fa21f0a`,
`sourceTree=a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75`, extension `4.1.26-b5aaed658`,
bundled extension SHA-256 `0b25899de7cc28f780b441159a6ebb7f9d07981652206acd932b680814afaf18`,
runtime `extension-host-44641-mxrmzv70`, `LIVE_RUNTIME_QUALIFICATION: NOT_CLAIMED`.

Sanitized derived witness: `incident-witness.json`. Raw archives were NOT committed.

## Source ancestry (W0.4)

- `LIVE_SOURCE_HEAD` (`b5aaed658…`) IS an ancestor of `ENTRY_HEAD` (merge-base exit 0).
- C5-C2 reported subject `448ee6f2…` is NOT an object in this clone; its closure commits exist by
  title (`642c0e67d`, `392fb03cb`, …) and its disposition was D2 PARTIAL with NO production repair.
- Diff `b5aaed658..ENTRY_HEAD` for the settlement seam is one file only
  (`apps/vscode/src/sdk/vscode-session-host.ts`: dogfood structured-command-join wiring — unrelated).

## The live counterexample

Job `J = cmd_mxrp24zi3p4w9n26` (owner session/task `1797519197663_l9wzb`, epoch 6) is a NON-NOTIFY
terminal observation (`representations.nonNotifyObservations = 1`; notification/reserved/held markers 0).

- I1: 10 `terminal_observation_deferred` phase=`registered` records for J (10 distinct
  `chatcmpl-tool-…` invocationIds), 0 evictions, **0 `terminal_observation_commitment` records**.
- I2: 12 distinct registrations for J, 1 `released_bounded_eviction`
  (`MAX_DEFERRED_CANONICAL_INVOCATIONS = 12`), **0 `terminal_observation_commitment` records**.
- Both held completion attempts record `unconsumedOwnedTerminalJobIdsCount = 1`, all other blocking
  predicates false.

## Production seam map (path:symbol)

| Role | path:symbol |
| --- | --- |
| Host configures the hook | `apps/vscode/src/sdk/vscode-session-host.ts:1109` sets `onToolResultCommitted` -> `commitDeferredCanonicalObservations` (installed build at :1096) |
| Session-config split | `sdk/packages/core/src/runtime/host/runtime-host.ts:196` `splitCoreSessionConfig` (spreads `transportConfig`; hook survives) |
| **Drop point 1** | `sdk/packages/core/src/runtime/host/local-runtime-host.ts` `agentConfig` literal (field-by-field) did NOT forward `onToolResultCommitted` |
| Runtime-config builder | `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts:107` `createAgentRuntimeConfig` (field-by-field) |
| **Drop point 2** | same builder: did NOT forward `onToolResultCommitted`; `AgentConfig` (`sdk/packages/shared/src/agents/types.ts:887`) did not declare it |
| Runtime reads it | `sdk/packages/agents/src/agent-runtime.ts:12483` `notifyToolResultCommitted` reads `this.config.onToolResultCommitted`; called at :7398 after `state.messages.push(toolMessage)` |
| Observation registration | `apps/vscode/src/sdk/command-status-tool.ts:383-395` `settleCanonicalObservation` -> `recordDeferredCanonicalObservation(deferralRoot, observation)` (deferral ON via `vscode-runtime-builder.ts:360`) |
| Deferred store & commit | `apps/vscode/src/sdk/background-notify-coordinator.ts:7101` `recordDeferredCanonicalObservation`; `:7311` `commitDeferredCanonicalObservations` (auth: `!isError`, toolName equality, `committedResultCarriesObservation`, then `resolveObligation` + `consumeNonNotifyTerminalObservation`) |
| Deferred bound | `background-notify-coordinator.ts:179` `MAX_DEFERRED_CANONICAL_INVOCATIONS = 12`; eviction :7153-7179 emits `released_bounded_eviction` |
| Completion barrier | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` C10/BCB conjunct block (`unconsumedOwnedTerminalJobIdsForC10`, ~:6380-6600) |

## Causal conclusion

In production `AgentRuntime.config.onToolResultCommitted` is ALWAYS `undefined`: the host hook is
dropped at BOTH forwarding points. `notifyToolResultCommitted` therefore returns immediately,
`commitDeferredCanonicalObservations` is never invoked, and every deferred canonical observation
registered by `command_status` (deferral is ON whenever the coordinator exists) is never settled —
it is only evicted at the bound. This matches the live artefact exactly: N registrations, bounded
evictions, ZERO commitment records, one persistent unconsumed owned terminal job.

`AgentRuntimeConfig` (`sdk/packages/shared/src/agent.ts:1502/1600`) and `CoreSessionConfig`
(`sdk/packages/core/src/types/config.ts:447`) already declared the field; only the two forwarding
seams and the `AgentConfig` type were missing.

## Existing evidence reused

- C5-C2 evidence root (D2 partial; no production repair).
- `sdk/packages/core/src/runtime/host/model-behavior-live-event-coverage01.test.ts` — precedent RED
  witness for the SAME class of field-by-field config dropout.
- `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.test.ts` (16 tests).
