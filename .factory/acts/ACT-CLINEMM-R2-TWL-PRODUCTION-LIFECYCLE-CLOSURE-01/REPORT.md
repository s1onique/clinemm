# ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01

PRIMARY_ITEM: EPIC-CLINEMM-IECR/REC-06
REVIEWED_HEAD: 9cce9a95bb81a98382f56331d0d0ea851a96ac97
ENTRY_DISPOSITION: TWL_RUNTIME_SCHEDULING_AUTHORITY_ESTABLISHED_WITH_BOUNDED_CORRECTIONS
AUTHORITY: LEDGER_AUTHORITATIVE
DOGFOOD ACTIVATION: remains unauthorized (not performed)

TERMINAL DISPOSITION: **PARTIAL_TWL_IMPLEMENTATION**

## Why this disposition (read first)

The ACT's binding entry disposition was **not** accepted at face value. Three
lifecycle authority defects are reproduced and repaired (§W1.A, §W1.C, §W3), and
the predecessor ACT's evidence identity is corrected (§W0). **The top
disposition `TASK_WORK_LEDGER_READY_FOR_DOGFOOD_PACKAGING` is NOT claimed**,
because its mandatory precondition — the W6 primary end-to-end production
lifecycle witness including *semantic completion under an explicitly authorized
assurance policy* — cannot be satisfied without an Elm-kernel contract change
that this ACT deliberately did not half-implement. See §W4/W5/W6.

No claim below rests on an unexecuted gate.

## W0 — trust and evidence identity correction

**Defect (confirmed, then corrected).** The nine evidence records and the
execution receipts of `ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01`
recorded `tested_source_head = 76ac6523f` (ENTRY_HEAD). The implementation commit
was `3ba6be84a`.

**Identity established by execution, not assertion**
(`06-source-identity-correction.txt`): every digest in that ACT's
`05-source-identity.txt` matches `3ba6be84a` and does not match `76ac6523f`; the
two witness files do not exist at `76ac6523f` at all (empty digest);
`canonical-event-subscription.ts` is identical at both heads; the compiled-kernel
digest `07f08632…` is a gitignored build artifact, verified unchanged in the
working tree.

**Action.** The nine associations are withdrawn and re-bound to `3ba6be84a`
through native ledger authority. The original artifacts are **not rewritten** and
**not deleted**; a conserved correction receipt is added instead. No historical
commit was rewritten. All 69 predecessor witnesses were preserved.

## W1.A — attachment lifetime (defect reproduced, then repaired)

1. **Disposal destroyed requirement authority.** `disposeTaskWorkLedgerBinding`
   called `clearSchedulingState`, which deleted the session's recorded attachment
   REQUIREMENT together with the transient scheduling state. A session whose
   ledger is *required* then looked exactly like a session on which TWL was never
   enabled, so the completion gate **failed open** — incumbent completion
   semantics were silently substituted for missing engineering authority.
   Fixed: disposal removes the EXECUTION binding and the transient scheduling
   state, and re-records the requirement as `required` / `binding_disposed`. The
   requirement is cleared on disposal only on positive evidence of a conserved
   terminal completion.
2. **A stale runtime could mutate a successor binding.** A binding captured by a
   tool outlived its registration, while a successor binding for the same session
   owns the same durable sidecar. Fixed by a currency guard at the model surface:
   a mutation is admitted only while the captured binding is still the registered
   binding for its session; otherwise `stale_binding` is reported and no durable
   write occurs.
3. Controls added: required-ledger disposal holds completion; never-required
   session keeps incumbent semantics; initialized task resumed with the opt-in
   removed restores and is not re-initialized; marker-without-snapshot fails
   closed; corrupt snapshot fails closed; terminally completed ledger is not
   turned into a held one by disposal. All six pass; (1) and (2) FAIL on the
   unmodified seam.

## W1.B — completion composition

The predecessor ordering correction (incumbent constraints first; the
state-mutating gate only when nothing incumbent refuses) and the terminal-tool
(`submit_and_exit`) gate consultation were inspected in the executed source and
are unchanged by this ACT; their witnesses still pass
(`agent-runtime.completion-authority-composition`,
`runtime-completion-authority`). This ACT adds no second completion authority and
no distributed transaction. The cancellation-during-completion-evaluation control

## W1.C — bounded hygiene

1. **Quantum-count label (wrong).** The kernel resets the quantum to
   `roundsUsed = 0` in the very transition that emits `yield_to_parent`
   (`Transition.elm`, `record_round`), and the notice read the count from the
   POST-commit model — so an exhausted quantum was reported to the model as
   `0/8` chargeable rounds. Fixed: the label is taken from the PRE-charge
   committed quantum, so it names the round that actually reached the boundary.
2. **Revision label (unconsumable).** The notice advertised the committed
   `revision`, while the model-callable tool validates proposals against the
   ENGINEERING revision (round charging advances `revision` but not what the task
   owes). A model that followed the notice verbatim was therefore refused
   `stale_proposal` **by construction**. Fixed: the notice advertises
   `engineeringRevisionValue()`. The control proves the label is consumable — a
   mutation formed exactly from the advertised number commits.
3. **Temporary fixture cleanup restored** in the new suite (per-test temp root
   removed; bindings disposed).
4. **500-line policy.** `session-host.ts` reached 715 effective lines. The model
   surface was split into `ledger-tool.ts` (328 effective) along the existing
   seam; `session-host.ts` is 403 effective. The tool module owns no registry, no
   attachment authority and no lifecycle state, so it cannot become a second
   lifecycle owner. No behaviour change (82/82 still pass).
5. One predecessor assertion encoded the *defective* round-identity format
   (`<session>:turn:<n>`). It was corrected to the activation-scoped format and
   STRENGTHENED (scope prefix + pairwise uniqueness), not weakened.

## W2 — production lifecycle reconnaissance (what is authoritative)

| Boundary | Actual seam | Authoritative? |
| --- | --- | --- |
| Round occurrence | `AgentRuntime` `turn-started` | yes |
| Round number | `AgentRuntime` `state.iteration` | yes, but **resets per activation** |
| Run identity | `AgentRuntime.state.runId` (`createUID("run")`) | created per `execute()`, but documented **diagnostic-only** for TWL semantics |
| Ledger revision | compiled Elm `advance` | yes |
| Engineering revision | coordinator projection of committed history | yes (accounting vs engineering) |
| Scheduling effect | committed Elm `yield_to_parent` | yes |
| Notice | host-consumed projection of the committed effect | projection, never authority |

**Iteration numbering DOES restart between activations**: `execute()` sets
`state.iteration = 0` before the loop, so the first `turn-started` of every
activation is again `iteration === 1`. The `runId` that could discriminate
activations is explicitly documented in `canonical-event-subscription.ts` as
diagnostic-only ("production MUST NOT branch on this value for any semantic
decision"), so it was not used as semantic authority — the activation baseline is
derived from committed ledger state instead.

## W3 — durable execution and scheduling conservation (defect reproduced, then repaired)

**Defect.** The round identity was `${sessionId}:turn:${iteration}`. Because the
runtime restarts `iteration` at 1 in every activation, the first round of a
restored session collided with the first round of the predecessor activation, and
the kernel — correctly, for a replay — returned `NoEffect`. Genuinely NEW rounds
after restore were therefore never charged and quantum accounting silently
stopped advancing.

**Repair (no new durable queue, no new reducer, no new inference).** The identity
is scoped to the execution ACTIVATION by the committed revision the activation
attached at: `${sessionId}:rev<baselineRevision>:turn:<iteration>`. The baseline
is a durable fact, not a counter:

* a round charged during activation A advances the durable revision, so
  activation B necessarily restores at a HIGHER revision and cannot collide with
  A's identities;
* if A charged nothing, no identity of A was ever recorded, so there is nothing to
  collide with;
* inside one activation the baseline is fixed, so a genuine replay keeps the same
  identity and is never charged twice.

Evidence (observed ids in `01-twl-suites.txt`): activation 1 produced
`…:rev1:turn:{1,2,3}`; after dispose + restore, activation 2 produced
`…:rev6:turn:{1,2}` — five distinct identities, each new round reporting
`quantumAdvanced === true`. The exact predecessor identity still does not
double-charge (`quantumAdvanced === false`).

Scheduling-information conservation across interruption: the notice is derived
from committed state and consumed at most once. After a committed expiry followed
by interruption and restore, **no notice is fabricated** (control passes) and the
outstanding item remains outstanding with its full round history conserved.

that W1.B asks for is **not** added — see §Not done.


## W4 / W5 / W6 — not established by this ACT

* **W4 (compaction + task-contract projection).** The production `beforeModel`
  composition appends one user-role notice and leaves the stable system prompt and
  tool schema untouched (verified in the executed source and by surviving
  witnesses). The *actual compaction seam* was not exercised end to end here, so
  conservation across a real compaction is **not claimed**.
* **W5 (bounded semantic completion policy).** Not implemented. The compiled Elm
  kernel has exactly two completion outcomes for an authorized condition:
  `hold_parent_completion` (awaiting verification / blocked / unfinished /
  parent condition unverified) and `authorize_parent_completion` (root
  host-verified). A semantic obligation therefore has **no** authorized acceptance
  route other than operator scope withdrawal. Adding one requires an Elm contract
  change: a completion-policy field in the domain + snapshot codec + snapshot
  invariants, a new tagged operation and transition branch, a kernel rebuild with
  a new digest, and the matching model-surface operation and projection. That is
  a bounded but real kernel amendment; because Elm is the sole transition
  authority, it was **not started rather than half-implemented**.
* **W6 (primary end-to-end lifecycle witness).** Not created: it depends on W5 to
  reach truthful semantic completion without privileged withdrawal, and the ACT
  forbids manufacturing operator withdrawal as success.

The predecessor knowledge record remains correct and unchanged:
`SEMANTIC_COMPLETION_AUTHORITY_UNAVAILABLE`, with the bounded obligation
preserved.

## W8 — qualification

| Gate | Result | Receipt |
| --- | --- | --- |
| TWL suites (7 files) | **82 passed** (69 predecessor + 13 new) | `01-twl-suites.txt` |
| RED discriminator (controls vs unmodified seam) | **5 of 13 fail**, then green | `02-red-discriminator.txt` |
| apps/vscode typecheck (`tsc --noEmit`) | exit 0, no diagnostics | `03-typecheck.txt` |
| Touched-file lint/format (biome) | 0 errors (2 infos) | `04-lint.txt` |
| Source identity (digests) | bound; kernel digest unchanged | `05-source-identity.txt` |
| Evidence-identity correction | identity established | `06-source-identity-correction.txt` |
| Module-size policy | 403 / 328 / 321 effective | `07-module-size.txt` |
| Compiled Elm kernel build + smoke | 9/9 checks PASS | §Kernel below |
| Elm-native tests | **NOT_EXECUTED** | prerequisite missing: `elm-test` is not installed (`which elm-test` → not found); Elm sources are UNCHANGED by this ACT, so no Elm-native regression is possible |
| `sdk/packages/agents` typecheck | unchanged source (`894856f5…` identical to predecessor) | not re-run; no delta |

### Kernel smoke (executed)

```
cd apps/vscode/elm/task-work-ledger && node scripts/smoke-test.mjs
PASS ready / initializedRevision1 / duplicateEvidenceIsNoEffect /
duplicateEvidenceDidNotBumpRevision / yieldKeepsItemUnfinished /
yieldPreservesCheckpoint / completionHeldWhileUnfinished /
completionNotAuthorized / unknownTagFailsClosed
```

Elm sources are unchanged, so the compiled kernel digest is unchanged
(`07f08632…`) and no rebuild was required. The bridge still compiles the kernel
from source on load (observed: “Compiled in DEV mode”), so the smoke receipt is
bound to this execution.

## Not done (explicit)

* W5 semantic completion policy and W6 primary lifecycle witness (see above).
* W4 real-compaction integration witness.
* Cancellation/abort-during-asynchronous-completion-evaluation control
  (W1.B / W7).
* Compaction-with-outstanding-work, truthful-incomplete-termination and
  legitimate-completion-after-restore controls that depend on W4/W5.
* No VSIX build, no forced live compaction, no PCK/Kurchatov/Factory/Leamas
  development, no live dogfood.

## Files

Modified:
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — disposal keeps
  requirement authority; activation-baseline round identity; notice labels
  (quantum count + engineering revision); stale-binding currency guard; model
  surface extracted.
- `apps/vscode/src/sdk/__tests__/task-work-ledger.production-runtime.c24-c-bridge.test.ts`
  — round-identity FORMAT assertion corrected and strengthened.

Added:
- `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` — model surface (split
  under the 500-line policy).
- `apps/vscode/src/sdk/__tests__/task-work-ledger.production-lifecycle-closure.test.ts`
  — 13 focused controls.

## Disposition

`PARTIAL_TWL_IMPLEMENTATION`

REC-02/05/06/09/10 acceptance remains **pending**. Retained successor work: W5
bounded semantic completion policy (Elm contract amendment), W6 primary
end-to-end lifecycle witness, W4 real-compaction/task-contract integration,
cancellation-during-completion controls, exact-head packaging, ordinary live
dogfood (still unauthorized), measured provider-cache displacement.
