# C5-C3-C1 — source / admission map

ACT: ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01

## Entry / subject identity

- ENTRY_HEAD: a30b5f63415b52cdb4b671959c25abc648d290a1
- ENTRY_TREE: 5ad63063be9ef0a1db3c9eb848c9f95610df17f7
- Branch: main; working tree clean at entry; no in-progress git operation.
- Predecessor evidence root verified in W0 (SHA-256SUMS OK, 10 files):
  `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01/`
- Live ancestry / patch admission: accepted repair conserved unchanged (no production
  delta in this ACT). Accepted repair subject 960ec34f5; patch-of-patch equivalence
  verified in W0.
- QUALIFICATION_SUBJECT_HEAD: 2c5e916b002b1f9433009805c5c1539346b6e8b3
  (W1 witness + bridge config + Q11 typecheck project; no production source change).
- QUALIFICATION_SUBJECT_TREE: 246c716d5ff832b630e1e497ba7853a2826cab78
- Evidence-only closure commit follows this subject.

## Production seam composed by the witness

| Seam point | Symbol (verified at entry) |
| --- | --- |
| Host hook configuration | `apps/vscode/src/sdk/vscode-session-host.ts` `onToolResultCommitted -> coordinator.commitDeferredCanonicalObservations` |
| Config split | `sdk/packages/core/src/runtime/host/runtime-host.ts` `splitCoreSessionConfig` |
| Host AgentConfig literal + repair | `sdk/packages/core/src/runtime/host/local-runtime-host.ts` `onToolResultCommitted: configWithProvider.onToolResultCommitted` |
| Runtime config builder + repair | `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts` `createAgentRuntimeConfig` -> `onToolResultCommitted: agentConfig.onToolResultCommitted` |
| Runtime commit boundary | `sdk/packages/agents/src/agent-runtime.ts` `notifyToolResultCommitted` after `state.messages.push` |
| Settlement authority | `apps/vscode/src/sdk/background-notify-coordinator.ts` `recordDeferredCanonicalObservation` / `commitDeferredCanonicalObservations` |
| Deferred completion admission / publication | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (C10 barrier, `reevaluateDeferredCompletionBarrier`, `promoteCompletionAuthorityMarker`) |
| Real tool + job manager | `apps/vscode/src/sdk/command-status-tool.ts` (`deferCanonicalObservationSettlement: true`), `apps/vscode/src/sdk/command-job-manager.ts` |

## Witness composition (ONE fixture)

`apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
(run via `apps/vscode/vitest.config.c5c3c1.ts`).

The host `createAgent` callback consumes the SAME `AgentConfig` object the host built and
passes it to the real `createAgentRuntimeConfig`, then constructs the real `AgentRuntime`.
The configured hook is the production closure calling
`coordinator.commitDeferredCanonicalObservations`. The tool is the real `command_status`.

### Declared substitutions (only external boundaries)

| Substitute | Justification | Excluded claims |
| --- | --- | --- |
| `ScriptedModel` (AgentModel) | provider transport I/O | no claim about real providers |
| `legacyHarnessElmProvider()` at `SdkSessionEventCoordinatorOptions.getElmCompletionAuthorityDecision` | established H03 harness seam; Elm completion-authority kernel has its own qualification | no claim on the Elm completion-authority verdict itself |
| `LocalRuntimeHostOptions.sessionService` / `runtimeBuilder` stubs | incumbent bridge-witness seam; the real host, splitter, builder and runtime are used | no claim on session persistence I/O |

Nothing that decides settlement, admission or publication is stubbed. The real
`BackgroundNotifyCoordinator`, real `CommandJobManager` (real subprocess), real
`createCommandStatusTool`, real `LocalRuntimeHost`, real `splitCoreSessionConfig`,
real `createAgentRuntimeConfig`, real `AgentRuntime` and real
`SdkSessionEventCoordinator` participate.

### Environment note (Elm kernels)

The continuation trigger consults the compiled Elm policy kernels, whose `vendor/*.js`
outputs are gitignored build artifacts absent from a fresh checkout. They were built
canonically from the tracked sources with the repo-vendored Elm 0.19.2 compiler:

- `ELM_BIN=apps/vscode/elm/completion-authority/vendor/elm`
- `SSL_CERT_FILE=/etc/ssl/cert.pem` (host CA bundle; needed by elm's package fetch)
- `completion-continuation-control.js` sha256 89f9a36bcf9d1206a34e12fe9a108bfe4bbb9ab16c3b194bd7eaccbac63592aa
- `deferred-completion-barrier.js` sha256 30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb

Before the kernels were built, the incumbent `background-completion-barrier01-correction04.bcb01-c4.test.ts`
measured 3 failed / 2 passed in this environment (baseline), and after the kernel build it
passes 5/5 (`raw/c5c3c1-bcb01-c4-post-elm.log`).

Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
