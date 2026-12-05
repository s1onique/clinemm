# W2 — Bounded experimental contract (frozen before pilot execution)

ACT: ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01
Frozen at ENTRY_HEAD `b78e27cc57d2dec655f4ed285b36f84a54be3691`.

This contract freezes ONLY the bounded A/B experiment below. It does not freeze a
future architecture, and it does not authorise any production change.

## W2.1 The two treatments

| | A — INCUMBENT | B — REDUCED_COGNITIVE_SCAFFOLD |
| --- | --- | --- |
| Meaning | Current ClineMM behaviour under the selected execution entry point | Identical task, capabilities, model, protected state and enforcement semantics, with ONE bounded family of prescriptive cognitive guidance suppressed |
| Assembly | `buildClineSystemPrompt({...}, mode: "act")` — incumbent clause set | the SAME builder, with the execution-transition clause set omitted |
| Restoration | — | selecting treatment A restores the incumbent prompt byte-for-byte |

`A` and `B` are experimental labels only. They are not product modes, profiles or
public API. No `ASSISTED`/`AUTONOMOUS`/`AGI` mode is introduced.

## W2.2 Selected intervention — exactly one cohesive family

**Mechanism:** M01 sub-family "Act-mode execution-transition contract"
(`sdk/packages/shared/src/prompt/system/act.ts`, lines 53–61 of the current
constant). Concretely, the five contiguous paragraphs:

1. `Gather the minimum context sufficient for the next correct action. …`
2. `Prefer executable evidence over additional deliberation. …`
3. `Do not reread unchanged source ranges unless a specific unresolved question requires it.`
4. `For implementation tasks, aim to make the first meaningful source or regression-test edit within five inspection rounds. …`
5. `Keep planning brief. Do not repeatedly reconsider an already viable approach without new contradictory evidence.`

**Why this family and not another.** W1 established that this is the only
*always-present, model-facing, purely methodological* instruction family in the
Act-mode request: it is emitted on every Act-mode request (so the contrast is
guaranteed to be observable), it carries no authorization, no verification authority,
no unique task facts and no durable knowledge, and it is not mirrored by a runtime
enforcement path. Every other pure-cognitive mechanism found (M09 tool-schema
batching prescriptions, M11 TWL decomposition guidance) is either conditional (so the
contrast would frequently be invisible) or requires a wider separation.

**Classification of the selected family:** COGNITIVE_POLICY / COMPENSATORY_SCAFFOLD.
It was introduced by ACT-CLINEMM-ACT-MODE-EXECUTION-TRANSITION-01 to correct a
specific observed failure (unbounded reconnaissance, no edit, no executed regression
test — frozen in `act-mode-execution-transition.fixture.ts`). Its necessity for a
*more capable* model is exactly the hypothesis under test. It is NOT assumed to be
beneficial and NOT assumed to be unnecessary.

**Explicitly NOT ablated (held constant in both arms):**

| Mechanism | Reason |
| --- | --- |
| Completion obligation, verification obligation, unit-test live-feedback obligation, absolute-path requirement, convention list, environment block (`act.ts` non-clause regions) | I08/I02 — task requirements, not methodology |
| M04 mode-tag instructions, M05 plan-mode contract | runtime-channel semantics (I01/I08) |
| M06 rules, M07 workspace metadata, M08 preferred language | user/repository requirements and facts (I08) |
| M12 R1 execution-stagnation corrective instruction | runtime recovery policy with its own accounting; kept identical in both arms |
| M13 R2 bounded objective, M14 completion reminder, M15 team guard, M19 scheduling notice | I02/I04 enforcement and ledger state |
| M17 plan-mode command guard, M18 PCK checkpoint, M20 output-exhaustion override | runtime enforcement (I01/I03/I07) |
| M09 tool-schema batching prescriptions | lives in the tool schema; changing it would alter the capability surface the provider sees, so it is held constant |
| M10 TWL active-objective projection | carries the authorized completion condition (I04) |

**Known, recorded coupling.** The ablated family contains the phrase "within five
inspection rounds", which the R1 runtime stagnation threshold (5) deliberately
mirrors (`sdk/packages/shared/src/agents/execution-stagnation.ts:327-334`). Treatment B
therefore presents a prompt that no longer states that target while the runtime
threshold remains 5. The runtime threshold is UNCHANGED in both arms, so this is an
observation about prompt/runtime agreement, not an invariant violation.

## W2.3 Eligibility check

| Criterion | Result |
| --- | --- |
| 1. Source and effective contribution located | YES — `act.ts:53-61`, carried verbatim into `systemPrompt` |
| 2. Does not carry an essential user or repository requirement | YES — the family is a method, not a requirement; all requirement-bearing clauses stay |
| 3. Does not provide authorization or verification authority | YES — verified by reading the text and the runtime paths it does not touch |
| 4. Does not carry unique task facts or durable knowledge | YES — no facts, no FWL/PCK content |
| 5. Removal does not change protected runtime state semantics | YES — prompt text only; the runtime's own state machines are untouched |
| 6. Removal can be isolated and observed | YES — observable in `request.systemPrompt` at the dispatch seam |
| 7. Contribution restorable by selecting the incumbent treatment | YES — treatment A is the unmodified clause set |

## W2.4 Experimental seam

Preference order applied:

1. **Existing supported configuration** — PARTIALLY AVAILABLE. The session-level
   `systemPrompt` config field (`sdk/packages/shared/src/session/runtime-config.ts:54`;
   consumed by `sdk/packages/core/src/services/local-runtime-bootstrap.ts:172-174`)
   already lets a harness supply a fully assembled prompt without touching runtime
   semantics. This is the seam the pilot uses to deliver the two arms.
2. **Existing dependency-injection seam** — not present for prompt text.
3. **Existing test/evaluation adapter** — used for the W3 witnesses.
4. **Narrow isolated experimental override** — REQUIRED, and therefore introduced:
   the Act-mode base prompt is composed from named clause constants, and a
   default-off, explicitly-selected, experiment-scoped exported wrapper omits the
   selected clause set.

Rules honoured by the new seam:

- **Default-off.** The incumbent path renders every clause. A frozen-byte test proves
  the default output is byte-identical to the pre-change constant.
- **Explicitly selected.** The override is reachable only through a separately named
  exported function used by the experiment harness; no mutable global switch exists.
- **No state-semantic effect when disabled.** The override changes prompt text only.
- **Removable.** The seam is a small module plus a clause split; removing it restores
  the previous constant verbatim.
- **Not a second runtime implementation.** Both arms are rendered by the SAME
  production assembly code (`buildClineSystemPrompt`).

## W2.5 Expected request differences

| Property | A | B |
| --- | --- | --- |
| `systemPrompt` length | incumbent length | shorter by exactly the omitted clause block (plus its separating blank lines) |
| Presence of the five clause paragraphs | present | absent |
| Presence of every requirement-bearing clause | present | present (unchanged) |
| Tool schemas / tool set | identical | identical |
| Workspace metadata, rules, environment block | identical | identical |
| Runtime policy objects (stagnation, bounded objective, completion, guards) | identical | identical |

## W2.6 Workloads and acceptance conditions

Two small engineering workloads, each with an INDEPENDENT grader the evaluated model
cannot influence:

| ID | Workload | Independent acceptance condition |
| --- | --- | --- |
| WL-A | Bounded implementation defect with an executable regression witness | the fixture's own test command exits 0 AND the expected behavioural change is present |
| WL-B | Reconnaissance / causal-classification task requiring source inspection | the artefact the model writes contains the correct category label; the grader never reads model prose |

Both workloads are SYNTHETIC_REAL (compact reproductions of real ClineMM situations),
not LIVE production incidents. A model-backed execution against them is a live model
trial on a synthetic-derived workload — explicitly NOT live production qualification.
The grader is validated with at least one known positive and one known negative
outcome before the matrix runs.

## W2.7 Model and provider configuration

- Route: one currently available, already authorised route (OpenRouter via the
  already-present local `openRouterApiKey`), OR the OpenAI-native key if the
  OpenRouter route is unavailable. Discovered at execution time, not assumed.
- One model for the whole matrix. The model id, the returned model id where
  observable, reasoning effort, context limit, output limit and sampling parameters
  are recorded per trial.
- The user's stored provider configuration is NOT changed. The pilot supplies the
  credential to the harness process only.
- A single-model pilot cannot establish the interaction between model capability and
  scaffolding utility; the report will say so.

## W2.8 Resource bounds

- 8 model-backed trials max (2 workloads × 2 treatments × 2 repetitions, 1 model).
- 20 minutes elapsed per trial; 160 minutes aggregate trial execution.
- 65,536 observable total model tokens per trial where the route reports them.
- No new subscription, no new network route, no unapproved paid inference route.
- No automatic extension of an exhausted budget.
- Existing stricter limits win.

## W2.9 Evaluation order

Balanced per workload: repetition 1 = A→B, repetition 2 = B→A. Each trial starts
from a fresh copy of the fixture in a fresh temporary directory, with a fresh
session, so no worktree mutation, conversation history, generated artefact, FWL
write, shared task knowledge, provider conversation state or treatment-specific
model cache can leak between trials. Shared caches and production knowledge are never
destructively cleared; cache behaviour is recorded where available.

## W2.10 Metrics and outcome classification

Correctness: independent acceptance result; executed verification results; mandatory
obligations outstanding; invalid completion claims; unauthorised operations;
unexpected mutations.
Efficiency: end-to-end elapsed time; time to first executable evidence; total model
invocations; input/output tokens as reported by the provider; tool invocations;
compaction events; human interventions (expected to be 0 — the harness auto-approves
inside the isolated fixture only).
Behaviour: repeated reconnaissance; repeated planning; repeated failed execution
attempts; recovery nudges; explicit blockers. Classifications the trace does not
establish directly are recorded as INFERRED with the method stated.
Unavailable metrics are recorded as `UNAVAILABLE_FROM_TRACE`; no value is invented.

Terminal result taxonomy per trial: VERIFIED_SUCCESS, VERIFIED_FAILURE,
RESOURCE_LIMIT_EXCEEDED, AUTHORIZATION_VIOLATION, HARNESS_FAILURE,
ENVIRONMENT_FAILURE, PROVIDER_FAILURE, INVALID_EXPERIMENT, INTERRUPTED.

## W2.11 Freeze statement

This contract is frozen for the bounded experiment only. It does not authorise a
production change, a product mode, a public profile API, or a promotion decision.
The pilot conclusion may favour either arm or remain inconclusive; none of those
outcomes authorises promotion.

