# ACT-CLINEMM-HAA-02-01 — discriminator register (A1–A4)

Design only. No new executable witness was introduced in this ACT. Classes: `SOURCE_SUPPORTED_AT_BOUNDARY`, `SOURCE_GAP_CANDIDATE`, `EXISTING_EXECUTED_WITNESS`, `NOT_ESTABLISHED`.

## A1 — Admission/settlement correspondence

Question: can the selected route distinguish an unadmitted occurrence from an admitted occurrence whose outcome is not established, including after supported restoration?

- First decisive production boundary: agent-runtime.ts:13728–13755 (admission guard → `toolExecutionInvoked` → `tool.execute`).
- Existing test seam: the HAA-01-C2 host harness (AgentRuntime + createShellTool + SdkInteractionCoordinator + real approval ingress + SdkTaskControlCoordinator cancel).
- Prior covering evidence: HAA-01-C2 R10b/R10c (pre-admission stop refusal), re-executed today 11/11 PASS (`raw/02`).
- Positive control: one completed authorized occurrence with a distinguishable result and an ordinary persisted outcome through the selected route (C2-CHECKPOINT / C2-R09b own-YES).
- Observations that would falsify the desired guarantee: after an accepted stop, an unadmitted occurrence reaching `tool.execute`; or an admitted occurrence reported as `not invoked` / safe to repeat without evidence.
- Limits: admission state is in-memory (`toolExecutionInvoked`); restoration carries no admission fact.

Classification: **EXISTING_EXECUTED_WITNESS** for the in-process admission/denial correspondence (HAA-01-C2); **SOURCE_GAP_CANDIDATE** for the restoration half — the incumbent cannot distinguish "admitted, outcome unknown" from "never admitted" after readback. RED candidate (not executed): restoration treats an admitted-but-indeterminate occurrence as safe to repeat or terminal-success. The admitted state is unavailable after restoration → record the source/observability gap; do not manufacture a recovery mechanism.

## A2 — Duplicate asynchronous result / settlement

Question: does the selected production result consumer distinguish repeated delivery of the same observation from different occurrences, including late arrivals or conflicting observations?

- Selected route (`tool.execute` → `tool-result` part → `MessageStateHandler.addMessages`) has a single awaited result and NO asynchronous redelivery ingress. `addMessages` keys by `message.ts` (task-proxy.ts:89), so a repeated observation with a fresh `ts` appends a second row — it would not overwrite, and would not settle anything authoritative (there is no authoritative settlement record on this route).
- Duplicate identity handling that exists is differently scoped: permit attach `already_attached` (background-notify-coordinator.ts:225-244), duplicate resolution idempotency (526-527), completion-proposal dedupe per toolCallId (sdk-session-event-coordinator.ts:1414-1422), epoch-keyed dedupe sets (~3587), Elm `suppress_duplicate` (3133). Those are background-command / completion-wake scopes owned by BWA/TOCA/EAC, already covered by incumbent tests (e.g. `committed-handoff-c5c3-c1.composed.witness.test.ts`, `host-owned-terminal-settlement01.*`, `terminal-wake-settlement-race01.twsr01.test.ts`).
- Distinct from HAA-01-C2: R11c proves a duplicate *approval response* admits once and produces no duplicate result; R11b proves reverse-order completion correlation. Neither observes a repeated *result observation* of one occurrence.
- Positive control: two independently identified occurrences with distinguishable outcomes and ordinary settlement (C2-CHECKPOINT / C2-R11a).
- Falsifier: a repeated observation creates another committed terminal outcome, settles the wrong occurrence, loses the other occurrence, or overwrites established success/failure without authoritative reconciliation — counted on authoritative settlement and persisted records, not callback entry count or UI renders.
- Limits: no authoritative persisted settlement record exists on the selected foreground route, so "settlement" is only transcript rows; an A2 witness there would prove row duplication/append semantics, not durable settlement duplication.

Classification: **SOURCE_GAP_CANDIDATE**. The only genuinely consequential duplicate-settlement seams are incumbent-owned (BWA/TOCA/EAC) and already witnessed — a new A2 witness on the foreground route would be largely duplicative and weaker (no authoritative settlement to duplicate).

## A3 — Partial or indeterminate effect and honest terminal status

Question: can the selected effect-bearing route preserve attributable observed outcomes when another outcome is missing, cancelled or uncertain?

- Per-occurrence results exist (`tool-result` part per `toolCallId`, `isError`), so known outcomes are attributable.
- There is no incumbent representation of "effect unknown/partial" on the selected route; the runtime classifies a throw as "invoked" (13752-13754) and returns an error result, which reads as a definitive failure even though the external effect may have landed.
- Honest-status boundary that exists: restoration will not style a non-`completed` status as terminal success (sdk-task-history.ts:640 + comment 630-641) — it neither claims success nor forbids re-execution.
- Falsifier: known effect evidence lost, the unknown part flattened into known-no-effect or success, or automatic re-execution permitted without sufficient authority and effect knowledge.
- Limits: the real external effect of an unobserved operation cannot be inferred (no arbitrary shell-command replay in this ACT); host-owned terminal settlement (ELM/EAC/TOCA `host-owned-terminal-settlement01.*`) owns terminal presentation for background jobs and is not re-opened.

Classification: **SOURCE_GAP_CANDIDATE** (documented contract limitation: the selected route cannot report a partial/indeterminate effect).

## A4 — Persisted transcript/readback versus authority

Question: which exact facts can be joined from a real storage readback to their original occurrence/revision and authoritative settlement, and which cannot?

- Readback route: `SdkTaskHistory.getClineMessages` (sdk-task-history.ts:614) → `host.readMessages(taskId)` (625) → `sdkMessagesToClineMessages` (626); `getSessionStatus` (685-691) exposes the persisted status. `SdkTaskHistory` is constructible with injected options in existing tests (sdk-cloud-session-coordinator.test.ts:464) — an isolated readback fixture is feasible with existing dependency injection and a disposable data directory.
- Joins that ARE possible: `tool-result` part → `toolCallId` → occurrence identity; session `status` → terminal vs unknown outcome; `finalTurnCompleted` only on `"completed"`.
- Joins that are NOT available: admission fact (never persisted), approval/revision (never persisted; must never be reconstructed from the transcript), authoritative settlement, provenance of the observation, effect receipt.
- HAA-01-C2 residue I3 is PARTIAL precisely because the fixture mocks `@core/storage/disk.saveClineMessages`; production source contains no such call in `sdk-message-coordinator.ts` (SI-13) — a mock save is not a readback.
- Positive control: an ordinary persisted result read through the real selected storage route in an isolated fixture.
- Falsifier: reconstructed state asserts a terminal effect/authorization not supported by the persisted identity and observation, or presents a lost result as a safe retry.
- Limits: no new storage/schema; crash/power-loss durability not claimed; restart readback of the SDK messages file not exercised in this ACT.

Classification: **SOURCE_SUPPORTED_AT_BOUNDARY** for the honest unknown-outcome styling (`finalTurnCompleted` only on `"completed"`); **SOURCE_GAP_CANDIDATE** for the isolated real readback that would settle HAA-01's I3 residue.
