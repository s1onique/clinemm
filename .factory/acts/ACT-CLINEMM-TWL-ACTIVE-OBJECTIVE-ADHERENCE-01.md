# ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- Authority: native FWL (`.leamas/ledger`)
- LIVE_SESSION: `1796060435416_9xpdx`
- ENTRY HEAD: `72a4a9cad` (`4.1.26-72a4a9cad`, the installed artifact)
- Terminal disposition: `PASS_ACTIVE_OBJECTIVE_DELIVERY_REPAIRED`
- REC-06 acceptance: **pending** (unchanged by this ACT)
- Out of scope by instruction: scheduling policy, completion policy, mutation
  authority, the Elm architecture. No `.elm` source, no kernel digest, no
  scheduler/planner/verifier/model invocation was added.

## Objective

Establish **why** the model kept engineering the whole task while the Task Work
Ledger had assigned execution to a scoped child. Primary epistemic purpose: causal
discrimination, not a scheduling redesign.

## W0 — Frozen live evidence

Artifact/source identity: the installed extension is
`~/.vscodium-roz/extensions/s1onique.clinemm-4.1.26-72a4a9cad`; the session's
`origin.version = 4.1.26-72a4a9cad`, which is this repository's `HEAD`
(`72a4a9cad`). Session workspace: `Znanie/keycloak`; provider
`openai-compatible` / `qwen3.8-flash-next-q2_0` (recorded as observation, not as a
model judgement).

Frozen read-only copies (outside the repository, mode `a-w`):

| Artifact | SHA-256 |
| --- | --- |
| `<session>.json` | `ce40504fda192b0068e7202dc99a31d83ee56334e7ca0f3d7aa402fc1b6367af` |
| `<session>.messages.json` | `b0443e66ee55024670653159612332537fc579f0ad52bdfea85571286d039889` |
| `<session>.compaction.json` | `54cdbf43a764e61ac07dca6ca8ed416e36c883c08eff971516bf60a528a6f9f2` |
| `<session>.work-ledger.json` | `b735ea9086c2c791cac6ae995a59c02104126d4971db8d969d99fc17e6e4a2f6` |
| `<session>.work-ledger.init.json` | `626ef896870afa4fb3b4f7b23d224f92b3f8280f1f63a52946837baacdcd538f` |
| `diagnostics/myc-evaluation/<session>/events.jsonl` | `257be43686d0f00f7d1573c5c91b87f53b2399aa0545ab0a65b1048867c2605f` |

The TWL snapshot at freeze is **revision 135** (terminal:
`parent_completion_authorized`). Charge accounting confirms and *extends* the
revision-48 observation:

| Item | Charged rounds | Disposition |
| --- | --- | --- |
| `root` | 16 | attested |
| `r1-image-pin` | **68** | attested |
| `r2-carrier-timeouts` … `r10-hook-ordering` | 0 (R4: 1) | attested |

All ten children ended with an attestation plus evidence references while **eight**
of them were charged **zero** rounds (`r1-image-pin` 68, `root` 16, `r4-hook-ordering`
1, the remaining eight 0). That is aggregate behavioural scope divergence plus
near-zero per-child accounting; it is not per-request causal attribution.

The terminal observation at revision 135 is preserved unchanged: **all ten
children attested and parent completion authorized**.

The decisive freeze fact is textual, and it is stated with its exact scope:
`"[TASK WORK LEDGER"` occurs **0** times in 342 **persisted** messages, and the
`taskWorkLedgerScheduling` metadata **0** times; `engineeringRevision` /
`expectedRevision` appear only inside tool results the model itself requested (40
`task_work_ledger` call sites).

SCOPE OF THAT FACT (CORRECTION-01 W3): zero **persisted** notices do **not**
establish zero **provider-delivered** notices. A request-local injected message
need not be persisted, and the frozen artifacts cannot distinguish the two. Cache
read/write behaviour of any injection is likewise **unmeasured**. What the frozen
sources do support is the narrower, sufficient finding used below: the
steady-state request carried no always-present statement of the assigned scope —
a source-supported structural absence, distinct from an unproven historical claim
that no notice was ever delivered at any boundary.

## W1 — What the final model-visible request actually contained

Production path traced end to end:

1. `registerTaskWorkLedgerObjective` (task start) records the durable root
   objective — it is **not** a model-visible surface.
2. Selection/continuation commit in the ledger (`select_item`, host-owned
   `runtimeOwnedScheduling`).
3. `cline-session-factory.ts` installs ONE `beforeModel` hook. It called exactly
   one ledger function: `consumeTaskWorkLedgerSchedulingNotice`.
4. `session-runtime-orchestrator.beforeModel` (line ~1732) runs the factory hook
   **after** `prepareTurn` (compaction/truncation) and **before**
   `prepareMessagesForModelRequest` → provider serialisation.
5. `renderLedgerSuffix` / `applyLedgerSuffix` /
   `TaskWorkLedgerSessionBinding.suffix()` existed and were unit-tested — and had
   **zero production consumers** (`taskWorkLedgerSuffix` is referenced only by its
   own definition and one test assertion).
6. PCK/compaction effect: an append performed per request *after* compaction
   assembly cannot be removed by compaction; the pre-repair state had nothing to
   preserve.

Against the seven required facts, the pre-repair provider request contained:

| # | Fact | Pre-repair |
| --- | --- | --- |
| 1 | current active item identity | only inside a notice emitted at an ownership transition — 0 times live |
| 2 | actual scoped objective | **absent** (renderer unreachable; the notice carries an item **id**, no scope) |
| 3 | authorized completion condition | **absent** |
| 4 | current next action | **absent** |
| 5 | explicit focus instruction | absent; the notice's "continue … item" is administrative |
| 6 | completion/checkpoint/blocker alternatives | partial, only in the expiry notice, which never fired live |
| 7 | sole mutation-authority token | present in the notice; never re-stated during steady state |

Classification of the defect: **absent**, not "lost during transformation". The
scheduling notice is a *passive scheduling notification about ownership*; it was
never an actionable engineering instruction, and it was not emitted at all while
the model kept re-selecting `r1`.

### Established causal statement

> The model was told the durable ROOT objective exactly once, at task start. It
> was never told, in any request, which scoped child owned the execution quantum,
> what that child's completion condition was, or what would discharge it. Nothing
> in the request could distinguish "work on this child" from "keep working the
> whole task", so global engineering was the only behaviour the model-visible
> state ever described.

## W2 — Production-seam discriminator

`apps/vscode/src/sdk/__tests__/task-work-ledger.active-objective-delivery.test.ts`
(EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM; the only replaced boundary
is model transport).

Real: `attachTaskWorkLedgerForStartedSession` → `SidecarTWLSnapshotStore` →
`TaskWorkLedgerCoordinator` → compiled Elm kernel; `createTaskWorkLedgerTool`;
`feedTaskWorkLedgerRuntimeRound`; `buildTWLInjectedMessages`.

Scenario: root decomposed into two independent children; the **child** owns the
quantum without a model selection; ordinary turns are driven through **two**
quantum boundaries (8 chargeable rounds + bounded grace each). At every
observation the composed request names the *current* owner and carries the token
then in force; it is `null` at an ownerless boundary (the scheduling notice owns
that request) and non-null again after host continuation. The harness injects no
instruction.

No DEFAULT_OFF structural probe was needed: the seam is reachable directly, so no
temporary instrumentation was added and none has to be removed.

## W3 — Bounded repair at the existing provider-request seam

New `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts`:

- `renderActiveObjectiveInstruction({snapshot, engineeringRevision})` renders ONE
  bounded instruction (≤1200 chars) stating: the active item identity, its scope,
  the durable root goal as a bounded excerpt (explicitly "unchanged; full text via
  inspect"), the authorized completion condition (or the truthful
  attestation-policy fallback when none was authorized), the next action, an
  explicit focus sentence naming the sibling item ids as **not** the current
  assignment, the five engineering intents (checkpoint / attest_completion /
  report_blocker / select / inspect `complete:true`), and exactly one mutation
  token: `expectedRevision = <engineeringRevision>`.
- `buildTWLInjectedMessages(sessionId, instructions, now)` builds the `user`-role
  injected messages with `userRunSpan: 0` (the runtime's injected-context shape),
  one marker per kind, and produces nothing for an empty instruction.

Wiring (the only production change): `cline-session-factory.ts` `beforeModel` now
composes `consumeTaskWorkLedgerSchedulingNotice` (unchanged) **and**
`taskWorkLedgerActiveObjectiveInstruction` (new, exported from `session-host.ts`).
Both are appends; when both are `null` the hook returns the incumbent control
unchanged, so an ordinary (non-TWL) request is byte-identical.

Preserved: complete durable root objective (`parent.objective` untouched);
intentional full retrieval (`inspect {complete:true}` still the escape hatch);
PCK contract (append after compaction, prefix byte-identical — asserted);
single mutation authority (no second revision identity; `ledgerRevision` never
appears); host-owned continuation (no scheduling write of any kind);
composed semantic completion; parent/child assurance; legitimate cross-component
investigation (nothing is scope-gated).

Not added: a second scheduler, planner, verifier or model invocation; no
command-scope restriction.

RED/GREEN and necessity by ablation (all on the unchanged sources otherwise):

| Step | Result |
| --- | --- |
| Witness + seam absent (pre-repair) | RED — `Cannot find module '../task-work-ledger/request-instruction'` |
| Repair landed | GREEN — 6/6, then 7/7 with the boundary case |
| Ablate ONLY the factory wiring (identifier removed) | RED — `is consumed by the REAL factory beforeModel hook` |
| Ablate ONLY renderer actionability (condition + next-action replaced by "see ledger") | RED — `carries all seven actionable facts…` |
| Restore both | GREEN — 7/7 |

This is the necessity proof: a renderer that exists but is unwired fails, and an
instruction that is wired but not actionable fails.

## W4 — Live qualification design (not executed here)

Measure on a comparable real engineering task, same provider/model, and do **not**
treat scripted-model compliance as objective adherence:

1. time to first decomposition;
2. time to first resolved child;
3. charged rounds per resolved obligation (expect the R1-dominance pattern to
   collapse: no child at 0 rounds while another absorbs the quantum);
4. ordinary tool activity attributable to the selected item;
5. child checkpoint and attestation rate (expect attestations to be preceded by
   charge on the same item);
6. root-level scope leakage (root charged rounds while a child owns the quantum);
7. administrative calls and refusals (`stale_proposal`, `attestation_without_request`);
8. useful engineering deliverable;
9. provider-visible token and cache overhead — reuse the EXISTING capture
   facilities, not new ones: `CLINE_CAPTURE_PROVIDER_REQUEST=summary|full`
   (`sdk/packages/llms/src/providers/provider-request-capture.ts`) plus the
   `usage-observability` records, both keyed by `model_request` id.

Expected overhead bound: one appended message per request, ≤1200 chars
(≤~300 tokens), placed after the cached prefix so it costs cache-read, not
cache-write.

That injection is **request-local and does not accumulate**: in the frozen
session `beforeModelCheckpointText` was enabled at interval 4, yet the checkpoint
text occurs **0** times in the 342 persisted messages (`userRunSpan` appears 3
times — the runtime's own reminders, not the hook's). So the cost is per request,
not a growing tail.

**This ACT does not claim live objective adherence.** The frozen session proves
the pre-repair request never described the assigned scope; the repair proves the
request now does. Whether a live model then adheres is an open empirical question
and is precisely what REC-06 acceptance still requires.

## W5 — Handoff

- Affected production-seam suites re-run: `src/sdk/__tests__/task-work-ledger.*`
  → **17 files / 183 tests green** (includes the new witness). CORRECTION-01
  reconciles this against the actual run: the witness file carries **7** tests
  (6 + the boundary case added after this count was taken), so the true
  pre-correction inventory was **17 files / 184 tests**; the post-correction
  inventory is **17 files / 190 tests**. The 183 figure was a one-test undercount,
  not a missing suite.
- `tsc --noEmit` on `apps/vscode`: clean (0 diagnostics).
- Biome (errors + formatting) on all four touched files: clean.
- Existing TWL regression controls preserved unchanged (same 17 suites).
- No unrelated full-repository sweep.
- No mandatory-decomposition or progress-gating policy introduced.
- No temporary discriminator instrumentation left behind.

## CORRECTION-01 (bounded correction; reviewer HALT on the instruction budget)

Entry HEAD for this correction: `72a4a9cad` with the ACT-owned working tree
(two modified sources, four untracked files). Packaging was held; nothing about
scheduling, completion, mutation authority or the Elm architecture changed.

### C-W1 — the defect, reproduced against the real renderer

The renderer appended the mandatory tail (the five intents and the mutation
token) LAST and then sliced the finished string at 1,200 characters. Executed
against the unchanged sources:

| Case | chars | token | `inspect {complete:true}` | `report_blocker` |
| --- | --- | --- | --- | --- |
| short two-child witness (revision 3) | 1190 | present | present | present |
| the same witness at revision 48 | 1191 | present | present | present |
| realistic long Keycloak-style root objective | 1200 | **absent** | **absent** | present |
| long item title | 1200 | **absent** | present | present |
| long authorized condition | 1200 | **absent** | **absent** | present |
| long next action | 1200 | **absent** | **absent** | present |
| four siblings | 1200 | **absent** | present | present |
| combined maximum-length fields + 4 siblings | 1200 | **absent** | **absent** | **absent** |

(The 1190/1191 pair is the reviewer's 1,191: the only difference is the one-digit
token `expectedRevision = 3` versus a two-digit revision.)

REPAIR: field-aware budgeting. The instruction is now composed from MANDATORY
lines (active item identity, the focus sentence, the six schema-valid intents and
the one retrieval path, the sole mutation token) and VARIABLE lines (title, root
objective excerpt, authorized condition excerpt, next action, sibling identities).
Only variable lines are ever shortened, in a fixed order: stop naming siblings →
drop the title → shrink the next action to its floor → shrink the objective to its
floor → shrink the condition to its floor (with an explicit abbreviation note and
the retrieval path in the same line) → drop the objective line → degrade the next
action. The condition line is never dropped, and the token/intents are never
abbreviated, reordered or removed. The 1,200-character bound is retained.

Post-repair, all eight cases fit with the token, the retrieval path and every
intent present (1,052–1,181 chars).

Validated against the **actual tool schema** (`TWL_OPERATION_ARGUMENTS`): select
needs `itemId`; checkpoint `itemId`+`checkpointId`+`summary`; report_blocker
`itemId`+`blockers`; attest_completion `itemId`+`account`+`evidenceRefs`;
request_verification `itemId`; every operation except `inspect` needs
`expectedRevision`. `request_verification` was **missing** from the advertised
intents — it is the only way a host-verified condition can be discharged — and is
now advertised. A witness test dispatches every advertised intent through the REAL
tool and a negative control proves the advertised argument names are the required
ones.

### C-W2 — one actual delivery witness

Reuses the existing connected runtime witness
(`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts`): REAL
`buildSessionConfig`, REAL `LocalRuntimeHost` + `SessionRuntime` + `AgentRuntime`,
REAL host-owned child selection through the real `task_work_ledger` tool, REAL
`beforeModel` hook, and the request object the model implementation actually
receives (`ScriptedModel.requests`).

Established: the current instruction reaches the provider-bound request; it is the
LAST message (append, prefix byte-identical); the token in the instruction equals
the token in the model's most recent ledger result on every such request; a
host-owned owner change (`impl` → `docs`) changes the instruction in a later
request; nothing is injected while the quantum is ownerless; and TWL-disabled
leaves the request untouched (executed against the REAL composed factory hook, with
the enabled case shown to append exactly one message).

BOUNDARY, STATED HONESTLY: `AgentModelRequest` is the last observable point before
transport serialization. Wire delivery is **not** observed and remains a live
qualification obligation. The TWL-disabled control executes the real factory hook
without a host: a fourth `LocalRuntimeHost` in one vitest worker exhausted the
worker's memory (measured), so the connected host is exercised once, where it is
required.

### C-W3 — corrected evidence wording

- **Eight** zero-round children, not nine (`r4-hook-ordering` was charged 1).
- Zero **persisted** notices do not establish zero **provider-delivered** notices.
- The source-supported fact is a missing steady-state instruction; the historical
  notice-delivery question stays unproven.
- Cache read/write behaviour remains **unmeasured**.
- At an ownership boundary, **up to two** injected messages may occur (the
  scheduling notice plus the active-objective instruction); they are two distinct
  projections, not a duplicate.
- Test inventory reconciled against the actual run: **17 files / 184 tests** before
  this correction (the earlier 183 was one short of the file's real 7-test
  inventory), **17 files / 190 tests** after (+6 controls). No provider-visible
  token cost is claimed from a character count; the earlier "≤~300 tokens" figure
  is a character-derived estimate, not a measurement.
- Terminal revision 135, all ten children attested, parent completion authorized:
  unchanged.

### C-W4 — gates and handoff

Reproduced RED → repaired GREEN → necessity by ablation, all against the real
renderer and the real tool:

| Step | Result |
| --- | --- |
| Pre-correction renderer (as reviewed) | RED — 8 control cases; 4 assert failures (long objective, long fields, combined maximum, contract-boundary identifier) |
| Ablation A — restore final-string truncation only | RED — 4 failed / 9 passed of 13 |
| Ablation B — remove the `request_verification` intent only | RED — 6 failed / 7 passed of 13 (the schema-conformance control fails) |
| Repair restored | GREEN — 13/13 |

Artifact identities of the corrected subject:

| Artifact | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` | `d959031aef5f78c351ea4849a5319e4daf5a902f76b5cccec5e77b7a70de936d` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.active-objective-delivery.test.ts` | `ef48b4a3d7afef62d426d45dff6565faab55a28845697c577482c33cde224119` |

Gates on the COMMITTED subject (`b2e655e517b692c92f6deaf33f48d03f7bf70ce8`, tree
`e52e1d0b5064b4417c1c0bfe43c41b7decaeaefa`):

| Gate | Result |
| --- | --- |
| `vitest --config vitest.config.ts src/sdk/__tests__/task-work-ledger` | **17 files / 190 tests passed** |
| `vitest --config vitest.config.c2-4-c-bridge.ts` (both `twl-*` bridge suites) | **2 files / 5 tests passed** |
| `tsc --noEmit -p tsconfig.json` (`apps/vscode`) | **clean, 0 diagnostics** |
| Biome (errors + formatting, five touched files) | **clean** |
| `leamas ledger validate` | **PASSED** |

No unrelated full-repository sweep, no VSIX packaging, REC-06 acceptance still
**pending**.

REMAINING LIVE OBLIGATIONS (not closed by this correction):

1. **Wire delivery.** `AgentModelRequest` is the last observable point before
   transport serialization. Nothing here observes the HTTP/SSE bytes, so
   "reaches the provider" is proven and "reaches the wire" is not.
2. **Cache behaviour.** Whether the append costs cache-read or cache-write was
   never measured; the earlier "≤~300 tokens" figure is a character-derived
   estimate, not a provider-visible measurement.
3. **Historical notice delivery.** Zero persisted notices remain the only frozen
   fact; whether any notice was ever provider-delivered in the frozen session is
   unproven and is not claimed either way.
4. **Live adherence.** REC-06 acceptance still requires a live, comparable
   engineering task with the W4 measurements (charged rounds per obligation,
   zero-charge attestations, root-level scope leakage).


The predecessor witness evidence record
(`EVIDENCE-ACT-CLINEMM-TWL-ACTIVE-OBJECTIVE-ADHERENCE-01`, digest
`126027ab…`) is retained unchanged: it binds the digest of the artifact as the
reviewer received it. The correction adds a second record for the same path with
the corrected digest, so both the reviewed and the corrected subjects stay
traceable.


- The VSIX was not packaged.
- REC-06 acceptance remains **pending**.

## Returned behavioural limitation

The ledger can now state the assigned objective, its condition, its next action
and the single token — but it still cannot make a model act on it. Scope control
remains advisory at the model boundary; the only enforcement is the accounting
and completion authority the ledger already had. A model that reads the
instruction and ignores it will still diverge, and that failure will now be
directly observable (charged rounds per item, attestations without charge) rather
than invisible.
