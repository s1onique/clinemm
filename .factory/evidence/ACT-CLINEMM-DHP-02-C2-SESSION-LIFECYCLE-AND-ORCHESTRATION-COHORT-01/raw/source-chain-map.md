# DHP-02-C2 shared source-chain map (cohort B)

Pins (frozen, unchanged from DHP-02 / DHP-02-C1):
- DSH `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` / tree `50ec9a28326696d59225d524c65c8470f795f14d` (PREVIEW_PINNED, manifest 0.3.0-rc.4)
- ClineMM `f53b976a1c92ebdb8b5c46627863230267dfefa2` / tree `106c808d43845e331a75b7d0e705dd6e63db909b`

Profile scope: DSH rows are component-level at the shipped `headless` profile (= `dsh-base` + `dsh-headless`) unless the row is only composed in `web-app` (session-controller history, remote/server automation, multi-session control). No DSH runtime profile was exercised.

## B1 authority map: admission -> durable commit -> selection/dispatch -> settlement -> readback/replay

| Phase | DSH (component-level, pinned) | ClineMM (product route, pinned) |
| --- | --- | --- |
| Admission (input enters) | `core/agent-loop/src/inbox.ts` durable Inbox projection folded from `agent/inbox/spliced` SessionEvents (next-turn/next-step queues, stateVersion 3) | `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts` PendingPromptsController in-memory queue entries (queue|steer; runtimeControlKind provenance; coalesced terminal wakes <=32 KiB) |
| Durable commit | `session/session-persistence/src/index.ts` Service Definition (append best-effort, flush = durability barrier); jsonl + sqlite backends; immutable `SessionHeader` kept out of replayable log; single-writer handle ownership; torn tail truncated | `sdk/packages/core/src/session/services/persistence-service.ts` `UnifiedSessionPersistenceService` (sqlite sessions row + manifest version:1 + messages artifact, OCC retries); no durable admission fact (HAA-02 in-memory admission; `historical-admission-audit.ts` emits admissionFact `NotEstablished`; HAA-02-06 classifies `NO_RECORDED_ADMISSION`) |
| Selection / dispatch | `core/agent-loop/src/agent.ts` ReactLoopAgent claims the inbox batch at the next step boundary (`agent/inbox/claimed`), turn/start + step boundaries, cancel(cause) on loop-owned abort signal, maintenance phase, wake scheduling | `runtime/host/local-runtime-host.ts` `Map<sessionId, ActiveSession>`; `SdkController.ts`; pending-prompt queue drained into runtime host turn execution |
| Settlement | `turn/end` settles the inbox claim (interrupted claim restored); `session/repair.ts` `openTurnClosers`/`ToolCallRecovery` appends deterministic synthetic closers (error tool results with `TOOL_NOT_STARTED` / `TOOL_OUTCOME_UNKNOWN`, step/end, turn/end); fork seeds get `forked`-cause closers | `apps/vscode/src/sdk/durable-job-lifecycle-store.ts` host-owned durable lifecycle disposition separating execution outcome / containment verdict (gone|alive|eperm|unknown) / receipt settlement / model-facing delivery (in-memory default, optional persist/restore, idempotent, never manufactures success); stale-session reconciler `failed_external_process_exit` |
| Readback / replay | `session/session-projection-cache` validated checkpoint cache (identity: formatVersion/createdAt/cwd/isSeeded/inheritedEventCount; per-row ver discard; domain v7 compatible [3..6]; write-behind + mandatory create/turn-end/detach); `core/session/src/session.ts` deriveMessages surface-derived history, seq=log.length contract; `api/session-controller` history pagination + fork-cut resolution | `sdk/packages/core/src/session/session-snapshot.ts` CoreSessionSnapshot (version:1) with checkpoint metadata subtree; `session-manifest-store.ts`; `fork-metadata.ts` (forkedFromSessionId/forkedAt/source/beforeRunCount); `history-origin.ts`; `session-graph.ts` sub-session ids |

Gaps / retries / component boundaries:
- DSH durable admission exists only as a projected Session-log event; durability barrier is `flush`, not `append`. Retry eligibility is model-visible guidance in `repair.ts` (retry only read-only/idempotent work; otherwise verify external state); no exactly-once effect is inferred.
- ClineMM admission is in memory; no incumbent recorded durable admission fact. ClineMM durable job lifecycle settlement is separate from model-facing delivery. Outcome uncertainty is preserved; no equivalence with DSH durable admission is claimed.
- ClineMM has no fork-cut boundary resolver (fork is metadata); DSH resolves exact/latest-completed-turn/latest-started/message-before over stored events only (in-memory closers excluded).

## B2 delegation / parallelism map

| Contract | DSH | ClineMM |
| --- | --- | --- |
| custom agent | `preset/agent-preset` + `agent-preset-registry` declarative Cordis preset rows, default/selectedDefault, `agent-preset/selected` + selectability projection (unrecorded/recorded/started) | `extensions/tools/team/configured-agent-config.ts` YAML-frontmatter config files + `configured-agent-tool.ts` + `extensions/tools/presets.ts` ToolPresets |
| plan mode | `plan/plan-mode` `plan/mode` Session event + `exit_plan_mode` review tool; never changes sandbox/approval policy | `extensions/tools/presets.ts` plan ToolPreset (editor/apply_patch off; shell read-only with command-guard hook) + SdkController plan-mode provider/model |
| subagent | `subagent/subagent` manager, child-agent, lifecycle (`subagent/start`,`subagent/end`,`provider-removed`), catalog, in-process spawn/fork providers, tool-subagent + control (list/wait) | `extensions/tools/team/multi-agent.ts`, `session/team/team-child-session-manager.ts`, `team-session-coordinator.ts`, `spawn-agent-tool.ts`, `delegated-agent.ts` |
| depth | `subagent/subagent/src/depth.ts` `delegationDepthOf` (header monotone) + `assertSubagentMaxDepth` + manager `resolveChildDepth` | bounded negative search in `extensions/tools/team` + `runtime/host/local` spawn seams located no depth accounting/cap |
| parallel sessions | session registry + `api/session-controller/src/control.ts` per-session projection baseline + jobs owner fencing by SessionId | LocalRuntimeHost `Map<sessionId, ActiveSession>` + per-session manifest mutation queues |

## B3 background / automation / remote map

| Contract | DSH | ClineMM |
| --- | --- | --- |
| background job | `jobs/jobs` Service Definition + `jobs/jobs-local` (owner SessionId fencing, `<kind>-<uuid>`, output ring + model cursor, first-wins settlement, caps 10/256KiB/16KiB) + `tool-jobs` | `apps/vscode/src/sdk/command-job-manager.ts` (WAIT_BUDGET vs host-authoritative EXECUTION_DEADLINE, `containment_failed`, idempotent cancel) + `command-status-tool.ts` + `background-job-liveness-authority.ts` |
| result delivery | `tool-jobs` completion notices (wakeup|quiet, maxConsecutiveWakes, inlineOutputBytes 2048; reading withdraws notice); `job/registered`+`job/settled` log-only Session events; result once on next read | `background-notify-coordinator.ts` process-ephemeral marker set (wake prompt <=8192 bytes, receipt cap 128) + `durable-job-lifecycle-store.ts` settlement vs delivery separation + `pending-prompt-service.ts` |
| Elm background authority | none (TypeScript settlement only) | `background-notify-authority-elm.ts` (Elm kernel adapter; SEAM04 default `consumeTerminalAuthority` -> `invokeElmForConsumeDecision`; exhaustive `CommandJobState`->Elm TerminalState mapping, fail-closed decode) |
| automation | `schedule/schedule` durable host-wide reminders (at/after/every/daily/weekly/cron, delivery history, `schedule/resolve-agent`, subagent-session refusal); mounted in web-app/sdk-app | `cron/service/cron-service.ts` (SqliteCronStore cron.db, reconciler, watcher, materializer, runner with claim lease) + legacy `HubScheduleService` |
| remote | `api/remote-access` host method-level non-owner access control + `api/gateway` + `api/remotes` forwarded events (remote-access/gateway base; api-remotes web-app) | `remote/remote-environments.ts` SSH remote-env profiles + connection states + `hub/runtime-host/remote-runtime-host.ts` + `remote-config/integration.ts` + `extensions/mcp/remote-proxy.ts` |

Static comparison only. No DSH code/test/service executed; no DSH runtime profile exercised; no network operation; adoption intent UNREVIEWED on every row. A schema-valid comparison row is not a semantically true claim in the sense of live qualification.
