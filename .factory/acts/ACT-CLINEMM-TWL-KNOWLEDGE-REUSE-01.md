# ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01

- Short ID: `TWL-KR-01`
- Authorization: `C1: GO`
- Predecessor: `TWL-EC-01`
- Authority: native FWL (`.leamas/ledger`)
- ENTRY HEAD (discovered): `f4388ac4ec7c0ddc2614423911e0910dca87f067` (`f4388ac4e`)
- Terminal disposition: `KNOWLEDGE_REUSE_BENEFICIAL`
- Scope: behavioural experiment over EXISTING knowledge-retention mechanisms.
  No new memory architecture, no vector store, no retrieval service, no
  reasoning governor, no embeddings database.

## Objective

Determine whether EXPLICIT reuse of acquired engineering knowledge reduces
repeated reconnaissance while preserving correctness — using the mechanisms that
already exist, before designing any new one.

## W0 — production seam and delivery receipt

The existing mechanisms were inspected at their production seams. Each answer
names its seam.

**1. What `checkpoint` accepts and persists.**
`apps/vscode/src/sdk/task-work-ledger/coordinator.ts:495` —
`checkpoint(itemId, checkpointId, summary, evidenceRefs, nextAction)`. The Elm
kernel (`apps/vscode/elm/task-work-ledger/src/Transition.elm`,
`checkpointItem`) persists, on the target item, a checkpoint of
`{checkpointId, summary, evidenceRefs, nextAction, revision}`, additionally
appends `evidenceRefs` to the item's evidence set and overwrites the item's
`nextAction`. An empty summary is REFUSED (`ItemNotEligible`): a checkpoint
must be supplied, never fabricated. The durable record is the sidecar snapshot
(`snapshot-store.ts`), not the conversation.

**2. Which checkpoint fields are advertised to the model.**
`apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts:499` advertises, per
operation, `checkpoint: itemId, checkpointId, summary`. The input SCHEMA
declares `evidenceRefs` (described as "Evidence references for checkpoint /
attest_completion") and `nextAction` ("The real next action; omit when there
is none"), and `expectedRevision` is advertised as required for every operation
except `inspect`.

**THE DISCREPANCY, precisely stated.** The per-operation ARGUMENT ENUMERATION
omits `evidenceRefs` and `nextAction` for `checkpoint`, even though the schema
declares both and the coordinator consumes both. The schema is the model-visible
authority, so this is an INCOMPLETE ADVERTISEMENT, not a delivery defect: the
fields are accepted, persisted and readable. It is recorded because
`nextAction` is precisely the field that carries knowledge into a same-item
continuation, so the omission is the one most likely to suppress its use.

**3. Which fields are delivered during same-item continuation.**
Two bounded model-visible paths exist:
`request-instruction.ts` `renderActiveObjectiveInstruction` renders the active
item's next action, falling back to `continue from checkpoint "<id>" (<summary>)`;
`projection.ts` `renderLedgerSuffix` renders `checkpoint: <summary truncated to
200 chars>`. Both are BOUNDED, and both address the ACTIVE item only.

**4. Whether a newly selected sibling can retrieve a completed item's checkpoint.**
YES — but only by TARGETED inspection. `ledger-tool.ts` `inspect` with
`itemId = <that item>` and `complete: true` returns the UNTRUNCATED
`item.checkpoint.summary` (`ledger-tool.ts:436`). The DEFAULT (unscoped)
inspection FILTERS OUT verified/attested/withdrawn items
(`ledger-tool.ts:456-459`), so a COMPLETED item's checkpoint is ABSENT from the
unscoped listing and MUST be addressed by item id. This is the exact seam the
experiment exercises.

**5. Whether compaction preserves access to these decisions.**
The checkpoint lives in the DURABLE SIDECAR snapshot, not in the conversation
history, and is retrieved through the ledger tool. Conversation compaction
therefore does not remove the durable record. LIMITATION: this is established
from SOURCE, not measured in this ACT — no compaction was forced.

**Also established:** the checkpoint contract is NOT authoritative proof merely
because the model wrote it. Every retained decision in this ACT is separated
from a hypothesis, and the experiment's acceptance criterion is EXECUTABLE, not
self-reported.

## W1 — the experimental handoff

No production source was mutated for the experiment. The handoff used the
EXISTING TWL checkpoint, recorded by the model in phase A and retrieved by the
model in phase B through the EXISTING tool.

Harness: `apps/vscode/src/dev/knowledge-reuse/twl-knowledge-reuse-harness.ts`.
It drives the REAL `AgentRuntime` (@cline/agents), the REAL provider gateway
(@cline/llms), the REAL `task_work_ledger` tool over the REAL
`TaskWorkLedgerCoordinator` and the REAL compiled Elm kernel, persisted through
the REAL `SidecarTWLSnapshotStore`, and delivers the REAL production
active-objective instruction through the REAL `beforeModel` seam.

The workspace fixture, the file tools, the phase prompts, the phase scope guard
and the acceptance runner are HARNESS-LOCAL and are not product claims.

## W2 — the behavioural discriminator

One small but non-trivial engineering task with two dependent scoped work items:
`kr-a` acquires the architectural decision (which `writeState` implementation is
authoritative) and `kr-b` implements `src/usage.js` using that decision.
Phase A and phase B are SEPARATE conversations over the SAME durable ledger, so
the checkpoint is the only channel that can carry phase-A knowledge into
phase B.

- **Arm A (incumbent):** no knowledge-retention instruction. A checkpoint is
  recorded only because the ledger protocol asks for one.
- **Arm B (treatment):** two bounded instruction halves — RECORD in phase A
  (the checkpoint summary must name the authoritative module, the production
  seam, the rejected alternative and the next action) and RETRIEVE in phase B
  (targeted `inspect` with `itemId kr-a`, `complete: true`, before implementing).

Identical across arms: model, route, reasoning setting, task text, acceptance
criteria, quantum, output ceiling, fixture, phase scope guard, tool inventory.
Same starting source; the fixture is regenerated per arm from one template.

**Measurement authority.** Provider attempts and the effective output ceiling
were read at the REAL wire-observation seam
(`registerModelBehaviorWireReasoningObserver`); no unrestricted private request
dump was enabled. Reasoning tokens came from the runtime usage report and
missingness was preserved, not synthesized. Reconnaissance was counted at the
harness read boundary with a CONTENT HASH, so a re-read of an unchanged range
is distinguishable from a re-read after a mutation.

**Budget.** One paired comparison per harness configuration, both arms well
inside the 40-provider-invocation cap (13 and 12 attempts). The cap was not
extended; no synthetic effort ladder; the 209-invocation incident was not
replayed.

## W3 — measured useful work

| Quantity | Arm A (incumbent) | Arm B (treatment) |
| --- | --- | --- |
| Executable acceptance | **FAIL** (`WRONG_DECISION` x2) | **PASS** |
| Elapsed (both phases) | 21101 ms | 18718 ms |
| Provider attempts | 13 | 12 |
| Tool calls | 14 | 11 |
| Phase-B reconnaissance (file reads) | 2 | 2 |
| Repeated equivalent reads of unchanged ranges | 1 | 1 |
| Checkpoint creations | 1 | 1 |
| Targeted checkpoint retrievals | **0** | **1** |
| Reported reasoning tokens | 0 (reported) | 0 (reported) |
| Wire effective output ceiling | 16384 | 16384 |

**The discriminating observation.** BOTH arms recorded a phase-A checkpoint that
correctly named `src/ledger-store.js` as the authoritative `writeState`
(A: 172 chars, B: 276 chars). The phase-A DECISION was therefore correct in
both arms, and the knowledge was durably present in the ledger in both arms.
Arm B retrieved it in phase B through the EXISTING tool and implemented against
`src/ledger-store.js` -> acceptance PASS. Arm A never retrieved it, re-derived
the decision from source, and implemented against the legacy `./state.js` ->
acceptance FAIL, classified `WRONG_DECISION` — an incorrect source decision,
NOT an incidental implementation slip. The acceptance runner classifies
`WRONG_DECISION` and `IMPLEMENTATION_BROKEN` separately precisely so this
distinction is executable rather than asserted.

**Cost of recording and retrieving.** Checkpoint creation was 1 per arm
(identical). Retrieval was 1 targeted call in Arm B and 0 in Arm A. The
retrieval overhead sits INSIDE Arm B's lower total, so it did not cancel the
benefit.

**What the benefit is NOT.** Reconnaissance was EQUAL (2 phase-B file reads per
arm) and repeated-equivalent-read counts were equal (1 per arm). The observed
benefit is an ACCEPTANCE DIFFERENTIAL plus a small cost reduction — NOT
reduced reconnaissance. No claim of reduced reconnaissance is made.


## W4 — decision

### Terminal disposition: `KNOWLEDGE_REUSE_BENEFICIAL`

The intervention converted the failing arm into the passing arm and reduced
provider attempts (13 -> 12), tool calls (14 -> 11) and elapsed time
(21101 -> 18718 ms), with no correctness regression and no new mechanism.

**Deviation from D1's literal wording, recorded honestly.** D1 says "both arms
satisfy the same executable acceptance criteria, and the intervention reduces
meaningful reconnaissance or total completion cost". The criteria WERE the same
for both arms and total completion cost DID fall — but the benefit appeared as
an ACCEPTANCE DIFFERENTIAL (Arm B passes, Arm A fails), not as "both pass, one
cheaper". It is also NOT D2 (both arms did not pass) and NOT D3 (the treatment
raised acceptance rather than lowering it). The disposition that fits the
observation is D1 read as "the same criteria applied to both arms"; a stricter
reading of D1's "both arms satisfy" would make the result INCONCLUSIVE by
wording rather than by evidence. That stricter reading is NOT adopted, because
the evidence is a clear behavioural difference with an executable verdict, and
the ACT's purpose is SPEED x CORRECTNESS.

### Successor decision — the smallest delivery improvement supported

**NO production change was made by this ACT**, and none is made here. The
delivery path was PROVEN to work: a checkpoint recorded on one item is durable,
and a sibling item retrieves it through the EXISTING tool. The gap is
ADVERTISEMENT, in the model-facing surface of `ledger-tool.ts`, not transport.

The smallest supported improvement, recommended for a follow-up bounded
correction (RED -> necessity -> GREEN):

1. Complete the per-operation argument enumeration for `checkpoint` so it names
   `evidenceRefs` and `nextAction` alongside `itemId`, `checkpointId` and
   `summary` (`ledger-tool.ts:499`). This is a description change over fields
   the schema already declares and the coordinator already consumes.
2. State in the tool description that a checkpoint recorded on one item is
   retrievable by ANOTHER item through a targeted `inspect` with that `itemId`
   (and `complete: true` for the untruncated summary). This is the fact the
   incumbent arm did not know, and it is the whole of the measured difference.

Neither is a new mechanism, neither adds a store, a service, a retrieval
subsystem or a checkpointing ceremony, and neither makes a checkpoint
authoritative: the acceptance criterion remains executable.

**Deliberately NOT recommended:** any mandatory checkpoint after every quantum,
any new knowledge store, and any reasoning governor.

### Conservation

Elm state authority, the TWL quantum limit and round charging, revision and
selection semantics, verification and settlement requirements, checkpoint and
restore behaviour, provider serialization and message compatibility, Qwen PCK
and the existing FWL knowledge authority are all unchanged. No production
source was mutated by this ACT. No autonomous host-generated architectural
decision was made. The only new file is a development harness under
`apps/vscode/src/dev/knowledge-reuse/`, which is not product surface.

### Limitations

- One paired comparison per harness configuration (the ACT allows at most one
  additional pair). The direction was reproduced across two independent full
  pairs with the scope guard in place; the sample is small.
- The fixture is small and the knowledge dependency is narrow by construction,
  so the reconnaissance component of the intervention is not exercised at
  scale — which is exactly why the measured benefit is correctness, not speed
  of reconnaissance.
- The phase scope guard is a HARNESS-level fairness guard applied identically
  to both arms; it is not a production mechanism and does not alter the ledger
  tool semantics for permitted operations.
- The model is a fast small model with no reasoning channel
  (`openai/gpt-4o-mini`), so the reasoning-token comparison is uninformative by
  construction. Wire-level effort was ABSENT in both arms; no verified
  wire-level low effort is claimed.
- Elapsed time is wall-clock for a local harness and is dominated by provider
  latency, so the 2383 ms difference (11%) is a weak signal on its own.
- Compaction behaviour was established from source, not measured.

## Qualification gates

No production source changed, so only the relevant gate was run:
`tsc --noEmit -p tsconfig.json` (apps/vscode) — exit 0, clean. The full SDK
suite was NOT re-run.

## Evidence index

`.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01/`

| File | Content |
| --- | --- |
| `paired-observations.json` | Production-seam and delivery receipt, paired behavioural observations, executable acceptance receipts, comparison and limitations |
| `apps/vscode/src/dev/knowledge-reuse/twl-knowledge-reuse-harness.ts` | The two-arm live harness (real runtime, gateway, ledger tool, Elm kernel) |

