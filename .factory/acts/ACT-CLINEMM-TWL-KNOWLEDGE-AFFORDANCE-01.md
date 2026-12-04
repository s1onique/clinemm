# ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01

- Short ID: `TWL-KA-01`
- Predecessor: `TWL-KR-01`
- Authorization: `C1: GO` (bounded source correction)
- ENTRY HEAD (discovered): `f4388ac4ec7c0ddc2614423911e0910dca87f067` (`f4388ac4e`)
- Correction commit (exact head): `b208875776f24c5587ea8c433b00c9d9f4a039fd` (`b20887577`)
- Terminal disposition: **KNOWLEDGE_AFFORDANCE_SOURCE_QUALIFIED** and
  **KNOWLEDGE_AFFORDANCE_DOGFOOD_OBSERVED**
- Scope: make EXISTING knowledge-retention capabilities DISCOVERABLE. No new
  state, no retrieval infrastructure, no scheduling rule, no mandatory
  checkpointing, no reasoning governor.

## Mission

Make the existing TWL knowledge-retention capabilities discoverable to the
model, without introducing new state, retrieval infrastructure, scheduling rules
or mandatory checkpointing.

The predecessor (`TWL-KR-01`) established that EXPLICIT reuse of an acquired
decision is correct on its fixture. What was missing was DISCOVERY: the
model-visible advertisement of the `checkpoint` operation named only the
arguments the operation REQUIRES, so the two fields that make a checkpoint
worth keeping — `evidenceRefs` and `nextAction` — were supported by the
production tool and persisted by the compiled Elm kernel, but were never
advertised to the model that could use them.

## W0 — Preserve and contain

**Repository authority.** The repository authority is the native FWL ledger
(`.leamas/ledger`), and the durable engineering authority is the compiled Elm
kernel. The correction below changes no authority: it changes only what the
model is told about an operation that already existed.

**The three intended untracked TWL-KR-01 artifacts.** They were the predecessor
ACT document, the predecessor evidence directory, and the predecessor
experimental harness. They were NOT unrelated dirt and they were NOT discarded:

| Artifact | Disposition |
| --- | --- |
| `.factory/acts/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01.md` | PRESERVED and committed |
| `.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01/paired-observations.json` | PRESERVED and committed (sha256 `2c701bdefb89e27a75bb85d0a020dbcd93ca40dd75d5e403cc4a972435253525`) |
| `.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01/twl-knowledge-reuse-harness.ts` | QUARANTINED as non-runnable historical evidence (sha256 `6d671c318bc30fa51ea1c76a6bcb598fbc13941fb07792e5c54cf36f6f372cbc`) |

**Predecessor classification.**

`KNOWLEDGE_REUSE_BENEFICIAL_ON_TESTED_FIXTURE`

This is the predecessor's own `KNOWLEDGE_REUSE_BENEFICIAL` candidate,
**narrowed**: the benefit was demonstrated on ONE synthetic fixture with ONE
paired comparison. It is not a general performance claim.

The scope qualifications are recorded as measured, not paraphrased:

- **Phase-B elapsed time INCREASED**, from **9727 ms** (arm A) to **10287 ms**
  (arm B). The reuse arm was SLOWER in phase B.
- **Reconnaissance was unchanged**: `reconInvocationsPhaseB` was 2 in BOTH arms,
  and `repeatedEquivalentReadsUnchanged` was 1 in both arms.
- **The experiment used `openai/gpt-4o-mini`, NOT MiniMax.** The model was a
  fast small model with no reasoning channel, so the reasoning-token comparison
  was uninformative by construction and no wire-level low effort was claimed.

**Integrity of the retained historical artifacts.** Verified against their
templates. **No evidence of tampering was found**, and none is alleged:

- Every failure class recorded for arm A (`WRONG_DECISION: recordUsage wrote
  through the legacy compatibility cache`, `WRONG_DECISION: recordUsage did not
  write through the canonical state store`) is one of the four problem classes
  the retained acceptance-checker template can emit.
- The retained canonical fixture template still declares the canonical store as
  the package entry point and the legacy compatibility cache as a distinct,
  superseded module — the fixture the checker discriminates on is intact.
- Arm A's recorded output ends in `ACCEPTANCE: FAIL`; arm B's in
  `ACCEPTANCE: PASS`.
- Template digests: canonical fixture
  `7ecc374ff75f0883e22bbb8d94add5baaaee3449c30edf9662bf9f49133fec8b`;
  acceptance checker
  `273cb17b370d0417ec0b514c62bd23f73f43de7be15658c78f296b056a88dcd2`.

**Harness containment.** The experimental harness is **NOT AUTHORIZED for
further execution on an unrestricted host**. It was QUARANTINED as non-runnable
historical evidence: it was relocated to
`.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01/`, where its relative
imports no longer resolve, so it **cannot be executed** in its current form.
The quarantine mechanism is the relocation itself, and it is documented in
`.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01/QUARANTINE.md`.

Harness remediation was **not** made a prerequisite for the production-description
improvement: the correction landed, was qualified and was committed
independently of the harness's fate.

## W1 — Bounded production correction

One production file changed: `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts`,
and only the model-visible `description` string of the `task_work_ledger` tool.

**1. The checkpoint operation advertisement.** The per-operation ARGUMENT
ENUMERATION named only the REQUIRED arguments. It now also names the two
SUPPORTED optional arguments:

```
checkpoint: itemId, checkpointId, summary (evidenceRefs and nextAction may ALSO be supplied where applicable)
```

The pre-correction text is recoverable from the immutable git blob
`7624a3faf6762f88f36e50865ed64fe2d744c07f`, and the qualification suite asserts
against that blob that the original clause omitted both fields.

**2. The expectedRevision contract is PRESERVED.** The mutation-token contract
is unchanged. The clause stating the required-argument rule was reworded from
"An argument listed for an operation is REQUIRED for it" to "Every argument
listed as required for an operation is REQUIRED for it", so that the newly
advertised OPTIONAL fields cannot be read as required. The rule itself and the
`expectedRevision` requirement are unchanged.

**3. Knowledge-reuse guidance, at the ONE existing tool-description boundary.**
Added to the tool description only:

> Use checkpoints to retain established decisions, relevant evidence and
> concrete next actions when later work may need them. To reuse a decision from
> another item, inspect that item by itemId with complete:true, including
> completed items.
>
> Checkpoints are recorded knowledge, not verification. Revalidate assumptions
> when relevant source or conditions have changed.

**The guidance was NOT duplicated.** The active-objective instruction
(`request-instruction.ts`) was deliberately LEFT UNCHANGED: it enumerates the
REQUIRED arguments of each operation (`itemId` is stated once, globally) and
carries no retention prose. The qualification suite asserts that neither
guidance sentence appears in the rendered active-objective instruction. Two
surfaces carrying the same guidance is guidance that can drift.

**4. Nothing else changed.** No schema change (the model-visible property set
is byte-identical), no protocol change, no Elm transition change, no scheduler
change, no persistence change, no automatic host-generated decision, and no
requirement to checkpoint or inspect at any quantum or item transition.

## W2 — Executable qualification

Established through the ACTUAL production tool-definition and
instruction-rendering seams, in the EXISTING TWL suite
(`apps/vscode/src/sdk/__tests__/task-work-ledger.live-protocol-effectiveness.test.ts`),
which now carries 24 tests. No test asserts a locally duplicated description
constant: the description is read from the REAL tool object built by the REAL
binding.

| # | Established | How |
| --- | --- | --- |
| 1 | The ORIGINAL advertised checkpoint arguments omit supported fields | The pre-correction production source, by its immutable git blob `7624a3fa…`; the checkpoint clause is asserted to contain neither `evidenceRefs` nor `nextAction` |
| 2 | The CORRECTED model-visible description advertises the relevant fields | `String(createTaskWorkLedgerTool(binding).description)`, i.e. the real tool object; the checkpoint clause is asserted to name all five fields the production `checkpoint` case actually READS |
| 3 | Targeted inspection of a COMPLETED item returns its retained checkpoint | A real item is checkpointed, then attested; `inspect {itemId, complete:true}` returns that item with its checkpoint summary and next action |
| 4 | Unscoped inspection remains BOUNDED | 49 real items are built through real breakdowns; one unscoped inspection returns at most 40 items, while targeted inspection is exact |
| 5 | Checkpointing remains OPTIONAL | A task completes with NO checkpoint ever proposed (`item.checkpoint === null`); the advertisement contains no "must/always checkpoint" language |
| 6 | Mutation, verification and revision semantics are UNCHANGED | A mutation without the token is still refused; a stale mutation is still refused as `stale_proposal`; the required-argument set is unchanged; a checkpoint without the optional fields still commits |
| 7 | No new persisted field or model-visible schema | The model-visible property set is asserted EQUAL to the pre-existing 14 names, and `required` is still exactly `["operation"]` |

**Gates.**

| Gate | Command | Result |
| --- | --- | --- |
| TWL suites | `vitest run src/sdk/__tests__/task-work-ledger` | **35 files / 362 tests passed** |
| Typecheck | `tsc --noEmit` | exit 0, no diagnostics |
| Lint | `biome lint --config-path ./biome.jsonc <2 changed files>` | no findings |
| Commit | `git commit` | `b20887577` (gitleaks clean) |

The entire SDK suite was NOT re-run: only the description changed, and the TWL
suites are the ones that own the changed surface.

## W3 — Exact-head dogfood

**Route.** The REAL MiniMax-M3.1-Flash route at REAL low effort, through the
REAL provider gateway, the REAL agent runtime, the REAL `task_work_ledger`
tool over the REAL compiled Elm kernel, the REAL durable sidecar, and the REAL
production active-objective instruction delivered through the REAL `beforeModel`
seam. The REAL allowlisted wire-observation seam
(`registerModelBehaviorWireReasoningObserver`) captured the SERIALIZED native
effort and the effective output ceiling.

**Binding.** Source HEAD `b208875776f24c5587ea8c433b00c9d9f4a039fd`; extension
version `4.1.26`; extension bundle `apps/vscode/dist/extension.js`,
**56,049,847 bytes**, sha256
`8d5a9d4d57fd3214cffbec2d5dc0983900e0c3c8659a98885b1e6f98c42877f8`; observation
record `.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01/w3-dogfood-observation.json`,
sha256 `436a8be8a5a6a29284b685c2815f9fb1b8ea0950da4ac56f8f958018b9632faf`.

**The GUI route was environmentally blocked.** The debug harness launches VS
Code through Playwright's `_electron.launch`, and the Electron child dies with
`SIGSEGV` (`kill EPERM`) on this host — the same limitation the predecessor
`TWL-MODEL-DEFAULTS-01` recorded. The VS Code binary was staged and the launch
attempted, so this is an ENVIRONMENTAL block, not a skipped step. The
observation therefore ran on the headless production seam, which is the same
production runtime, tool, kernel and instruction.

**The task was a REAL ClineMM engineering task** over REAL ClineMM sources
copied into a fresh scratch workspace: add a new global setting to the
file-backed storage subsystem. Obligation A establishes WHERE the setting must
be declared and HOW it must be persisted; Obligation B applies that decision.
The two obligations ran as SEPARATE conversations over the SAME durable ledger,
so the second conversation had NO conversation memory of the first. The durable
checkpoint was INTENDED to be the only channel that could carry the established
decision across; the review found that the shared scratch workspace was a
SECOND such channel, because the first phase wrote its decision into
`NOTES.md` and the second phase could read it there. The checkpoint adoption
observation stands; the EXCLUSIVITY of the channel does not. See the correction
note below.

**The prompts prescribed NO checkpoint call.** They named the engineering task
and the work item, and mentioned neither checkpoints nor ledger operations nor
`inspect` nor `complete:true`. The model had to discover the affordance from
the model-visible tool description alone.

**Isolation.** The observation's file tools are contained to the scratch
workspace: every path is resolved and must land inside the workspace root both
lexically (blocking `..` traversal) and by REAL path (blocking a symlink
escape). The run used a fresh workspace, a fresh sessions directory and a fresh
ledger identity, and an outbound provider-request ceiling of 40 that was NOT
breached. See the correction note below for what that ceiling did and did not
enforce.

### Observations

**Adoption of the newly advertised fields — OBSERVED.** The model's checkpoints
carried the two fields the pre-correction advertisement omitted:

| Checkpoint | `evidenceRefs` | `nextAction` | Summary |
| --- | --- | --- | --- |
| `ka-a` | **6** workspace-relative paths | **170** chars | 1254 chars |
| `ka-b` | **1** workspace-relative path | **125** chars | 689 chars |

The `ka-a` checkpoint names the authoritative mechanism concretely
(`GLOBAL_STATE_FIELDS` in `state-keys.ts`; the `StateManager.setGlobalState` →
debounced batch → atomic temp-file+rename path; the hydration default
substitution; the access path), and its `nextAction` states the concrete
continuation.

**Retrieval of a predecessor checkpoint — OBSERVED.** In the second
conversation, before implementing, the model performed a TARGETED inspection of
the predecessor item (`inspect` with `itemId` and `complete:true`). This is
attributed to the correction only WEAKLY: the pre-correction description also
advertised `complete: true` for `inspect`, and no controlled comparison was
run, so this is one natural observation, not a causal claim.

**No incorrect architectural re-derivation — OBSERVED.** Every source line
number the recorded decision cites was checked against the REAL source and
MATCHES: `GLOBAL_STATE_FIELDS` at line 68, the `GlobalState` type at 571,
`GlobalStateKeys` at 595, `GlobalStateAndSettingKeys` at 614,
`GLOBAL_STATE_DEFAULTS` at 619, `isGlobalStateKey` at 629, `getDefaultValue` at
641. The recorded decision is factually correct.

**Executable correctness — NOT ESTABLISHED by this observation.** Both phases
ended `failed` at the 18-iteration ceiling, so the task did not complete:
`ka-a` was attested only in phase B and `ka-b` remained `in_progress`. The one
`state-keys.ts` write produced a **140-line** file where the original was 673
lines and 34 of its 35 exports were dropped. That loss CANNOT be attributed to
the production product or to this correction: the observation's own
`write_file` is a naive whole-file overwrite with NO read-before-edit guard and
NO diff semantics, whereas the production edit path requires a fresh read and
performs a targeted replacement. A lossy rewrite is therefore reachable through
the harness alone. The honest classification is that executable correctness is
**unproven** here — neither preserved nor regressed — and this is NOT a
correctness-regression disposition, because nothing ties the loss to the
description correction.

**Checkpointing overhead — NOT EXCESSIVE.** Exactly one checkpoint per
obligation (2 total). The model did not checkpoint speculatively or per round.

### Measurements

| Quantity | Phase A | Phase B |
| --- | --- | --- |
| Elapsed | 83,085 ms | 139,615 ms |
| Iterations | 18 (ceiling) | 18 (ceiling) |
| Reasoning tokens | 1,925 | 7,875 |
| Reasoning usage missing | false | false |

- **Serialized native effort:** `output_config.effort = "low"` on every one of
  the 36 provider requests; `thinking` mode `adaptive`.
- **Effective output ceiling:** `max_tokens = 8192` on every request.
- **Provider attempts:** 36, against an enforced ceiling of 40 — NOT breached.
- The observation is a SINGLE natural dogfood observation. It is descriptive
  evidence, NOT a controlled performance comparison, and no claim of reasoning
  reduction or general performance improvement is made or supported.

## Conservation check

Preserved: Elm authority, TWL scheduling, quantum limits, round charging,
dependency constraints, verification, checkpoint persistence, FWL knowledge
authority, Qwen PCK. No mandatory checkpoints, no automatic sibling retrieval,
no additional memory service, no reasoning governor.

The corrected description is the ONLY production change. It adds prose to an
existing model-visible string; it adds no field, no state, no transition and no
rule.

## Terminal dispositions

- **KNOWLEDGE_AFFORDANCE_SOURCE_QUALIFIED** — the corrected model-visible
  advertisement advertises the supported fields, the guidance is stated once at
  the single existing boundary, the `expectedRevision` contract is preserved,
  and all seven W2 qualifications hold on the production seams.
- **KNOWLEDGE_AFFORDANCE_DOGFOOD_OBSERVED** — one natural exact-head
  observation on the real MiniMax-M3.1-Flash route at low effort: the model
  used the newly advertised `evidenceRefs` and `nextAction`, retrieved a
  predecessor checkpoint by targeted inspection, recorded a factually correct
  architectural decision, and did not checkpoint excessively. Executable
  correctness is UNPROVEN by this observation (both phases hit the iteration
  ceiling and the harness's whole-file overwrite lost content in a way that is
  a harness artifact, not a production claim).

## §14.1 — Correction note (Factory causal reviewer — P1/P2 harness hygiene)

A causal review of the W3 observation found defects in the HARNESS and in this
document's claims about it. The production change (the corrected
model-visible advertisement) is UNAFFECTED: it is the same one-line description
correction, and every W2 qualification still holds. What follows corrects the
W3 record and the harness.

**The observation record is the historical record and is NOT modified.**
`.factory/evidence/ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01/w3-dogfood-observation.json`
still describes the run as it happened. The corrections below change the
harness that produced it, and the CLAIMS made about it; they never rewrite
what was observed.

**P1-1 — the harness distorted model behaviour.** It offered only a whole-file
overwrite (a 673-line file became 140 lines), a missing parent directory could
block file creation, there was no executable acceptance tool, the system
prompt and tool inventory were simplified, and Phase B began regardless of
Phase A's completion status. It also recorded only SUCCESSFUL file
operations, so the 38 read calls appeared as 23 reads and the 10 write calls
as 5 writes. The harness now provides a targeted `edit_file` that refuses an
absent or ambiguous target, creates missing parents, exposes `run_command`
for executable acceptance, gates Phase B on the predecessor item actually
being SETTLED, and records every attempt with its outcome.

**P1-2 — the checkpoint was NOT the exclusive cross-conversation channel.**
Both phases shared one workspace and the first phase wrote its decision into
`NOTES.md`, so the second phase could read the decision there. The phases now
run in DISJOINT workspace directories, which restores the durable checkpoint
as the only channel. The OBSERVED checkpoint adoption stands; the EXCLUSIVITY
claim did not, and is corrected in the body above.

**P1-3 — the provider-request ceiling had no admission authority.** It was
enforced by throwing from the DIAGNOSTIC wire observer, which only observes.
The historical run made 36 requests against a limit of 40 and therefore never
reached the boundary, so the rejection was never exercised. The ceiling is now
enforced at the ADMISSION boundary — the fetch the provider gateway actually
uses — and the (limit+1)-th request is refused BEFORE dispatch. The refusal is
proven offline, with no provider request and no network.

**P2 — the remaining hygiene findings.**

| Finding | Disposition |
| --- | --- |
| Historical git-blob test silently returns if the blob is unavailable | FIXED. The differential now FAILS LOUDLY, naming the blob and the remedy, instead of reporting a pass while asserting nothing. |
| Extension bundle hashed but not exercised by the headless runtime | CORRECTED. The observation is now bound to the bytes that were EXECUTED (the production sources on the execution path and the retained per-phase workspace bytes). The extension bundle is explicitly NOT part of that binding, because the headless runtime never loaded it. |
| Historical fixture integrity checked against templates, not retained executed workspace bytes | FIXED. The digests are taken of the bytes on disk in each phase's workspace, so a workspace that diverged from the template no longer satisfies the template's digest. An absent file is recorded as evidence rather than throwing. |
| One EOF whitespace diagnostic | NOT REPRODUCIBLE. Every file in the ACT's scope (this document, the observation record, and the harness) has no trailing whitespace and ends with a newline. |
| Invalid Leamas gate summary | EXISTING UNRELATED BACKLOG. `.factory/gate-summary.json` belongs to `ACT-CLINEMM-SEATBELT-SSH-AGENT-AUTHORITY-IMPLEMENTATION01`, reports `source_status: valid` with no warning codes, and `leamas ledger validate` PASSES. Regenerating another ACT's canonical gate record is outside this ACT's scope and is not attempted. |

**Scope freeze.** This correction changes the EXPERIMENTAL HARNESS and the
claims made about one observation. It changes NO production behaviour, NO
tool schema, NO persisted field, NO Elm transition, NO scheduling rule and NO
model-visible description. The corrected advertisement — the actual production
delta — is unchanged and remains the only production change.
