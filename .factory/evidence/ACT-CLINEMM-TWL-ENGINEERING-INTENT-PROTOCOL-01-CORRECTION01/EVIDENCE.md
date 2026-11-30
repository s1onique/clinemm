# ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 — CORRECTION-01 Evidence

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06` (acceptance **pending**, unchanged)
- REVIEWED / ENTRY HEAD: `9ed8ff8f3c377f9a6fc1771b45f4ca1b40c0beb9`
- Authority: native FWL (`.leamas/ledger`)
- Terminal disposition: **`PASS_ENGINEERING_INTENT_PROTOCOL`**
- Packaging: **NOT performed** (held by `P0-PARENT-ASSURANCE-CONSERVATION`)

## W0 — Entry

`git rev-parse HEAD` = `9ed8ff8f3c377f9a6fc1771b45f4ca1b40c0beb9` (matches
REVIEWED_HEAD). `git status --short` was empty before any edit. No `.elm` source,
no kernel, no coordinator source, and no packaging artefact was modified.

Preserved from the accepted ACT: the one-token surface, host-owned continuation
(runtime-owned scheduling), the composed `yield_quantum` + `select_item` handoff,
and the composed semantic completion. The Elm architecture was not reopened.

## W1 — P0 parent assurance conservation

### Cause (established from source, not assumed)

`Transition.elm` `breakdown` sets the parent state to `InProgress` **when the
parent is `root`** and `Decomposed` for every other parent:

```
parentState = if parentItemId == "root" then InProgress else Decomposed
```

The predecessor adapter gated its unresolved-children check on
`item.state === "decomposed"` and only inside the branch for items with no open
verification request. A semantic ROOT with a mandatory machine-verifiable child
therefore skipped the check and could commit an attestation while the child was
outstanding — and an already-open root request skipped it as well.

### Reproduced through the REAL seam

`vitest run … task-work-ledger.host-assurance-authority.test.ts` — matrix added
in this correction, driving `buildTaskWorkLedgerTool` → session binding →
`TaskWorkLedgerCoordinator` → compiled Elm kernel.

| Arm (semantic ROOT + mandatory machine child) | Pre-repair observation |
| --- | --- |
| 1. root `in_progress`, child `pending` | disposition `committed`; root `attested`; child untouched |
| 2. non-root parent `decomposed`, grandchild `pending` | `refused` (`unresolved_children:container`) — guard worked |
| 3. root `awaiting_verification` (open request), child `pending` | disposition `committed`; root `attested`; request consumed |
| 4. all mandatory children host-verified | composition committed; terminal gate needed a separate evaluation |

Pre-repair RED (captured verbatim):

```
AssertionError: expected 'committed' not to be 'committed'      (existing W1.A control)
AssertionError: expected 'committed' to be 'refused'            (arm 1)
AssertionError: expected 'committed' to be 'refused'            (arm 3)
AssertionError: expected 'initialized' to be 'completed'        (arm 4, terminal status)
```

### Repair (completion boundary, no second authority)

`ledger-tool.ts` now resolves the parent's child obligation from the kernel's own
projection before any request is composed or any attestation is proposed:
`unresolvedMandatoryChildren(model, projection.mandatoryOutstanding, itemId)`
intersects the parent's authoritative `childItemIds` with the kernel's
`mandatoryOutstanding`. A missing child is unresolved; a withdrawn/verified/
attested child is resolved. No eligibility set is re-implemented, and the check
is **not** conditioned on the parent's lifecycle state, so `in_progress`,
`decomposed` and `awaiting_verification` all refuse identically with
`unresolved_children:<parent>`, `blockedItem`, and `blockedBy`.

The terminal gate is unchanged and is no longer the only protection: the
premature attestation itself is refused (arm 1 keeps `pendingRequestRevision`
null; arm 3 leaves the open request unconsumed).

### GREEN

```
task-work-ledger.host-assurance-authority.test.ts   13 passed
```

Arm 4 drives `coordinator.evaluateCompletion()` (the production terminal
transition the session host invokes) and observes
`status.kind: terminal`, `disposition: completed`,
`reason: parent_completion_authorized`, projection `terminal: completed`, with
the machine child still `verified`, zero child attestations and an empty
`mandatoryOutstanding`.

### Necessity (ablation, W1 only)

Disabling only `unresolvedMandatoryChildren` (returning `[]`) makes exactly the
five assurance controls fail — `semantic-completion.ts` W7 child control, W1.A,
arms 1–3 — while the three mutation-authority controls stay green:

```
Tests  5 failed | 23 passed (28)
```

Restoring the guard returns 28/28.

## W2 — Bounded mutation-authority discriminator

### Actual dispatch concurrency (inspected before any serialization)

The token check lives in the model-facing tool (`runLedgerProposal`), which reads
`coordinator.engineeringRevisionValue()` and only then awaits the coordinator.
The coordinator serializes the KERNEL application (`run` → `tail` chain →
`runExclusive`, which passes `expectRevision: previous.revision`), but that is
AFTER the tool's token check. Two tool dispatches on the same binding can
therefore both observe token N and both pass. No production boundary below the
tool compares the model's token to the engineering revision at dispatch time.

### Reproduced (same token, one composed arm)

`vitest run … task-work-ledger.mutation-authority.test.ts` (new witness):

- two concurrent `propose_breakdown` intents at the same token →
  `['committed','committed']` (RED: two commits, no stale refusal);
- two concurrent `select` intents at the same token, the second landing on an
  owned quantum (the composed `yield_quantum` + `select_item` path) →
  `['committed','committed']` (RED).

### Repair (existing authority boundary, ordering only)

`withMutationAuthority(binding, task)` puts the token check AND the transitions it
authorises into one per-binding section, so the token observed is the token in
force when the transition is applied. The same existing token check refuses the
superseded intent as `stale_proposal`; no new authority, no transaction
framework, no atomic-persistence claim.

### GREEN (3/3)

```
✓ two ordinary intents formed at the SAME token: only one holds the authority
✓ a composed intent cannot commit after another intent consumed its authority
✓ renewed authority: the same intent succeeds once re-formed against the advanced token
```

### Necessity (ablation, W2 only)

Making `withMutationAuthority` a pass-through fails exactly the two concurrency
controls; the 13 assurance controls stay green:

```
Tests  2 failed | 14 passed (16)
```

## W3 — Small protocol cleanup

- A blocked item can never be attested, so the `attestation_without_request`
  guidance no longer says "resend". When the item state is `blocked`, the refusal
  names `blockedItem`, the `blockedBy` prerequisites still outstanding in the
  kernel's projection, and the action that can clear them. Control:
  `W3 — blocked-item attestation refusal` (green, and asserts the old wording is
  absent).
- The W5 comparison table (ACT document and predecessor `EVIDENCE.md`) now
  separates three sources: the executed repaired arm, the executed
  predecessor-protocol emulation arm, and the historical live counts observed in
  messages 126–235. The earlier attribution of 3 ownership refusals and 2
  completion-protocol refusals to the predecessor arm was wrong; those are live
  counts and the executed predecessor arm produced neither.
- The revision-134 root-fallback observation is RETAINED as an outstanding live
  behavioural investigation (recorded in the predecessor evidence document). No
  scheduling policy was modified.


## W4 — Gates (executed)

| Gate | Command | Result |
| --- | --- | --- |
| Full TWL inventory | `vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger` | **16 files, 177 passed / 0 failed** |
| New/corrected assurance controls | `… task-work-ledger.host-assurance-authority.test.ts` | **13 passed / 13** |
| New mutation-authority witness | `… task-work-ledger.mutation-authority.test.ts` | **3 passed / 3** |
| Connected bridge witnesses | `vitest run --config vitest.config.c2-4-c-bridge.ts twl-production-lifecycle.final-closure01 twl-connected-lifecycle.amendment01` | **2 files, 3 passed / 3** |
| Typecheck | `tsc --noEmit -p tsconfig.json` (apps/vscode) | **exit 0, no output** |
| Lint/format (4 touched TS files) | `biome check --config-path ./biome.jsonc …` | **clean, exit 0** |
| Native Elm qualification | `ELM_BIN=… ELM_TEST_BIN=… ./elm/task-work-ledger/scripts/test-elm.sh` | **TEST RUN PASSED, 20 passed / 0 failed** |
| FWL validation | `leamas ledger validate` | **ledger validation PASSED, exit 0** |

Ablation summary (each run with the other correction intact):

| Ablation | Failures | Collateral |
| --- | --- | --- |
| W1 child-obligation guard disabled (`return []`) | 5 (`semantic-completion` W7 child control, W1.A, arms 1–3) | none: 23 passed, W2 controls green |
| W2 dispatch serialization disabled (pass-through) | 2 (both concurrency controls) | none: 14 passed, assurance controls green |

## Source identity

| File | Size | SHA-256 |
| --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` | 47,205 B | `18229b59275806d20f98c2ec74afe76af926798f95cc57996018049d4f44c205` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.host-assurance-authority.test.ts` | 29,690 B | `25a3d1caf492bbfc4c0549b4a7150923b14df26c06ef5a839627b5ed4f6fd2b3` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.mutation-authority.test.ts` | 6,603 B | `6a9c9057210bda0cc08266276294e569abaee55ee98567e0aa1ca53803779543` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.semantic-completion.test.ts` | 29,586 B | `83cca33308889486e8a4572e55224c563b0ef3f351d7c7556053e603fe14e597` |
| `.factory/acts/ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01.md` | 13,710 B | `f45e2ce33c9a50e2af29a612a3c264d19a90aaf6499f2c8c2d88dbffe1a464af` |

`session-host.ts`, `coordinator.ts`, the Elm sources and the compiled kernel are
byte-identical to REVIEWED_HEAD.

## Remaining live obligations

1. **REC-06 acceptance remains pending.** This correction does not accept it.
2. **Live-model effectiveness remains unclaimed.** The W5 numbers are a
   scripted-model protocol comparison; the only substituted boundary is model
   transport.
3. **Revision-134 root fallback** — the host may continue the `root` container
   while its children are `awaiting_verification`, via the existing
   `selectContinuationTarget` fallback. Recorded as an outstanding live
   behavioural investigation; scheduling policy was not changed here.
4. **VSIX packaging** was not performed and remains held by
   `P0-PARENT-ASSURANCE-CONSERVATION`.

## Terminal disposition

`PASS_ENGINEERING_INTENT_PROTOCOL`.

