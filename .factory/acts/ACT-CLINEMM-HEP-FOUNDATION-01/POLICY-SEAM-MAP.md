# POLICY-SEAM-MAP.md

**ACT:** `ACT-CLINEMM-HEP-FOUNDATION-01` (W1 — production policy-seam reconnaissance)
**Repository:** `main` @ `74d8597e203f406c6088e23c85ad62a29924baee` (tree `ce572af61a5d39025f375d7f86a8387e607d2079`)
**Method:** read-only inspection of production source. Every row cites the actual symbol and file that owns the decision.

---

## 0. How to read this map

Each candidate hook is reported with the ACT's required attributes: caller/callee, decision
ownership, execution ownership, authoritative input, existing heuristic, constraints and
invariants, existing tests and diagnostics, sync/async evaluation, observable/replayable
status, perturbation risk (timing/state/request cardinality), whether the acting agent can
modify the installed host or verifier, bypass paths, and state visibility class
(`source-observable` / `runtime-observable` / `unavailable`).

No telemetry field was invented to compensate for missing evidence. Where a fact is not
observable, it is recorded as `unavailable`.

---

## 1. Candidate inventory

### 1.1 `context.compaction` — whether and when to compact

| Attribute | Finding (source evidence) |
|---|---|
| Production caller | `createContextCompactionPrepareTurn()` — `sdk/packages/core/src/extensions/context/compaction.ts:1117`; installed by `createCompactionStateAwarePrepareTurn` (`compaction.ts:2632`) and `createImportedHistoryCompactionPrepareTurn` (`compaction.ts:2229`). It is the `ContextPipelinePrepareTurn` (`compaction.ts:371`) handed to the agent runtime. |
| Decision callee | The decision is **inline arithmetic**, not a named function: `const shouldCompact = requestInputTokens >= requestTriggerTokens;` — `compaction.ts:1347`. `requestTriggerTokens = maxInputTokens * COMPACTION_TRIGGER_RATIO` (`compaction.ts:1340`). |
| Decision ownership | `compaction.ts` (the seam that owns compaction eligibility). `maxInputTokens` derives from `resolveEffectiveMaxInputTokens` (`compaction-shared.ts:111`) → `applyUserContextCeiling` (`compaction-shared.ts:164`) → underestimate scaling by `MAX_INPUT_UNDERESTIMATE_FACTOR` (`compaction.ts:1330`). |
| Execution ownership | The same seam, *after* the decision: `if (effectiveMode === "auto" && !shouldCompact) { return undefined; }` — `compaction.ts:1562`. Consequence = the compaction strategy runner and summary generation. |
| Authoritative input | `context.messages`, `context.apiMessages`, `context.model.info.maxInputTokens/contextWindow`, `context.previousRequestInputTokens`, `context.overflowRecovery`, `context.userContextCeiling`, `context.iteration`, `context.preparationRequestId`. |
| Existing heuristic | Hardcoded ratio policy: `COMPACTION_TRIGGER_RATIO = 0.9`, `CONTEXT_WINDOW_INPUT_RATIO = 0.9`, `DEFAULT_MAX_INPUT_TOKENS = 128_000`, `DEFAULT_TARGET_RATIO = 0.7`, `DEFAULT_PRESERVE_RECENT_TOKENS = 20_000` (`compaction-shared.ts:16-35`). Fail-safe: with an unknown model limit in `auto` mode the seam returns `undefined` (no compaction) — `compaction.ts:1305-1312`. |
| Constraints & invariants | (a) an unknown model limit is **not** evidence that the request is full; (b) the user ceiling may only *reduce* capacity; (c) the underestimate scaling is deliberately conservative and capped; (d) PCK generation eligibility is owned by this seam and must not be perturbed; (e) no automatic provider retry and no extra provider request may be introduced (PCK physical-cardinality contract, W0 §5). |
| Existing tests / diagnostics | `sdk/packages/core/src/extensions/context/compaction.decision-capture.conservation.test.ts` (runs the **real** seam armed vs disarmed and asserts identical observable behaviour), `compaction.decision-capture.matrix.test.ts`, `compaction.context-budget-authority.cmp09.test.ts`, `compaction.estimator-parity01.test.ts`, `compaction.live.test.ts`. Diagnostics: `modelBehaviorTraceSink.onCompactionDiagnostics` publishing `shouldCompact`, `compactionInitiated`, `requestInputTokens`, `requestTriggerTokens`, `maxInputTokens`, `decisionOrdinal`, `inputBudgetSource` (`compaction.ts:1414-1533`); `latency-trace.ts:310` carries `shouldCompact`; private capture `captureCompactionDecisionCandidate` (`compaction.ts:1006`) is one-way, failure-isolated, env-armed (`compaction-candidate-capture.ts:63,138`). |
| Sync/async | The **decision** is synchronous within an `async` prepare-turn function; the function is `async` only because downstream compaction/PCK work is. The decision allocates no I/O. |
| Observable & replayable? | **Yes.** The decision is already published verbatim to an existing observation channel (`onCompactionDiagnostics`) with the exact inputs that produced it. The capture path is explicitly one-way: "nothing is read back into the runtime, so it cannot influence the request, the dispatch or the run" (`compaction.ts:1546-1549`). |
| Perturbation risk | **Low but non-zero.** A naive observer re-running the production `MessageBuilder` would perturb it — the builder is STATEFUL. The existing conservation test exists because of this. An observer that only *reads already-computed values* is safe; that is the established production pattern ("PUBLISHED here, not recomputed"). |
| Agent-modifiable? | **Repository-wise yes, authority-wise no.** The acting model can edit repository source, but the installed extension bundle is the authority and is not editable by the model at runtime. See the W7 threat model. |
| Bypass paths | `manual` and `overflow_recovery` modes deliberately proceed to real work **whatever `shouldCompact` says** (`compaction.ts:1527`, `:1560`: `compactionInitiated: effectiveMode !== "auto" || shouldCompact`). A policy speaking only for `auto` cannot influence manual/overflow paths — a **mandatory host-side guard**, not a policy concern. |
| State visibility | `source-observable`: every field in the input list is present in the source-level input contract. `runtime-observable`: the decision values are published at runtime. `unavailable`: "active experiment status" and "work-boundary status" — **neither exists as a production concept at this seam**; they are not invented here (see §3.3). |

### 1.2 `context.retention` — which information must remain visible

| Attribute | Finding |
|---|---|
| Production caller / callee | `compaction-shared.ts` helpers used by the compaction strategies: `findLatestSummaryIndex` (`:607`), `findFirstUserMessageIndex` (`:574`), `findLastTurnStartIndex` (`:585`), `findLastAssistantIndex` (`:596`), `translateRequestBudgetToMessages` (`:634`), plus `sdk/packages/core/src/extensions/context/bounded-evidence-contract/source-prefix.ts`. |
| Decision ownership | `compaction-shared.ts` + the bounded-evidence-contract module. |
| Execution ownership | The compaction strategies (`basic-compaction.ts`, `agentic-compaction.ts`, `summarize-conversation.ts`). |
| Authoritative input | Message array, `preserveRecentTokens` (`DEFAULT_PRESERVE_RECENT_TOKENS = 20_000`), source-bound evidence records. |
| Existing heuristic | Hardcoded token-tail retention (`compaction-shared.ts:634-660`). |
| Constraints & invariants | The **bounded evidence contract** and the *stable prefix* repair are protected invariants (`compaction.stable-prefix-repair01.test.ts`, `bounded-evidence-contract.test.ts`, `source-bound-evidence*.test.ts`). Retention directly controls what survives compaction — the highest-consequence seam in the repository. |
| Existing tests / diagnostics | `bounded-evidence-contract/`, `source-bound-evidence*.test.ts`, `compaction.stable-prefix-repair01.test.ts`, `compaction.summary-completeness.red01.test.ts`. |
| Sync/async | Synchronous. |
| Observable & replayable? | Partially — the retained set is observable after the fact, but there is **no single decision record published at the boundary** (unlike compaction, which publishes `shouldCompact`). |
| Perturbation risk | **High.** Retention changes what the model sees; a policy that influenced it would change evidence authority. |
| Agent-modifiable? | Repository-wise yes. |
| Bypass paths | The evidence-continuity / source-prefix guarantees run *below* retention and can re-admit material regardless. |
| State visibility | `source-observable` for the message array and budget; the "which must remain visible" decision itself has **no published boundary record** — `unavailable` as a first-class observable. |

### 1.3 `tool.output.admission` — which result content enters model context

| Attribute | Finding |
|---|---|
| Production caller / callee | `compaction-shared.ts`: `flattenToolResultContent` (`:380`), `truncateToolResultContentForCompaction` (`:391`), `truncateText` (`:178`). |
| Decision ownership | `compaction-shared.ts` with `TOOL_RESULT_CHAR_LIMIT = 2_000` (`:36`). |
| Execution ownership | The same helper, invoked by the compaction summarizer. |
| Authoritative input | Tool-result content blocks (text / images / documents). |
| Existing heuristic | Fixed 2 000-character truncation. |
| Constraints & invariants | **Strongest evidence-authority constraints in the tree.** PCK compaction evidence continuity (W0 §5) established that tool *output* and tool *input arguments* are structural secret channels; no regex makes an argument-position secret safe. `compaction.tool-result-shape-red.test.ts` guards the shape. |
| Existing tests / diagnostics | `compaction.tool-result-shape-red.test.ts`, `compaction.evidence-fidelity01.test.ts`, `compaction.adjudication-*.test.ts`, `evidence-continuity*.test.ts`, `trusted-tool-labels.ts`. |
| Sync/async | Synchronous. |
| Observable & replayable? | The truncated shape is observable; there is no per-result admission decision record. |
| Perturbation risk | **High** — admission controls what enters model context, i.e. it *is* the evidence boundary. |
| Agent-modifiable? | Repository-wise yes. |
| Bypass paths | `trusted-tool-labels.ts` and `source-bound-evidence.ts` re-derive labels independently of the truncation helper. |
| State visibility | `source-observable` for content; `unavailable` as a decision record. |

### 1.4 `knowledge.retrieval` — which prior knowledge is retrieved

| Attribute | Finding |
|---|---|
| Production caller / callee | `selectTaskConditionedEvidence` (`sdk/packages/core/src/extensions/context/task-conditioned-evidence-selection.ts:218`) and its production entry point `selectTaskConditionedEvidenceAtBoundary` (`:263`). Separate seam: `sdk/packages/core/src/extensions/context/knowledge-checkpoint-probe/checkpoint-seam.ts`. |
| Decision ownership | `task-conditioned-evidence-selection.ts` (`collectEvidenceCandidates` `:624`, `buildRelevanceSignals` `:817`, `relevanceScore` `:990`, `selectEvidence`). |
| Execution ownership | The pre-compaction knowledge checkpoint that consumes the selection. |
| Authoritative input | Canonical messages, `sourceMessageCount` (the persisted boundary), `taskTexts`, `maxFragments`. |
| Existing heuristic | Token-based relevance scoring with a generic tokenizer (`tokenize` `:303`, `splitIdentifierTokens` `:319`), budget `MAX_SELECTED_EVIDENCE_FRAGMENTS = 12` (`:299`). |
| Constraints & invariants | Output must be **record identities / source-bound evidence fragments**, never fabricated evidence objects; canonical-prefix derivation must be identical at all three call sites (stated at `:255-262`). |
| Existing tests / diagnostics | `task-conditioned-evidence-selection*.test.ts` (4 files incl. confidentiality and projection corrections), `knowledge-loss-discriminator/` (oracle, assertions, factual-preservation, answer-adjudicator). |
| Sync/async | Synchronous, pure. |
| Observable & replayable? | **Yes — the cleanest seam in the repository.** Pure function of (messages, boundary, taskTexts); fully replayable from recorded inputs; no I/O, no state, no provider call. |
| Perturbation risk | Low — but it sits *inside* the evidence-authority chain, so any candidate must be observation-only. |
| Agent-modifiable? | Repository-wise yes. |
| Bypass paths | The knowledge-loss discriminator independently audits what survived. |
| State visibility | `source-observable` and `runtime-observable` (the selection result carries `result.selected` fragments). |

### 1.5 `provider.reasoning` — which supported reasoning setting is requested

| Attribute | Finding |
|---|---|
| Production caller / callee | `sdk/packages/llms/src/providers/routing/portable-reasoning.ts`: `resolvePortableReasoning` (`:362`), `hasNativeReasoningControls` (`:388`), `reconcilePortableReasoning` (`:404`), `withoutPortableReasoning` (`:418`); `anthropic-compatible.ts`: `resolveReasoningRoute` (`:295`), `resolveAnthropicReasoningRequestPolicy` (`:326`), `resolveAnthropicCompatibleReasoningBudget` (`:405`); `provider-option-rules.ts` (emits `thinkingBudget`). |
| Decision ownership | `@cline/llms` routing layer. |
| Execution ownership | The provider adapter that serialises the request. |
| Authoritative input | `inferencePolicy.reasoningEffort`, provider id, model capability metadata, transport facts. |
| Existing heuristic | Capability + transport reconciliation (`PORTABLE_REASONING_PROVIDERS`), verbatim `reasoning_effort` forwarding. |
| Constraints & invariants | Provider capability and resource accounting are **explicitly protected** by this ACT; the chain is already the subject of a closed investigation (`ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01`, verdict `NATIVE_EFFORT_ALREADY_CORRECT_LOW_EFFECTIVE`, production delta NONE — W0 §5). |
| Existing tests / diagnostics | `sdk/packages/llms/src/providers/routing/*` suites; the MM-RG-01 chain P0..P6. |
| Sync/async | Synchronous. |
| Observable & replayable? | Yes, but the decision is **far upstream of the provider** and heavily entangled with capability negotiation. |
| Perturbation risk | **High** — reasoning effort directly changes provider cost and behaviour. |
| Agent-modifiable? | Repository-wise yes. |
| Bypass paths | Provider-side defaults when no option is sent. |
| State visibility | `source-observable`; the effective option is `runtime-observable` only after the routing layer runs. |

### 1.6 `twl.scheduling` — which eligible work item is recommended

| Attribute | Finding |
|---|---|
| Production caller / callee | `apps/vscode/src/sdk/task-work-ledger/`: `coordinator.ts` → `findInadmissibleConditions` (`:112`), `contracts.ts` (`TWLItemSpecInput`, `effectRequiresPersistence` `:141`, `snapshotValid` `:168`), `host-verification.ts` (`classifyArtifactAdmissibility` `:476`, `effectiveObservationRoots` `:176`), `activation-policy.ts` (`resolveEffectiveExecutionPolicy` `:212`), `elm-bridge.ts` (`loadTaskWorkLedgerKernel` `:191`), `kernel-path.ts`. |
| Decision ownership | The TWL **kernel** (an Elm program loaded through `elm-bridge.ts`), with the host verifying admissibility. |
| Execution ownership | The kernel's transition semantics + the durable ledger records. |
| Authoritative input | Work-item specs, dependency state, host verification deps, evidence roots. |
| Existing heuristic | The kernel's own eligibility rules plus `TWL_SUPPORTED_SCHEMA_VERSIONS = [2, 3]` (`contracts.ts:20`). |
| Constraints & invariants | **TWL state and transition semantics are protected by this ACT.** The kernel is a separate artifact with a pinned path (`kernel-path.ts`) and an `assurance` vocabulary (`host_verification` / `semantic_attestation`, `contracts.ts:14-17`). |
| Existing tests / diagnostics | `apps/vscode/src/sdk/__tests__/*twl*`, `apps/vscode/src/sdk/task-work-ledger/*.test.ts`, `elm-bridge.ts`, `progress-projection*.test.ts`. |
| Sync/async | The host scan is synchronous; the kernel call is a process boundary (an Elm binary). |
| Observable & replayable? | Replayable via snapshot, but only through the kernel's own authority — a shadow policy must not make ledger transitions. |
| Perturbation risk | **Highest in the tree** — the ledger is the durable record of engineering state. |
| Agent-modifiable? | The acting model **can** modify repository source and, historically, TWL kernel paths are environment-overridable (`readTaskWorkLedgerEnvironmentOverride`, `activation-policy.ts:161`) — an explicit W7 threat item. |
| Bypass paths | The kernel path can be overridden by environment; direct tool invocation of `ledger-tool.ts` bypasses any scheduler recommendation. |
| State visibility | `source-observable` for specs; ledger state is `runtime-observable` through the kernel only. |

### 1.7 `task.completion` — whether a completion claim is admissible

| Attribute | Finding |
|---|---|
| Production caller / callee | `apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts` (`dumpExtensionSideElmShadowDiagnostic` `:54`), `deferred-completion-barrier-elm.ts`, `task-header-elm-authority.ts`, `task-work-ledger/elm-bridge.ts`. |
| Decision ownership | The Elm completion authority (shadow runtime + replay invariants). |
| Execution ownership | The completion barrier / terminal queue. |
| Authoritative input | Task header state, turn phase, completion claims, held sets. |
| Existing heuristic | Elm transition table + `completion-authority-elm-replay.invariants.ts`. |
| Constraints & invariants | **Completion authority is protected** by this ACT. The Elm layer already implements the exact "candidate observed, incumbent authoritative" pattern this ACT needs (W0 §5). |
| Existing tests / diagnostics | 20+ `apps/vscode/src/sdk/__tests__/*elm*` suites, incl. `completion-authority-elm-shadow*`, `completion-authority-elm-real-provider01`, `tool-approval-authority-elm-interop-discriminator`. |
| Sync/async | Mixed; the Elm seam is asynchronous relative to the extension host. |
| Observable & replayable? | Replayable by design (`completion-authority-elm-historical-replay01.test.ts`). |
| Perturbation risk | High. |
| Agent-modifiable? | Repository-wise yes. |
| Bypass paths | Direct tool invocation of a completion tool. |
| State visibility | `source-observable` + `runtime-observable` via the Elm shadow diagnostic. |

---

## 2. Seam ranking (qualitative, pre-benchmark)

| Rank | Seam | Why |
|---|---|---|
| 1 | `context.compaction` | A **scalar** decision with a hardcoded heuristic, an existing published decision record, an existing **observation-only** capture with a proven conservation witness, and a **real production-seam test harness** that already exercises the seam armed vs disarmed. Policy-shaped behaviour (compact / defer / defer-to-default) is exactly meaningful here. |
| 2 | `knowledge.retrieval` | Cleanest pure function (great for fixture replay), but the decision is a *ranking*, not a *desirability* decision, and it sits deeper inside the evidence-authority chain. |
| 3 | `provider.reasoning` | Real policy shape, but entangled with capability negotiation and provider accounting, and already closed by MM-RG-01. |
| 4-7 | `twl.scheduling`, `task.completion`, `context.retention`, `tool.output.admission` | Highest authority consequence; a candidate-policy defect here is far more damaging than a missed optimisation. |

---

## 3. SEAM_SELECTION — Selected seam

**Selected seam:** `context.compaction`

**SEAM_SELECTION: `context.compaction`**

Selected: `context.compaction`, decision site
`sdk/packages/core/src/extensions/context/compaction.ts:1347`
(`const shouldCompact = requestInputTokens >= requestTriggerTokens;`),
inside `createContextCompactionPrepareTurn` (`compaction.ts:1117`).

### 3.1 Why this seam, by source evidence

1. **The decision boundary is a single, quotable line of production code.** Every candidate
   policy competes with one expression. There is no hidden multi-site algorithm to mirror.
2. **The decision is already published at the boundary, with its inputs.**
   `observeCompactionTrace(..., "diagnostics", ...)` (`compaction.ts:1414-1533`) emits
   `shouldCompact`, `compactionInitiated`, `requestInputTokens`, `requestTriggerTokens`,
   `maxInputTokens`, `inputBudgetSource`, `decisionOrdinal`. The values are *published, not
   recomputed* — the source says so explicitly ("PUBLISHED here, not recomputed").
   A shadow policy therefore needs **no production instrumentation at all** to see the incumbent
   decision and its inputs.
3. **An observation-only capture at this exact point already exists and is proven inert.**
   `captureCompactionDecisionCandidate` (`compaction.ts:1006`) is documented as
   "SKIPPED entirely when the private opt-in is not armed", "FAILURE-ISOLATED", "ONE-WAY:
   nothing is read back into the runtime".
4. **A real production-seam conservation witness already exists.**
   `sdk/packages/core/src/extensions/context/compaction.decision-capture.conservation.test.ts`
   runs the **actual** `createContextCompactionPrepareTurn` twice over the same input — once
   armed, once disarmed — and asserts the compacted continuation is identical. That is
   precisely the W6 harness shape, so W6 can reuse an existing harness instead of
   modifying the production runtime.
5. **The mandatory host guard is already structurally present.**
   `compactionInitiated: effectiveMode !== "auto" || shouldCompact` (`compaction.ts:1527`, `:1560`)
   means `manual` and `overflow_recovery` modes proceed regardless of the policy — a
   fail-closed host-side guard that a candidate policy cannot override.
6. **Separable from the ongoing PCK investigation.** The PCK checkpoint is generated
   *after* the decision point (`compaction.ts:1566+`, "THE AUTHORITATIVE GENERATION POINT"),
   and the decision itself does not depend on PCK state. A shadow policy that is strictly
   observation-only at the decision point cannot perturb checkpoint eligibility.

### 3.2 Bounded typed input/output contract for the shadow witness

**Hook identity:** `context.compaction`
**Contract version:** `hep.compaction.shadow.v1`
**Direction:** `HookInput → CandidateDecision` (advisory only)

HookInput (all fields **source-observable** at the seam):

| Field | Type | Source | Visibility |
|---|---|---|---|
| `compactionMode` | `"auto" \| "manual" \| "overflow_recovery"` | `effectiveMode` (`compaction.ts:1218`) | source-observable |
| `requestInputTokens` | `number` | measured estimate (LHS of `compaction.ts:1347`) | runtime-observable |
| `requestTriggerTokens` | `number` | `maxInputTokens * COMPACTION_TRIGGER_RATIO` | runtime-observable |
| `maxInputTokens` | `number` | effective, ceiling-adjusted, underestimate-scaled | runtime-observable |
| `inputBudgetSource` | `string` | `budgetResolution.source` | runtime-observable |
| `userContextCeiling` | `number \| undefined` | `sanitizedUserContextCeiling` | source-observable |
| `contextMeasurementAvailable` | `boolean` | derivable from `inputBudgetSource` / `usedFallbackBudget` | runtime-observable |
| `activeExperimentStatus` | — | **NOT PRESENT at this seam.** No production "experiment" concept exists in the compaction input contract. Recorded as `unavailable`; the W2 fixture models it as a *policy-local* field only, and the shadow adapter maps it to a fixed constant. |
| `workBoundaryStatus` | — | **NOT PRESENT at this seam.** TWL work-boundary state is owned by the TWL kernel (`apps/vscode/src/sdk/task-work-ledger/`), a different authority with a different lifecycle. Cross-wiring it into compaction would violate the ACT's separation of authorities. Recorded as `unavailable`; mapped to a fixed constant by the shadow adapter. |

CandidateDecision (advisory; the host keeps the incumbent regardless):

```ts
type CompactionCandidateDecision = "COMPACT" | "DEFER" | "USE_DEFAULT"
```

**Guard (host-owned, unchanged):**

```ts
effective = incumbent  // ALWAYS
```

with the production fail-safe re-asserted independently by the host:
`effectiveMode !== "auto" || incumbentShouldCompact` — i.e. `manual`/`overflow_recovery`
always proceed, and an unknown model limit in `auto` mode never compacts.

### 3.3 Why the two "missing" inputs are NOT invented

The ACT says "Do not invent telemetry fields to compensate for missing evidence."
`activeExperimentStatus` and `workBoundaryStatus` are conceptually required by the ACT's
workload A, but they do **not** exist as production state at this seam. Rather than
fabricate a production field, the qualification fixture keeps them as **policy-local**
fields of the *fixture contract* (W2.1), and the shadow adapter at W6 supplies them as
explicit constants, recording in the receipt that the mapping is
`FIXED_CONSTANT / NOT_PRODUCTION_STATE`. This is stated here so the W6 receipt cannot be
misread as claiming production observability of experiment or work-boundary status.

### 3.4 Bypass paths at the selected seam (must be reported in W6 receipts)

- `manual` and `overflow_recovery` modes bypass the `auto` eligibility decision entirely
  (`compaction.ts:1562`).
- `overflowRecovery` (provider-confirmed overflow) sets `effectiveMode` at `compaction.ts:1218`.
- Manual compaction is initiated by a user command, not by the policy path.
- The PCK checkpoint generation point sits after the decision and issues its **own**
  provider call (`compaction.ts:1566+`) — a shadow policy must never trigger it.

---

## 4. Cross-seam observations relevant to the whole epic

1. **The repository already contains the shadow architecture this ACT describes.**
   `captureCompactionDecisionCandidate` (one-way, failure-isolated, env-armed) and the Elm
   shadow runtime (`completion-authority-elm-shadow-runtime.ts`) are existing, working
   precedents for "candidate observed, incumbent authoritative". HEP should reuse that shape
   rather than invent a new one.
2. **Every high-consequence seam is already under an active or closed investigation.**
   Per W0 §5, none is reopened here. The HEP work is explicitly **shadow-only** and must not
   touch TWL transition semantics, PCK evidence authority, FWL records, provider
   capabilities, tool permissions, operator constraints, or the verification/activation
   mechanisms.
3. **State that is genuinely unavailable must stay unavailable.** No production field was
   added, and no telemetry field was invented, in this ACT.

---

## 5. W1 acceptance

- Seven candidate boundaries inventoried with real source symbols and paths (section 1). OK
- One seam selected with source evidence, a bounded typed input/output contract, and the
  existing enforcement ownership identified (section 3). OK
- `SEAM_SELECTION` marker present. OK
- No synthetic seam was manufactured. OK
