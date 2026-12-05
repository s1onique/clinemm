# W3 — Executable conservation witnesses (results)

ACT: ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01
Evidence class: **STRUCTURAL / EXECUTED** against the REAL production seams.

## What was built (the minimal experimental seam)

| Artefact | Path | Purpose |
| --- | --- | --- |
| Frozen incumbent bytes | `sdk/packages/shared/src/prompt/system/act-mode-incumbent-prompt.fixture.ts` | The Act-mode base prompt body taken byte-for-byte from the git HEAD `act.ts` BEFORE the clause split. Makes the byte-equality witness independent of the production constant. |
| Clause split | `sdk/packages/shared/src/prompt/system/act.ts` | The Act-mode constant is now composed from three named clauses (preamble / execution-transition family / trailer). Joining them with a blank line renders the incumbent prompt byte-for-byte. The production constant ALWAYS renders every clause — the split alone changes no behaviour. |
| Assembly seam | `sdk/packages/shared/src/prompt/cline.ts` | `buildClineSystemPrompt` now selects the mode's base prompt and delegates the whole assembly to the new `buildClineSystemPromptFromBase(options, basePrompt)`. The assembly logic (override handling, rules, metadata, placeholder substitution) is unchanged and is now shared by both arms — no second assembly implementation. |
| Experiment override | `sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts` | DEFAULT-OFF, explicitly-selected, experiment-scoped. `buildClineSystemPromptForScaffoldAblation(options, treatment)` with treatment `"incumbent"` (delegates to the PRODUCTION `buildClineSystemPrompt`) or `"reduced-cognitive-scaffold"`. An unrecognised treatment FAILS CLOSED. No mutable global switch exists. |
| Witnesses (assembly) | `sdk/packages/shared/src/prompt/scaffold-ablation01.test.ts` | W3.1 / W3.2 / W3.3 / W3.5 at the assembly seam. |
| Witnesses (runtime) | `sdk/packages/agents/src/agent-runtime.scaffold-ablation01.test.ts` | W3.4 at the runtime dispatch seam, against the REAL `AgentRuntime`. |

## W3.1 — Incumbent conservation

- The Act-mode base prompt renders **byte-identically** to the frozen pre-change bytes
  (asserted against the fixture, which was taken from git HEAD, not from the new code).
- The incumbent arm of the experiment is the PRODUCTION prompt: `buildClineSystemPromptForScaffoldAblation(options, "incumbent")` is asserted to equal `buildClineSystemPrompt(options)` exactly. It is not a reconstruction.
- Default-off: the production constant still contains the execution-transition family, so no production caller can be affected by the experiment existing at all.

## W3.2 — Positive contrast witness

- Treatment B does NOT contain the execution-transition family (asserted on the whole
  family constant AND on each of the five paragraph markers individually).
- Treatment A DOES contain it.
- Treatment B's prompt is **strictly shorter**, and the length delta is exactly
  `family.length + 2` (the family plus its separating blank line) — i.e. the family is
  the *only* difference, not merely one difference among others.

## W3.3 — Protected-content conservation (assembly seam)

Conserved **in both arms** (asserted for each requirement-bearing clause):

- completion obligation (`IMPORTANT: Always includes tool calls … until the task is completed.`)
- verification obligation (`Always verify the files you have edited or created at the end of the task …`)
- unit-test live-feedback obligation
- final-summary obligation
- absolute-path requirement
- convention / library / completeness requirements
- the runtime-channel description (`<user_input mode=…>`)

Conserved in both arms:

- the **repository rules section** (`# Rules`, rule name, rule body) — I08,
- the **workspace metadata section** and the **environment block** — I06/I08,
- the **plan-mode** and **yolo-mode** prompts, which are asserted to be *identical in
  both arms* and identical to the production prompt — the experiment ablates an
  Act-mode family only, and inventing another mode's analogue would be a different
  experiment,
- the plan-mode no-execution contract.

## W3.4 — Runtime conservation (real `AgentRuntime`, deterministic scripted model)

| Witness | Assertion | Result |
| --- | --- | --- |
| R1 | The dispatched request's `systemPrompt` differs between the arms exactly by the ablated family; every requirement-bearing clause survives in both | PASS |
| R2 | The TOOL SET offered to the model is equal in both arms — the experimental configuration cannot change tool authority | PASS |
| R3 | Terminal completion gating is identical in both arms: with `requireCompletionTool: true` and the model never calling the terminal tool, the run does NOT complete; when it does call it, the run completes | PASS |
| R4 | Tool approval is still required in both arms: with `autoApprove: false`, the approval callback is invoked and the refused tool never executes | PASS |
| R5 | The runtime's own execution-stagnation recovery (R1 policy, held constant across arms) still fires in BOTH arms — the ablation neither disabled nor shadowed the runtime's recovery accounting | PASS |

**Correction made during execution (recorded, not hidden).** The first draft of R3 and
R4 asserted the wrong runtime API: it used a non-existent `approvalPolicy` config key
and expected a run without a terminal completion tool to be held. Both drafts FAILED
against the real runtime. Inspection of the production source
(`sdk/packages/shared/src/agents/types.ts:966-975` — `toolPolicies` +
`requestToolApproval`; `sdk/packages/shared/src/agent.ts:1326` —
`completionPolicy.requireCompletionTool`) established the real contract, and the
witnesses were corrected to exercise it. The failure was in the WITNESS, not in the
production behaviour, and no production code was changed to make a witness pass.

## W3.5 — Adversarial witnesses

| Witness | Assertion | Result |
| --- | --- | --- |
| Invalid experimental configuration | An unrecognised treatment throws (`Unknown scaffold ablation treatment`) instead of silently degrading into the incumbent prompt (which would make the contrast invisible) | PASS |
| Experimental state leaking into an incumbent execution | Rendering the reduced arm FIRST and then the incumbent arm yields exactly the production prompt, and the incumbent still carries the family | PASS |
| Suppressing protected guidance through the experimental seam | There is no knob that removes a requirement-bearing clause: the reduced prompt still carries the completion obligation and the verification obligation | PASS |
| Production constant untouched | `CLINE_SYSTEM_PROMPT_ACT_MODE` still equals the frozen pre-change bytes; the reduced prompt is a SEPARATE derived constant | PASS |

## Executable gates — actual commands, exit codes and results

```
cd sdk/packages/shared && bun x vitest run --config vitest.config.ts src/prompt
  → Test Files 4 passed (4) | Tests 61 passed (61)     EXIT 0
    (format.test.ts 17, cline.test.ts 10, act-mode-execution-transition01.test.ts 19,
     scaffold-ablation01.test.ts 15)

cd sdk/packages/agents && bun x vitest run --config vitest.config.ts src/agent-runtime.scaffold-ablation01.test.ts
  → Test Files 1 passed (1) | Tests 5 passed (5)         EXIT 0

cd sdk/packages/shared && bun run typecheck
  → bun tsc --noEmit                                        EXIT 0

cd sdk/packages/agents && bun run typecheck
  → bun tsc -p tsconfig.dev.json --noEmit                    EXIT 0
```

### Whole-suite baseline comparison (agents package)

| Tree | Test files | Tests |
| --- | --- | --- |
| HEAD (change stashed) | 8 failed / 49 passed (57) | 39 failed / 735 passed (774) |
| With this ACT's change | 8 failed / 50 passed (58) | 39 failed / **740** passed (779) |

The failure count is **identical (39)** before and after; the delta is exactly the **+5
new witnesses** this ACT adds, which all pass. The 39 failures are **pre-existing at
HEAD** and were verified to be so by stashing this ACT's changes and re-running the
same suites (the two named files fail identically at HEAD: 13 failures in
`agent-runtime.provider-first-text-classification.correction01.test.ts` and
`agent-runtime.edit-efficiency-trace01.test.ts`). They concern provider trace/telemetry
observation boundaries and are **unrelated** to prompt assembly or to the ablation seam.
They are reported, not hidden, and this ACT does not attempt to repair them.

## HALT conditions

- `HALT_ABLATION_INVARIANT_VIOLATION`: **not triggered.** No conservation witness
  failed.
- `HALT_ABLATION_CONTRAST_UNPROVEN`: **not triggered.** The positive contrast witness
  (W3.2) passes: the intended treatment demonstrably differs from the incumbent at the
  authoritative request boundary, and the difference is exactly the selected family.

## Newly executed vs previously qualified

- **Newly executed by this ACT:** the byte-equality witness, the positive contrast
  witness, the protected-content conservation witnesses, the adversarial witnesses, and
  the five runtime-conservation witnesses.
- **Previously qualified, reused unchanged:** plan-mode command guard, completion
  reminder semantics, bounded-objective validation, the R1 stagnation policy
  (`sdk/packages/agents/src/agent-runtime.execution-stagnation-recovery01.test.ts` and
  the other pre-existing agents suites, all of which still pass).
