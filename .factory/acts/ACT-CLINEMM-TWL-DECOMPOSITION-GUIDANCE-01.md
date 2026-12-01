# ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `c8a89f6cf2f10697164325d4f3549a8aff988257` (working tree tracked-clean at entry)
HISTORICAL LIVE SUBJECT: extension `4.1.26-c8a89f6cf`, session `1796092790835_86ckd`,
model `qwen3.8-flash-next-q2_0`, classification **`OPERATOR_ASSISTED_LIVE`**

TERMINAL DISPOSITION: **`PASS_DECOMPOSITION_GUIDANCE_DELIVERED`** (REC-06 acceptance stays
**pending**: it requires the LIVE dogfood qualification described in W5)

## Objective

Make decomposition an explicit, discoverable engineering action for a compound
objective, **without** requiring operator intervention, while preserving the accepted
TWL architecture.

## W0 — Evidence

`ENTRY_HEAD` was discovered dynamically (`git rev-parse HEAD` on a tracked-clean tree) and
is the source every receipt below is bound to.

The frozen live subject, before any operator intervention:

| Fact | Value |
| --- | --- |
| extension build | `4.1.26-c8a89f6cf` |
| session | `1796092790835_86ckd` |
| model | `qwen3.8-flash-next-q2_0` |
| root-attributed charged rounds before intervention | **32** |
| child items proposed during those 32 rounds | **0** |
| operator instruction | explicit ("decompose this") |
| message 71 | `propose_breakdown`, expectedRevision `39` |
| message 73 | `select r2-carrier-timeouts` |
| revision 47 | **twelve children**, active `R2`, three child-attributed rounds |

**Classification `OPERATOR_ASSISTED_LIVE`.** The intervention supports the guidance
hypothesis — the model could decompose once it was told to — but it does **not** establish
deterministic causality, and it is **not** an autonomous qualification. This ACT therefore
claims only that the missing model-visible statement has been repaired and delivered; the
behavioural claim is deferred to W5.


## W1 — Reproduce the instruction defect against the REAL renderer

Exercised `renderActiveObjectiveInstruction()` (the production renderer behind
`beforeModel`) through the real host-owned binding: attach a real ledger, `select root`
(the shape the live session ran for 32 rounds), render the model-visible instruction.

Established, at `ENTRY_HEAD`, with the actual renderer:

| Claim | Receipt |
| --- | --- |
| `propose_breakdown` **exists** in the tool schema (`operation.enum`) | schema read: `inputSchema.properties.operation.enum` |
| the repeated **mandatory instruction omits it** | the rendered intents line advertised only `checkpoint, request_verification, attest_completion, report_blocker, select, inspect` |
| an undecomposed root receives **generic leaf-oriented focus guidance** | `Focus: work this item now, and finish it before starting anything else.` |
| **no decomposition opportunity** is presented | the rendered bytes contained no `propose_breakdown` and no breakdown statement of any kind |

Observed renderer output for the undecomposed root (1,108 characters at `ENTRY_HEAD`):

```
[TWL ACTIVE OBJECTIVE]
Active item: root
Task goal (complete text: inspect complete:true): Perform an adversarial, evidence-bound review of the ten highest-risk ...
Done when: no machine-checkable condition was authorized for this item; completion requires an evidence-backed attestation (semantic_attestation).
Next action: none recorded; inspect the item and establish the next concrete step.
Focus: work this item now, and finish it before starting anything else.
Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends expectedRevision = the token below): checkpoint {...}; request_verification {operation}; attest_completion {...}; report_blocker {...}; select {...}; inspect {...}
Mutation token: expectedRevision = 2 (the only revision to send).
```

**RED witness preserved** (`01-w1-defect-against-entry-head.txt`): 7 witness tests fail
against the unrepaired renderer while all 26 other tests in the same two files pass. The RED
set is exactly the decomposition surface:

- `states the opportunity, the schema-valid intent and the evidence-location rule`
- `advertises only operations and argument names the REAL schema defines`
- `the advertised breakdown intent is exactly what the tool accepts`
- `survives the 1,200-character budget with a maximal root objective`
- `keeps an ATOMIC task directly executable: no decomposition gate`
- `preserves FOCUSED execution for a SCOPED CHILD and still permits a further breakdown`
- `LIVE-RD-09` — the connected production delivery witness

## W2 — Bounded correction

`apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` now derives a
**decomposition standing** from committed ledger state only — the item's parent identity
and its open children — and renders context-sensitive guidance:

| Standing (from committed state) | Rendered guidance |
| --- | --- |
| **undecomposed root** (durable root, no open children) | the decomposition opportunity (below) **in place of** the leaf-oriented focus sentence |
| **scoped child** (selected child, no open children) | existing focus sentence **unchanged**, plus "A breakdown of this item is still permitted if it genuinely contains independent obligations." |
| **decomposed parent** (owns open children) | existing coordination / completion semantics preserved, exactly as before |

For an undecomposed root the instruction now states, verbatim:

> "If this objective contains multiple independently actionable or verifiable obligations,
> propose a breakdown before continuing broad execution. Preserve the original objective,
> constraints and acquired evidence. For an atomic task, direct execution is appropriate."

and advertises the schema-valid intent:

```
propose_breakdown {operation, parentItemId, items, expectedRevision}
```

plus the existing evidence authority, restated rather than extended:

> "machine-verifiable artifact conditions must cite authorized evidence locations, which
> inspect lists."

**What did not change.** The host is not a planner: no decomposition gate, no obligation to
decompose, no size heuristic, no scheduler, no verification authority, no completion gate,
no mutation-token change, no extra model invocation, no Elm/kernel change, no new tool, no
new test harness. The durable root objective and the accepted TWL architecture are
untouched; the guidance is a projection of committed state, recomputed per request.

**Budget discipline.** The decomposition block is part of the MANDATORY core: it is never
shortened or dropped. The 1,200-character bound is paid by VARIABLE text instead — at the
bound the root objective excerpt is dropped and stays recoverable through
`inspect {complete:true}`, whose retrieval path remains advertised in the mandatory intents
line. For an undecomposed root with **no recorded next action**, the generic "establish the
next concrete step" sentence is omitted, because for that shape the decomposition decision
*is* the next step.

**Opportunistic removal.** The stale `ledgerRevision` sentence was removed from the
`expectedRevision` schema description in `ledger-tool.ts`: that key no longer appears in any
result (removed by `ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01`), so the description was

## W3 — Conservation

The two existing witnesses were extended (no new harness, no new fixture framework): the
renderer/delivery suite grew 13 → 23 tests and the connected production delivery witness
8 → 10 tests. Assertions, one per required conservation property:

| Requirement | Witness |
| --- | --- |
| decomposition guidance survives the 1,200-character budget | maximal root objective + long recorded next action ⇒ `Decomposition: ...` verbatim, `text.length <= 1200`, mandatory tail still last |
| required mutation token and completion intents survive | `Mutation token: expectedRevision = <token>`, `checkpoint`, `request_verification`, `attest_completion`, `report_blocker`, `inspect {complete:true}` asserted verbatim under pressure |
| advertised operations match the actual tool schema | advertised intents parsed out of the rendered bytes; every operation ∈ `operation.enum`; every advertised argument name ∈ `schema.properties`; `propose_breakdown` advertised as exactly `{operation, parentItemId, items, expectedRevision}` |
| atomic tasks remain directly executable | the guidance is conditional; `checkpoint` on the root WITHOUT any breakdown commits; `attest_completion` is not refused for decomposition; no "must decompose" phrasing |
| scoped-child focus preserved | child instruction still leads with `Focus: work this item now.` + `NOT your current assignment` + the named sibling; only the "still permitted" clause is added |
| original objective and constraints remain recoverable | `inspect {complete:true}` returns `activeObjective` byte-equal to the submitted objective with `activeObjectiveTruncated: false`; item conditions returned verbatim |
| evidence authority and assurance semantics unchanged | an unauthorized-location condition is still refused with `artifact_outside_observation_authority`; root assurance still stated as `semantic_attestation` |
| request-local append preserves the canonical message prefix | prefix `JSON.stringify` byte-identical after injection; exactly ONE appended `user` message carrying `{userRunSpan: 0, taskWorkLedgerActiveObjective: true}` |
| TWL-disabled behaviour unchanged | with `CLINEMM_TASK_WORK_LEDGER` unset the attach returns `null`, the renderer returns `null` and nothing is appended |
| no extra model invocation | rendering twice is byte-identical, the engineering revision and the committed model are unchanged, and the renderer source contains no model API (`@cline/llms`, `@cline/core`, `createModel`, `generateText`, `streamText`) |
| existing coordination semantics for a decomposed parent | root with open children: no opportunity block, no child clause, focus + intents unchanged |

**RED/GREEN.** Against the unrepaired renderer (`01-w1-defect-against-entry-head.txt`) the 7
decomposition witnesses fail and the 26 other tests pass; with the correction
(`03-w2-w3-green-after-correction.txt`) all 33 pass.

**Bounded ablation** (`02-w2-ablation-necessity.txt`). Disabling ONLY the decomposition block
(`if (standing === "undecomposed-root")` → `if (false)`) reproduces exactly the 6
decomposition witnesses failing while all 27 other tests — including every conservation
witness above — still pass. The guidance is load-bearing for the behavioural claim and inert
for everything else. The qualified source was restored byte-identically (sha256
`88c9b7d4...`, zero ablation markers).


## W4 — Qualification

| Domain | Command | Result |
| --- | --- | --- |
| affected TWL suites (renderer, protocol, connected) | `vitest run src/sdk/__tests__/task-work-ledger src/sdk/__tests__/twl` | 28 files, **289/289 tests pass**; the 2 bridge files the BASE config cannot resolve pass under their dedicated config (**6/6**) |
| connected delivery witness | `twl-live-request-delivery.discriminator01` | 10/10 (incl. LIVE-RD-09 decomposition delivery, LIVE-RD-10 evidence authority) |
| renderer/delivery witness | `task-work-ledger.active-objective-delivery` | 23/23 |
| dedicated bridge suite | `vitest run --config vitest.config.c2-4-c-bridge.ts` | 20 pre-existing failures at `ENTRY_HEAD` vs 22 with the ACT; the 2 extra are cross-suite parallelism artifacts in one unrelated suite, which passes 8/8 in isolation |
| `check-types` (protos + tsc + compat + webview) | `bun run check-types` | exit 0 |
| touched-file lint + format | `biome lint` / `biome format` | clean |
| native FWL validation | `leamas ledger validate` | `ledger validation PASSED` |

No unrelated full-suite sweep was used as a gate (the base suite carries pre-existing
environmental failure load; a filename-scoped scan shows that none of its 77 failing files
reference this ACT's surfaces — see `08-full-vitest-baseline.txt`).

## W5 — Dogfood 07 (packaged handoff)

The qualified exact HEAD is packaged as a VSIX and handed off. The dogfood run repeats the
**same Keycloak task with the same model configuration**, with **no operator decomposition
guidance**, and measures:

- charged root rounds before the first committed breakdown;
- quality and admissibility of the child obligations actually proposed;
- time to the first resolved (verified/attested) child;
- objective adherence across the whole session;
- reuse of previously acquired evidence;
- time to the first useful engineering deliverable;
- settlement overhead;
- automatic terminal completion;
- provider token and cache overhead.

**Behavioural target** for this compound task: meaningful decomposition **before the first
full eight-round root quantum**, without sacrificing engineering quality. This is a
behavioural target, **not** a new hard runtime invariant — nothing in the runtime enforces
it, and the host remains a non-planner.

**REC-06 acceptance remains PENDING until this LIVE qualification is run.** The classification
of the historical subject stays `OPERATOR_ASSISTED_LIVE`; this ACT claims the bounded
instruction repair and its conservation, not autonomous qualification.

## Limits of this claim

- The historical subject is operator-assisted: the evidence supports the guidance hypothesis
  but does not isolate the instruction as the sole cause of the 32 root rounds.
- The three standings are derived from committed state; deeper nesting is treated as
  "decomposed parent" (existing semantics) by construction, not separately dogfooded.
- At the 1,200-character bound the root objective *excerpt* is dropped for a maximal
  objective. Recoverability is through `inspect {complete:true}`, which is asserted, but the
  model must choose to retrieve it.
- No VSIX-level behavioural measurement is claimed here. Packaging is a handoff artefact; the
  measurement belongs to Dogfood 07.

documenting a value the model can never see.
