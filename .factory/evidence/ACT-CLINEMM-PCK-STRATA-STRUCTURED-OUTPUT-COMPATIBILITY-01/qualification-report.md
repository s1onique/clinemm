# ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 — Qualification Report

**Date:** 2026-11-29
**Authority:** Factory Work Ledger — LEDGER_AUTHORITATIVE
**Continuation of:** CMP-04 (the accepted PCK protocol-conservation repair is NOT reopened)
**Exit disposition:** `SOURCE_PROVIDER_COMPATIBILITY_READY_FOR_DOGFOOD`

---

## 0. Terminal correction pass (C1: GO)

Scope of this pass: **candidate A is accepted**, the server compatibility failure is
reproduced, and **candidate selection, the accepted protocol repair and the publication
architecture are NOT reopened**. The pass corrects the claim boundary (W2), strengthens one
transport witness and the RED terminal predicate (W3), and rebinds the ledger evidence (W4).
W1 records the confinement finding for the retained three-line implementation.

### 0.1 W1 — Policy confinement: the tools guard cannot reach a non-PCK request

Every production producer of the request's inference policy, and every caller of
`buildRequestInferencePolicyPatch`:

| Layer | Producer / caller | Reach |
|---|---|---|
| `ProviderConfig.inferencePolicy` | `applyPckInferencePolicy` (`inference-policy.ts`) — **the only production producer** | PCK checkpoint seam only |
| `ProviderConfig.inferencePolicy` | `scripts/pck-input-recon.compare.ts` | offline recon script; never a production request |
| `GatewayStreamRequest.inferencePolicy` | `buildGatewayRequest` (`compat.ts`) spreads `config.inferencePolicy` — the only wire producer | passes the policy through |
| `response_format` wire field | `buildRequestInferencePolicyPatch` | `target === "openai-compatible"` only |
| `applyPckInferencePolicy` callers | `local-runtime-host.ts` checkpoint path only (plus scripts/tests) | after `resolvePckInferencePolicy` |

`resolvePckInferencePolicy` must APPLY before the policy exists at all, and it requires **six**
gates: `purpose === "pck"`, PCK feature enabled, explicit env opt-in with the exact policy id,
exact allowlisted model id (`qwen3.8-flash-next-q2_0`), exact compatible provider id
(`openai-compatible`).

**Conclusion (existing authority, not a new subsystem):** the new tools guard can only fire on
a request that ALREADY carries the explicit PCK policy — i.e. the authorized PCK Qwen/Strata
route. Confinement is therefore already established by the existing policy authority; the
three-line implementation is retained unchanged and no narrowing was added. The producer is
pure (it returns a NEW configuration), so the policy cannot leak into an unrelated request that
reuses the same configuration object. There is no other explicit response-format policy in the
repository (`json_object` exists only in the policy's own type/constant), so no unrelated
explicit response-format policy is affected.

Witness: the `W1` case in `pck-strata-structured-output-compatibility.test.ts` pins all six
gates, the single admissible resolution, producer purity and the single frozen response-format
constant.

### 0.2 W2 — Corrected cache-prefix evidence boundary

`cache-prefix-injection-proof.py` compares `json.dumps(messages)` — the **serialized message
array**. It does not render a prompt and it does not tokenize. The corrected boundary:

| Claim | Status |
|---|---|
| Initial system-message modification | **ESTABLISHED** |
| Serialized-message common prefix | **67 characters** (serialized characters, not tokens) |
| Actual rendered-token prefix equality | **NOT_ESTABLISHED** |
| Engine cache residency and reuse | **NOT_EXECUTED** |

No tokenizer or chat-template rendering harness was built for this pass, and none is claimed.
The rejection of server-side schema injection rests only on the ESTABLISHED facts — the
injection modifies the initial system message (`messages[0]`), and that message is the first
element of the serialized array — and NOT on rendered-token equality or on cache behavior.
The client-side omission removes `response_format` from the wire and leaves the client's
messages unchanged, so it performs no injection at `messages[0]`; **exact ordinary/PCK
rendered-prefix equality is not claimed**. Candidate A remains selected. Actual cache behavior
remains under CMP-04.

### 0.3 W3 — Strengthened transport witness

`RT.5` (`pck-real-transport.test.ts`) reuses the existing real PCK production transport fixture
and closes the seam between the previously disconnected components. It composes the B' request
through the real route selection, drives the ACTUAL PCK attempt (`runPckAttempt`) through real
summary generation (`generateSummary`) and the actual provider handler (`createHandlerAsync`),
and substitutes only the HTTP boundary with a stream that returns a model-generated tool call.
In ONE execution it asserts: exactly **one** physical fetch, the tool call observed, the
parent's executor **never ran**, the attempt rejected as `tool_call_attempted`, and **zero**
records published.

The isolated witnesses (W4.8 transport-level, W4.8b attempt-level) are retained, but their
disconnected executor counter does **not** independently establish end-to-end non-execution;
RT.5 is the end-to-end witness.

The server RED terminal predicate is strengthened: it now requires **HTTP 400**, the **exact**
rejection message, and **both** HTTP 200 positive controls. Re-executed against the deployed
revision `7ad7c531d`: `RED_REPRODUCED`, exit 0.

### 0.4 W4 — Ledger correction

The admissible compatibility evidence is bound to the PCK structured-output compatibility
acceptance criterion — not to the durable-next-action criterion. CMP-04 stays **in_progress /
pending**; CMP-04's live correlated capture and `PCK_KNOWLEDGE_QUALITY` remain
**NOT_EXECUTED**.

---

## 1. The live specimen

| Field | Value |
|---|---|
| Installed extension | `4.1.26-eb62bcede` |
| Session | `1795978918020_utepu` |
| Decision | `1795978918020_utepu#49#48` |
| Preparation request | `req_k0tOyEKL` |
| Provider / model | `openai-compatible` / `qwen3.8-flash-next-q2_0` |
| PCK route | `b_prime` |
| Inference policy | `qwen-strata-v1` |

Extension-host log (`~/.vscodium-roz/user-data/logs/20261129T220140/window1/exthost/output_logging_20261129T220141/1-Cline.log`):

```
19:11:41.151Z DEBUG Pre-compaction knowledge checkpoint attempt
19:11:41.227Z ERROR [ai-sdk] provider error AI_APICallError: structured response_format with tools/MCP is not supported
19:11:41.228Z LOG Pre-compaction knowledge checkpoint produced no accepted record
19:11:41.230Z DEBUG Agentic compaction summarizer diagnostics
19:12:10.259Z LOG Context compaction completed
```

Terminal capture (`~/.vscodium-roz/cline-data/pck-prefix-capture/pck-prefix-capture.jsonl`), read
verbatim from the operator's machine:

```json
{"capturedAt":"2026-11-29T19:12:10.330Z","sessionId":"1795978918020_utepu",
 "decisionId":"1795978918020_utepu#49#48","preparationRequestId":"req_k0tOyEKL",
 "lastDispatchedRequestIdAvailable":false,"pckLogicalRequestId":"1795978918020_utepu#49#48#b_prime",
 "route":"b_prime","providerId":"openai-compatible","modelId":"qwen3.8-flash-next-q2_0",
 "purpose":"pck","resolvedInferencePolicyId":"qwen-strata-v1","extractionOutcome":"failed",
 "failureReason":"provider_failure","gateAdmittedRecordCount":0,"projectedRecordCount":0,
 "committedRecordCount":0,"runCohortId":"4c3036a9b45d1346"}
```

The previous `AI_MissingToolResultsError` did NOT recur. D1/D2/D3 are NOT reopened.

---

## 2. W1 — Reconnaissance: the actual request shape

The PCK's structured-output path is:

```
inference-policy.ts  (QWEN_STRATA_V1_PARAMETERS.responseFormat = { type: "json_object" })
  -> compat.ts  buildGatewayRequest()      -> GatewayStreamRequest.inferencePolicy
  -> provider-options.ts  buildRequestInferencePolicyPatch()
  -> openai-compatible adapter               -> wire body: response_format
```

The B' route adds the PARENT's visible tool schema to the same request:

```
runtime.ts  executePckAttempt()
  -> prefix-preserving-request.ts  composePrefixPreservingRequest()  -> { messages, tools }
  -> local-runtime-host.ts  knowledgeCheckpoint.generate()            -> generateSummary({ messages, tools })
```

So the **actual serialized request** carries, simultaneously:

| Wire field | Value | Source |
|---|---|---|
| `tools` | the parent's provider-visible tool schema | B' route (`composePrefixPreservingRequest`) |
| `tool_choice` | absent (the request asserts none) | — |
| `response_format` | `{"type":"json_object"}` | `qwen-strata-v1` policy |
| extraction suffix | ONE appended user message | `buildExtractionSuffix` |
| system message | the parent's, verbatim | `assembleParentRequestAuthority` |
| provider / model | `openai-compatible` / `qwen3.8-flash-next-q2_0` | summarizer config resolution |
| physical dispatch boundary | the openai-compatible adapter's HTTP body | `ai-sdk.ts` |

That combination — `tools` **and** `response_format` — is exactly what the endpoint refuses.


---

## 3. W2 — RED: reproduced against the DEPLOYED endpoint source

**The deployed source revision was recovered** (the main checkout has no `serve/server.py`;
the server lives in `terminal/serve/` on `main`, and the deployed worktree is
`.act-worktrees/kurchatov-original` at revision `7ad7c531d`).

The rejection seam, `Kurchatov/.act-worktrees/kurchatov-original/serve/server.py:7573-7574`:

```python
messages, validator = prepare_format(req.get("response_format"), messages)
if validator is not None and (tools or req.get("strata_mcp")):
    raise ValueError("structured response_format with tools/MCP is not supported")
```

The reproduction drives the **REAL server handler** with a **mock engine** (no live inference):
artifact `red-reproduction-deployed-server.py`, output `red-reproduction-output.txt`.

```
CASE 1: response_format + client tools  (the live PCK B' shape)
[strata] 400 invalid request: structured response_format with tools/MCP is not supported
HTTP 400
{"error": {"type": "invalid_request_error",
           "message": "structured response_format with tools/MCP is not supported"}}

CASE 2: response_format WITHOUT tools  -> HTTP 200
CASE 3: client tools WITHOUT response_format -> HTTP 200

VERDICT
case1 (tools+response_format) rejected with the observed sentence: True
case2 (response_format only) accepted: True
case3 (tools only) accepted: True
RED_REPRODUCED
```

The observed sentence is produced **by the endpoint's own handler**, for the actual PCK
request shape, and it is **not** reproduced for `response_format` alone or for tools alone.
This is an executed server reproduction, not an injected synthetic error.

### The upstream repair is NOT in the deployed revision

`git merge-base --is-ancestor 1956aa16c 7ad7c531d` -> **NOT in the deployed revision**.

Commit `1956aa16c` — *"chat completions: allow response_format with tools, as /v1/responses
does (#4756)"* (the Strata analogue of the operator's cited PR #2397) — is present in
`main` (and in `.act-worktrees/kurchatov-integration`), and changes exactly two lines:

```diff
-            messages, validator = prepare_format(req.get("response_format"), messages)
-            if validator is not None and (tools or req.get("strata_mcp")):
-                raise ValueError("structured response_format with tools/MCP is not supported")
+            messages, validator = prepare_format(req.get("response_format"), messages, with_tools=bool(tools))
+            if validator is not None and req.get("strata_mcp")):
+                raise ValueError("structured response_format with MCP is not supported")
```

It is **not** assumed merged and **not** assumed applicable to the deployed fork; the
deployed revision was read directly.

---

## 4. W3 — The selected solution: candidate A (PCK-local, no provider-native response_format)

Candidate **A** is preferred because the PCK's structured-output authority is already
**entirely local and host-owned**:

| Authority | Location |
|---|---|
| The REQUIRED JSON shape, stated to the model | `PREFIX_PRESERVING_EXTRACTION_CONTRACT` (`prefix-preserving-request.ts`) — already states *"Return ONLY a JSON object of the form: ..."* |
| Local JSON parsing | `extractCheckpointJson` (`model-request.ts`) |
| Proposal extraction | `extractCheckpointProposals` (`model-request.ts`) |
| Closed-vocabulary schema validation | `validateClosedProposalShape` (`publication-gate.ts`) |
| Reference membership, assurance bounding, alias minting | `gateClosedProposals` (`publication-gate.ts`) |

**The extraction suffix already supplies sufficient JSON instructions** — it is
contract-equivalent to the legacy system prompt and carries the full closed vocabulary.
No new parser, no new schema subsystem, no inference-policy framework and no server
compatibility layer was added.


### THE REPAIR (the smallest one)

`sdk/packages/llms/src/providers/routing/provider-options.ts` —
`buildRequestInferencePolicyPatch()` now omits the `response_format` wire field **only**
when the request carries client tools:

```ts
if (request.tools !== undefined && request.tools.length > 0) {
    return undefined;
}
```

The condition is the request's OWN tools, which is precisely the condition the endpoint
applies to the tools it received. The legacy PCK route carries no tools, so its request
still carries the constraint and is byte-identical to the pre-ACT shape.

### The preserved properties

| Property | Status |
|---|---|
| Parent tool schema | **Preserved** — the tools are on the wire, unchanged |
| Existing system prompt | **Preserved** — carried verbatim, untouched |
| Tested protocol closure and content conservation | **Preserved** — untouched |
| Provider / model authority | **Preserved** — the policy's model and provider are unchanged |
| Narrowed source-reference authority | **Preserved** — the gate is untouched |
| Authorized private-reasoning visibility | **Preserved** — untouched |
| Existing knowledge schema and publication semantics | **Preserved** — the gate is untouched |
| Tools removed to satisfy the API | **No** — the tools stay |
| JSON / schema / source-reference validation weakened | **No** — the gate is untouched |
| Tools executed during PCK | **No** — the schema carries no executor; the attempt rejects `usedTools` |
| A second physical inference attempt | **No** — one attempt, one physical request |
| Cache preservation claimed from equivalent message content alone | **No** — see below |

### WHY SERVER-SIDE SCHEMA INJECTION WAS REJECTED (the decisive finding)

`prepare_format` injects the schema directive into the **system message**:

```python
if messages and messages[0].get("role") == "system":
    messages[0]["content"] = content + "\n\n" + directive
else:
    messages.insert(0, {"role": "system", "content": directive})
```

`messages[0]` is the **FIRST serialized element**. The proof, executed against the deployed
source (`cache-prefix-injection-proof.py`, output `cache-prefix-injection-output.txt`):

```
SERIALIZED-MESSAGE common prefix: 67 characters
serialized ordinary array length: 200 characters
serialized injected array length: 681 characters
initial system message (first serialized element) modified: True
rendered-token prefix equality: NOT_ESTABLISHED
engine cache residency and reuse: NOT_EXECUTED
SERVER_INJECTION_MODIFIES_THE_INITIAL_SYSTEM_MESSAGE
```

**The corrected boundary (see §0.2):** the server-side injection **modifies the initial system
message** and truncates the **serialized-message** common prefix from 200 to 67 characters. It
does **not** establish a rendered-token prefix change — no tokenizer or chat template was
executed — and it does **not** execute any cache. The rejected-repair conclusion therefore rests
on the ESTABLISHED fact that the injection writes into `messages[0]`, the first element any
rendering must place earliest; that is a strictly weaker — and sufficient — claim than “an early
rendered token prefix is altered”.

The client-side omission does not write into any message: the constraint never reaches the wire
and the client's messages stay byte-identical to the parent's serialized messages. Exact
ordinary/PCK **rendered-prefix** equality is **NOT_ESTABLISHED** and is not claimed.

**Candidate A remains selected: it is the only candidate that removes the compatibility conflict
without removing the parent's tools, without server-native schema injection, and without
trading away the (serialized) message identity the B' route depends on.**

Because candidate A was implemented, **no Kurchatov repository was modified** and no
Kurchatov handoff is required. The endpoint-side upstream repair remains the endpoint
owner's business and is recorded as a knowledge reference below.


---

## 5. W4 — Focused qualification (13 focused witnesses + 1 end-to-end transport witness)

Artifact: `sdk/packages/core/src/extensions/context/precompaction-knowledge-checkpoint/pck-strata-structured-output-compatibility.test.ts`

The transport is the REAL one (`createHandlerAsync` -> gateway -> `buildAiSdkStreamConfig`
-> the openai-compatible adapter -> the WIRE BODY). Only the HTTP boundary is substituted.
No network, no inference.

| # | Requirement | Witness | Result |
|---|---|---|---|
| 0 | The tools guard is confined to the authorized PCK Qwen/Strata route | W1 — all six policy-resolution gates, the single admissible resolution, producer purity, and the single frozen response-format constant | PASS |
| 1 | Exact rejected request shape reproduced | W4.1 — the legacy shape keeps `response_format`; the B' shape carries the tools and drops the constraint | PASS |
| 2 | Corrected request reaches the recording transport boundary | W4.2 — the body reaches the endpoint with `reasoning_effort`, `temperature`, `max_tokens`, `model`, `stream` intact | PASS |
| 3 | Parent tool schema and system prompt conserved | W4.3 — the OpenAI-shaped tool triple is byte-identical; the system prompt is on the wire | PASS |
| 4 | Valid JSON knowledge passes the existing admission rules | W4.4 — one record admitted by the existing gate | PASS |
| 5 | Malformed JSON cannot publish knowledge | W4.5 — the local parser yields `undefined`; zero records published | PASS |
| 6 | Schema-invalid JSON cannot publish knowledge | W4.6 — `ATOM_NOT_IN_CLOSED_VOCABULARY`; zero records | PASS |
| 7 | Unauthorized source references remain rejected | W4.7 — `REFERENCE_NOT_CANONICAL`; zero records | PASS |
| 8 | Unexpected model-generated tool calls do not execute | **RT.5 is the end-to-end witness**: the REAL B' route selection, the ACTUAL `runPckAttempt`, real `generateSummary`, the actual provider handler and an injected fetch returning a model tool call — exactly ONE physical fetch, the call observed, `tool_call_attempted`, ZERO records, and the parent's executor never ran. W4.8 (transport observes the call) and W4.8b (attempt authority rejects `usedTools`) are retained as ISOLATED witnesses; their disconnected executor counter does **not** independently establish end-to-end non-execution. | PASS |
| 9 | Exactly one logical PCK attempt; no additional physical inference | W4.9 — exactly ONE physical request; RT.5 — exactly ONE physical fetch through the real attempt | PASS |
| 10 | Ordinary compaction remains unaffected | W4.10 — an ordinary request keeps the pre-ACT body byte for byte | PASS |
| 11 | Existing failed-attempt capture remains functional and DEFAULT_OFF | W4.11 — enabled only by an explicit `"1"` | PASS |
| 12 | The repair does not weaken the gate | W4.4–W4.7 — the gate is untouched and still rejects | PASS |

```
✓ src/extensions/context/precompaction-knowledge-checkpoint/pck-strata-structured-output-compatibility.test.ts (13 tests)
✓ src/extensions/context/precompaction-knowledge-checkpoint/pck-real-transport.test.ts (5 tests, including RT.5)
 Test Files  2 passed (2)
      Tests  18 passed (18)
```

### Regression qualification

| Suite | Result |
|---|---|
| All PCK test files (`precompaction-knowledge-checkpoint/`) | **29 files / 249 tests PASS** |
| `sdk/packages/llms` `provider-options.test.ts` | **149 tests PASS** |
| `sdk/packages/llms` full suite | 1315 PASS; **4 failures in `ai-sdk.test.ts` — PRE-EXISTING** (reproduced identically with this ACT's changes stashed) |
| `sdk/packages/core` full suite | 6660 PASS; 116 failures, **all in unrelated areas** (composio, bash executor, git hooks, hub server, macOS seatbelt) — **zero PCK failures**; the 4 `ai-sdk` failures and the 48 pre-existing typecheck diagnostics are reproduced identically on the pristine tree |
| Dedicated RED configs (`pck-prefix-preserving`, `pck-publication-authority`, `pck-closed-publication`) | **Identical failure counts before and after this ACT** — the RED receipts are unaltered |
| Typecheck `sdk/packages/llms` | **CLEAN** (exit 0) |
| Typecheck `sdk/packages/core` | 48 diagnostics, **identical with the changes stashed** — **0 new**; **none** in the touched files |

---

## 6. W5 — Handoff and claim boundary

Recorded through CMP-04 in the canonical ledger, bound to the item's **PCK structured-output
compatibility** acceptance criterion:

- **Evidence** `FWL-IECR-CMP-04-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-CORRECTION-01` — this
  corrected qualification artifact (the RED reproduction with the strengthened terminal
  predicate, the corrected cache-prefix boundary, the 13 focused witnesses and the end-to-end
  `RT.5` witness), bound to the PCK structured-output compatibility criterion. The predecessor
  `FWL-IECR-CMP-04-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01` is **conserved** with its
  durable-next-action association **WITHDRAWN** — the evidence was not deleted.
- **Knowledge** `FWL-IECR-CMP-04-PCK-STRATA-DEPLOYED-SERVER-REVISION-01` — the deployed endpoint
  revision and the exact rejection seam.
- **Knowledge** `FWL-IECR-CMP-04-PCK-STRATA-UPSTREAM-REPAIR-ABSENT-01` — the upstream repair and its
  absence from the deployed revision (corrected to the serialized-message boundary).

### The retained separate findings

| Finding | Ledger record | Status |
|---|---|---|
| November 26 deadline-like failure | `EPIC-CLINEMM-IECR__ACT-CLINEMM-PCK-NOV26-DEADLINE-LIKE-FAILURE-01` | **RETAINED SEPARATELY — not merged into this result** |
| November 29 post-compaction cache-recovery penalty | `EPIC-CLINEMM-IECR__ACT-CLINEMM-PCK-NOV29-COMPACTION-LATENCY-PENALTY-01` | **RETAINED SEPARATELY — not merged into this result** |

### The claim boundary (corrected)

- **Actual PCK cache reuse remains UNQUALIFIED.** This ACT establishes that the request is now
  ACCEPTED by the endpoint and that the client-side omission removes the constraint from the
  wire while leaving the client's serialized messages unchanged. It establishes **NOTHING**
  about rendered-token prefix equality, engine cache residency, cache reuse or latency.
- The `>=95%` reuse and `<15s` prefill figures remain **PROPOSED TARGETS**, not measurements.
- **PCK_KNOWLEDGE_QUALITY remains NOT_EXECUTED.**
- CMP-04 remains **in_progress / pending**. Its live correlated parent/PCK capture is still the
  open obligation, and actual cache behavior remains under it.
- The accepted protocol-conservation repair is **not reopened**; candidate selection and the
  publication architecture are **not reopened**.

### Constraints honoured

- No forced compaction.
- No live-provider experiment during implementation (the endpoint was exercised through its
  own handler with a mock engine only).
- No Kurchatov modification.
- No new tokenizer or rendering harness; no rendered-prefix equality claim.
- No VSIX build.
- No unrelated cleanup and no unrelated full-repository suite rerun.
- No Factory or Leamas development beyond the canonical ledger records required by W4.

---

## 7. Exit

```
SOURCE_PROVIDER_COMPATIBILITY_READY_FOR_DOGFOOD
```

The next bounded step is the ordinary dogfood qualification of CMP-04's correlated
parent/PCK capture over ordinary operational traffic. That step is NOT performed here.

### Terminal-correction gates

| Gate | Result |
|---|---|
| Focused PCK suite (`precompaction-knowledge-checkpoint/`) | **29 files / 249 tests PASS** |
| `provider-options.test.ts` | **149 tests PASS** |
| Deployed-server RED (strengthened predicate, revision `7ad7c531d`) | **RED_REPRODUCED — exit 0** |
| Cache-prefix witness (serialized boundary) | **exit 0** |
| Typecheck (touched packages) | see §5 — zero new diagnostics in the touched files |
| Biome hygiene (touched files) | **CLEAN** |
| Native ledger validation | **PASSED** |
| Ledger projection `--check` | **no drift** |

The committed source HEAD is recorded on the ledger evidence record's `source-head` field, not
inside this file: a file cannot contain the hash of the commit that introduces it.
