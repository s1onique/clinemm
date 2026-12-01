# ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `5bcd1b756047b112dbae01be196ca8303e3a571d` (working tree tracked-clean at entry)
REVIEWED_HEAD: `5bcd1b756` — ancestry verified, reviewed implementation conserved
(`git diff 5bcd1b756 HEAD` empty at entry; the existing branch `main` and checkout
were reused and no packaging was performed)

HISTORICAL LIVE SUBJECT (dogfood 07, **preserved verbatim, classification `LIVE`
operator evidence**):

| Fact | Value |
| --- | --- |
| extension | `4.1.26-5bcd1b756` |
| session | `1796097451979_7nm09` |
| runtime run | `run_xcUY9FUZ` |
| model | `qwen3.8-flash-next-q2_0` |
| first breakdown invocation | message 10 |
| committed breakdown result | message 11, engineering revision 5 |
| transition | `1796097451979_7nm09:5:propose_breakdown` |
| child obligations created | ten |
| committed result's `currentItem` | the ORIGINAL ACT (still the root) |
| root-charged runtime turns | 4–11 |
| `R1`-charged runtime turns | 12–17 |
| terminal revision | 92 |
| total charged rounds | 42 |
| root charges | 8 |
| obligations attested | all eleven |
| terminal reason | `parent_completion_authorized` |
| runtime UI | Complete |
| wall-clock duration | 24m31s |

The exact number of root rounds charged AFTER the breakdown is **not** established
by the available historical correlation, and this ACT does not invent it.

TERMINAL DISPOSITION: **`PASS_DECOMPOSITION_HANDOFF_REPAIRED`**
REC-06 stays `in_progress` / acceptance **pending** — its acceptance requires the
LIVE dogfood qualification this ACT deliberately does not claim.

## Objective

Make a successful decomposition of an actively owned engineering objective
establish an appropriate execution-ownership boundary. Bounded
scheduling-effectiveness repair: the accepted TWL architecture, engineering scope,
assurance semantics and autonomous decomposition guidance are preserved unchanged.

## W1 — Reproduce at the authoritative boundary

### Source-level finding (the seam)

`Transition.elm` `breakdown` (both `propose_breakdown` and `decompose_item` are the
SAME function) committed the children, set the parent's state and appended
`childItemIds` — and then called `advance opName withChildren`. It never touched
`activeItemId` and never touched `quantum`. The parent therefore kept the execution
quantum across its own successful decomposition.

The consequence is observable through the production accounting seam, not merely
theoretical: `recordRound` refuses any item that is not the active item, and
`feedTaskWorkLedgerRuntimeRound` charges whichever item `committed.activeItemId`
names. `selectItem` refuses a DIFFERENT item while another owns the quantum
(`DuplicateActiveExecution`). So after a root breakdown the ledger kept charging the
container, and nothing could take the scoped work until the parent's eight-round
quantum expired.

### The bounded executable discriminator

`apps/vscode/src/sdk/__tests__/task-work-ledger.decomposition-handoff01.test.ts`
drives the REAL chain — `attachTaskWorkLedgerForStartedSession` →
`SidecarTWLSnapshotStore` → `TaskWorkLedgerCoordinator` → the compiled Elm kernel
(`vendor/task-work-ledger.js`), with rounds fed through the production
`feedTaskWorkLedgerRuntimeRound`. No reducer is re-implemented and no ownership rule
is restated in TypeScript. It selects the root, charges three rounds below the
eight-round limit, commits a nonempty breakdown with an immediately eligible child,
inspects committed ownership and quantum, then drives subsequent ordinary runtime
turns through the production accounting boundary — and repeats the sequence for an
actively owned non-root item.

**Required RED reproduced** (`evidence/01-w1-red-against-unrepaired-kernel.txt`):

```
× A:   AssertionError: expected 'root' to be null
× A2:  AssertionError: expected [ …(8) ] to deeply equal [ …(3) ]
       (the root absorbed turns 4-8 AFTER the committed breakdown: 8 charges, not 3)
× B:   active nested item — same shape
× C, × G/H/I, × J, × W3, × connected witness
✓ D, E, F, K, L   (the controls that must not change)
Tests  8 failed | 5 passed (13)
```

The same contract expressed natively (T26, T26b, T27, T28) also fails against the
unrepaired kernel: 22 passed / 4 failed.

## W2 — Bounded ownership contract

Implementation: an **atomic ownership release inside the authoritative Elm breakdown
transition** (`apps/vscode/elm/task-work-ledger/src/Transition.elm`).

- Reuses the pre-existing `clearActive` to give ONE shared pure helper,
  `releaseExecutionOwnership itemId model` — it clears the active slot and resets the
  quantum, and does nothing at all when `itemId` is not the owner (so a caller can
  never clear somebody else's execution).
- Extracts the eligibility logic `selectItem` already enforced into ONE pure
  predicate (`eligibilityRefusal` / `isEligible`) and makes `selectItem` consume it.
  The release decision therefore uses the SAME eligibility semantics — there is no
  competing eligibility authority in Elm or in TypeScript.
- `breakdown` releases only when ALL of: the spec list is nonempty; the parent is the
  CURRENT active owner; and at least one of the parent's committed descendants is
  immediately eligible to take the quantum.

Conserved by the transition (verified by T26 and matrix A): the original parent
obligation, its completion condition and `conditionId`, its assurance policy, its
evidence references, its checkpoint and next action, all existing children, its
dependencies and blockers, the configured quantum limit, and **every existing charged
round identity**. No round is retroactively reassigned.

Release is explicitly NOT completion, verification, withdrawal, cancellation or
abandonment: the parent stays outstanding, `evaluateCompletion` still holds, and no
yield/expiry/checkpoint/evidence event is fabricated. The predicted effect stays
`PersistSnapshot`.

**`yieldCount` decision (explicit):** decomposition release does **not** touch
`yieldCount`. That counter means "an explicit quantum yield / block / refine was
recorded"; a decomposition handoff records none of those, and counting a synthetic
yield would corrupt its established meaning. T26 asserts
`yieldCount(before) == yieldCount(after) == 0`.


## W3 — Handoff and model-facing conservation

Existing mechanisms only; no new inference call, no new scheduling subsystem, no
new persistent or protocol field.

- **Explicit selection** — after the release the active slot is empty, so a model
  `select` of an eligible child commits directly. `DuplicateActiveExecution` no
  longer blocks the scoped work, and single-owner authority is preserved (matrix I).
- **Bounded host continuation** — when the model does not choose, the unchanged
  `ensureInitialSchedulingOwner` establishes scoped ownership after the unchanged
  three-turn grace, using the unchanged `selectContinuationTarget` preference for
  children over the decomposed container (matrix J; connected witness M).
- **Committed tool result** — `propose_breakdown`'s result already reports
  `projection.currentItem` from the committed model, so a release renders as
  `"currentItem":null`. It additionally carries a bounded `nextStep` sentence naming
  the released parent and the scoped obligations that can take the quantum. That
  guidance names descendants from the kernel's own committed projection
  (`mandatoryOutstanding`) — it re-derives no eligibility — and it uses the result key
  this tool already uses for guidance.
- **Request-local guidance** — `renderActiveObjectiveInstruction` returns `null` when
  nothing owns the quantum, so no instruction presents the released parent as active;
  once a child owns it, the SAME renderer names that child (`Active item: <id>`), which
  the connected witness asserts.
- The three-turn grace and the eight-round quantum are unchanged.

## W4 — Executable conservation matrix

`task-work-ledger.decomposition-handoff01.test.ts` (12 controls A–L) plus the
connected witness (M). All 13 pass on the corrected kernel; D/E/F/K/L pass identically
on the unrepaired kernel — they are true controls, not consequences of the repair.

| # | Control | Result |
| --- | --- | --- |
| A | active root, nonempty breakdown, eligible child: release, parent outstanding, quantum reset, historical charges unchanged | PASS |
| A2 | ordinary runtime turns after the breakdown are NOT charged to the root; the scoped child takes the quantum via the bounded continuation | PASS |
| B | active nested item: same release principle, `Decomposed` nested state preserved | PASS |
| C | breakdown of a NON-active item: unrelated active owner and quantum preserved exactly | PASS |
| D | refused breakdown: committed snapshot byte-identical, no release, no fabricated accounting event | PASS (also RED-identical) |
| E | empty breakdown: no new ownership-release behaviour | PASS (also RED-identical) |
| F | no immediately eligible descendant: parent coordination preserved, no permanent ownerlessness | PASS (also RED-identical) |
| G | atomic task without decomposition: direct execution unchanged | PASS |
| H | parent settlement: parent stays outstanding, completion gate unchanged (holds before AND after) | PASS |
| I | explicit child selection: single-owner authority preserved; a second concurrent select still refused | PASS |
| J | host continuation: grace, observation de-duplication and cross-run round identity preserved | PASS |
| K | suspension (no handoff — nothing could take the quantum) and terminal freeze (refused, snapshot unchanged) | PASS (also RED-identical) |
| L | persistence failure: `commit_failed`, committed model AND durable sidecar keep the pre-transition ownership | PASS (also RED-identical) |
| M | connected runtime: real breakdown → committed release → child selection → child-attributed rounds → active-objective delivery → incremental settlement → parent completion → durable/runtime agreement | PASS |

No new universal prohibition on legitimate parent coordination was introduced: a
parent that is not the active owner, or whose descendants cannot take the quantum,
behaves exactly as before.


## W5 — Qualification

Evidence class per gate is stated explicitly, distinguishing source-level proof,
native kernel execution, connected production-seam execution and installed-extension
LIVE behaviour (which this ACT does **not** claim).

| Gate | Command | Disposition | Evidence class |
| --- | --- | --- | --- |
| Native Elm tests | `elm-test@0.19.2-1 tests/TaskWorkLedgerTest.elm` | **26 passed / 0 failed** | native kernel execution |
| Canonical kernel compilation | `bash elm/task-work-ledger/scripts/build-elm.sh` (Elm 0.19.2) | Success | native compiler |
| Kernel artifact sync + digests | recorded `.sha256` vs `shasum -a 256`, 6 files | **all OK** | artifact identity |
| Affected TWL TypeScript suites | `vitest` `src/sdk/__tests__/task-work-ledger` | **29 files / 292 tests passed** | connected production seam |
| Existing connected runtime witnesses | `task-work-ledger.runtime-scheduling-authority`, `runtime-completion-authority`, `production-runtime.c24-c-bridge`, `twl-connected-lifecycle.amendment01` | PASS | connected production seam |
| Multi-run FVOR recovery witness | `task-work-ledger.fvor01.observation-identity` | 5/5 PASS | connected production seam |
| Mutation-authority controls | `task-work-ledger.mutation-authority` | 3/3 PASS | connected production seam |
| Parent-assurance conservation controls | `task-work-ledger.semantic-completion`, `.host-assurance-authority`, `.verification-admissibility01*` | PASS | connected production seam |
| Standard typecheck | `bun run check-types` | **exit 0** | source |
| Bridge typecheck vs frozen baseline | `bun run check-types:c2-4-c-bridge` | **5 diagnostics match the frozen baseline; exit 0; baseline NOT refreshed** | source |
| Touched-file lint | `biome lint --diagnostic-level=error` (3 files) | clean, exit 0 | source |
| Touched-file format | `biome format` (3 files) | clean, exit 0 | source |
| Native FWL ledger validation | `leamas ledger validate` | **PASSED** | ledger |
| Board drift check | `ledger-render-board.sh --check` | **OK: generated board matches the canonical ledger** | ledger |

Dedicated bridge suite (`bun run test:vitest:c2-4-c-bridge`): **20 failed / 291 passed
/ 44 skipped**, over the SAME 12 pre-existing failing files as the ENTRY_HEAD baseline
(stash + unrepaired-kernel rebuild). Byte-identical failure set ⇒ **zero bridge
regressions**; both TWL bridge files pass. Diagnostic baselines were NOT refreshed.

### RED / GREEN / ablation receipts

- `01-w1-red-against-unrepaired-kernel.txt` — required RED against the *unrepaired*
  kernel (8 TS failures incl. the connected witness; 4 native failures).
- `02-w5-ablation-necessity.txt` — ablation of ONLY the correction
  (`if handoff then` → `if handoff && False then`) in the otherwise-corrected kernel:
  exactly the same 8 TS and 4 native witnesses fail, everything else passes. The
  correction is necessary, not incidental.
- `03-w2-w3-w4-green.txt` — corrected kernel restored (byte-identical rebuild:
  `0a6297e4…`), 26/26 native and 13/13 TS GREEN.

### Compiled kernel artifact bound to its Elm source

| Artifact | SHA-256 |
| --- | --- |
| `vendor/task-work-ledger.js` (corrected) | `0a6297e4a1f5823c86d56178ee4d8f223f4ded44eb76f3db012fe428e07b63b1` |
| `vendor/task-work-ledger.js` (ENTRY_HEAD) | `9d714565b104ca982842152f548e45851778e4d1ecb070ca108b54de850688b5` |
| `src/Transition.elm` | `4bbc475a4ca8bc8f5dec71b39d67c06e3691211b7d094b2d873a8478ea354b76` |

The artifact is produced by the repo's single canonical Elm 0.19.2 toolchain, and its
digest sidecars (`src/*.elm.sha256`, `elm.json.sha256`, `vendor/*.js.sha256`) are
re-emitted by the same script; all six verified equal to the files on disk.

## W6 — Operator packaging handoff

No VSIX was packaged in this ACT. The operator owns packaging and installation.

- Qualified source HEAD: the commit created from `5bcd1b756` carrying this ACT
  (source tree identity is recorded in `00-source-identity.txt`).
- Elm source changes: `apps/vscode/elm/task-work-ledger/src/Transition.elm`
  (+ its tracked `.sha256` sidecar) and
  `apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm`.
- Compiled kernel SHA-256: `0a6297e4a1f5823c86d56178ee4d8f223f4ded44eb76f3db012fe428e07b63b1`.
- Exact executed gates and dispositions: the W5 table above.
- RED/GREEN/ablation receipts: `evidence/TWL-DECOMPOSITION-HANDOFF-01/01`–`03`.
- Remaining LIVE obligations (REC-06 acceptance stays **pending**):
  1. a LIVE dogfood run, on an operator-installed VSIX, of an actively owned root
     that decomposes and then hands off to its children **without** an operator
     instruction;
  2. that run must show the root receiving no further charged runtime turns after
     the committed breakdown, and the scoped children receiving them;
  3. the run must reach a truthful terminal disposition with durable/runtime
     agreement, so that the post-breakdown root-round count which the dogfood 07
     correlation could not establish is measured directly.

## Out of scope (honoured)

Mandatory decomposition; host-side semantic planning; adaptive quantum sizing; global
scheduling-grace changes; progress-sensitive scheduling; evidence-location changes;
verification-admissibility changes; semantic-assurance redesign; provider-cache
optimization; additional diagnostic infrastructure; unrelated Factory hygiene.

## Ledger note

Evidence `EVIDENCE-ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01-00..11` and
`...-REPORT` are bound to `EPIC-CLINEMM-IECR/REC-06`. A placeholder evidence id
`PROBE` was created once while establishing the `evidence add` argument contract
and was withdrawn immediately with a recorded reason (`PROBE.json` remains in the
ledger by design: withdrawn evidence is conserved, never deleted). `REC-06` stays
`in_progress` with `acceptance: pending`.
