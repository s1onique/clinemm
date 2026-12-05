# W1.3 — Request-time authority trace and observation limits

## The authoritative request boundary

The closest safely observable production boundary for a model-visible intervention is
the **`AgentModelRequest` handed to the provider transport**. Two seams exist for
observing it without a live provider:

1. **Assembly seam (static).** `buildClineSystemPrompt(...)`
   (`sdk/packages/shared/src/prompt/cline.ts:152`) returns the exact `systemPrompt`
   string that the runtime later puts on the request. Every base-prompt mechanism
   (M01–M08) is fully observable here, in-process, with no network and no provider.
   Production callers of this function (all read directly):
   - `apps/vscode/src/sdk/cline-session-factory.ts:1499` (VS Code extension)
   - `sdk/packages/core/src/services/local-runtime-bootstrap.ts:176` (SDK bootstrap)
   - `sdk/packages/core/src/cron/runner/cron-runner.ts:686` (cron)
   - `sdk/packages/core/src/extensions/tools/team/subagent-prompts.ts:13,33` (team/subagent)
   - `apps/cli/src/runtime/prompt.ts:26` (CLI)
   - `apps/examples/desktop-app/sidecar/chat-session.ts`
2. **Dispatch seam (dynamic).** `sdk/packages/agents/src/agent-runtime.ts` builds the
   request (`systemPrompt:` at :2582 and :6563, `projectActiveBoundedObjective` at
   :4023) and the `beforeModel` hook bag appends bounded messages
   (`apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts:57`).
   The deterministic `ScriptedModel` fixtures used across ~40 existing test files
   capture `request.systemPrompt` and `request.messages` directly, so M10–M15 and
   M19 are observable at this seam without a provider.

## Live outbound observation — what is and is not available

| Surface | Availability | Note |
| --- | --- | --- |
| `AgentModelRequest.requests` capture via scripted models | **AVAILABLE** | In-process, deterministic. Used by the existing witness suites. |
| `sdk/packages/llms/src/providers/provider-request-capture.ts` | **AVAILABLE** | Writes the actual provider request to disk (`*.ai_sdk_prompt.<n>.provider-request.json`) when the capture is enabled. Referenced by the bounded-objective module header as the live witness artefact. |
| `sdk/packages/llms/src/providers/prefix-forensics-capture.ts` | **AVAILABLE** | Prefix forensics capture over the same request shape. |
| Exact outbound wire bytes for a live trial | **AVAILABLE ONLY WITH A LIVE PROVIDER** | Requires an authorised model route; `~/.cline/data/secrets.json` carries OpenRouter/OpenAI/MiniMax keys (W0.3). |

**Recorded limitation.** For this ACT's static inventory, the request contents were
established from the assembly and dispatch seams, not from a captured live provider
request. The assembly seam returns the exact string the runtime places on the request
(the runtime copies `config.systemPrompt` verbatim — `agent-runtime.ts:2582`,
`:6563`), so the claim "this text is model-visible" is source-backed. It is NOT a
claim that a specific captured outbound file was observed for these mechanisms. Any
future live qualification must bind the captured request file by SHA-256.

## Configuration surfaces that already exist (W2 preference order 1)

| Mechanism | Existing configuration surface | Default |
| --- | --- | --- |
| M06 rules | rule records (enabled/disabled per rule) | enabled rules included |
| M08 preferred language | `preferredLanguage` global setting | default language (no append) |
| M12 R1 stagnation | `executionStagnationPolicy.enabled` | `true` in Act mode (VS Code host), threshold 5, allowance 2 |
| M13 R2 bounded objective | `boundedObjectivePolicy` | ABSENT (dogfood opt-in only) |
| M16 operator checkpoint | `hooksEnabled` + `beforeModelCheckpointEnabled` | disabled |
| M20 output-exhaustion override | `recoveryOutputOverridePolicy.enabled` | `false` |

**Finding that shapes W2:** the only *already-supported configuration surface* that
selects a bounded, purely advisory cognitive intervention is **M12** (the R1
execution-stagnation corrective instruction). Every other pure-cognitive mechanism
(M01's methodology clauses, M02's planning prescription, M09's batching prescriptions,
M11's decomposition guidance) is baked into a prompt string or a tool description with
no clause-level seam. This is the central feasibility fact for the experiment.

## Authority summary for the candidate ablation set

| Mechanism | Carries authority? | Carries verification authority? | Carries unique task facts? | Changes runtime state semantics if removed? | Removable in isolation today? |
| --- | --- | --- | --- | --- | --- |
| M12 R1 stagnation notice | No | No | No | No (run-scoped internal counter) | **YES** — `executionStagnationPolicy.enabled=false` |
| M11 TWL decomposition guidance | No | No | No | No | No — mixed string, needs a seam |
| M09 tool batching prescriptions | No | No | No | No | No — baked into tool descriptions |
| M01 Act methodology clauses | No | No | No | No | No — mixed constant, needs a seam |
| M02 Plan planning prescription | No | No | No | No | No — mixed constant, needs a seam |
