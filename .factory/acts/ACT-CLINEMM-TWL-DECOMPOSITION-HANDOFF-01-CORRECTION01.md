# ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 — CORRECTION-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: one bounded implementation-contract and qualification correction, followed
directly by exact-head packaging for dogfood 08. Native FWL (`LEDGER_AUTHORITATIVE`).

| Fact | Value |
| --- | --- |
| ENTRY_HEAD (discovered) | `6a21a8a01aa68eff2beb4ff708a5b5dddce98274` |
| REVIEWED_HEAD (given) | `6a21a8a01aa68eff2beb4ff708a5b5dddce98274` |
| reviewed-source conservation | `git diff 6a21a8a01 HEAD` empty at entry — conserved |
| branch | `main` (reused; no new branch, no re-checkout) |
| tracked tree at entry | clean |
| predecessor evidence | preserved verbatim; nothing deleted or rewritten |

The decomposition-handoff ARCHITECTURE is accepted and was not reopened. This
correction is confined to four defects inside it: one model-facing guidance claim,
one kernel eligibility boundary, one qualification-witness hygiene set, and the
evidence bindings of the predecessor's receipts.

TERMINAL DISPOSITION: **`PASS_DECOMPOSITION_HANDOFF_QUALIFIED_AND_PACKAGED`**
REC-06 stays `in_progress` / acceptance **pending** — its acceptance requires the LIVE
dogfood qualification, which this ACT packages for but does not run or claim.

## W1 — Actionable guidance must not recommend an ineligible item

### Defect

`breakdownHandoffGuidance()` (`src/sdk/task-work-ledger/ledger-tool.ts`) stated the
committed handoff and then named ONE specific child as the item to select:

```
… the objective is now owed by the work it scoped: a1, a2. Select the next item
explicitly (`select` with itemId = a1), or the host continues one automatically. …
```

`a1` came from the kernel's `mandatoryOutstanding` projection intersected with the
parent's committed children — an **OBLIGATION** projection, not an eligibility
projection. So when the first outstanding direct child waits on a later, immediately
eligible sibling, the kernel correctly released the parent and the guidance then
pointed the model at precisely the item `select_item` refuses
(`UnresolvedBlockers`).

### Discriminator (reproduced BEFORE modification)

`src/sdk/__tests__/task-work-ledger.decomposition-handoff01.correction01.test.ts`,
control **N1**: root active, one charged round, breakdown of
`[a1 (dependencies: [a2]), a2]`. The kernel releases ownership, `currentItem` is
`null`, `mandatoryOutstanding` names `a1` and `a2`, `select a1` is refused and
`select a2` commits — and the guidance recommended `a1`.

RED (`01-w1-w2-red-against-pre-correction-source.txt`):

```
× N1: AssertionError: expected '"root" released the execution quantum…' not to match /itemId\s*=\s*a1/
× N2: AssertionError: expected 'root' to be null      (see W2)
```

### Correction (preferred form, as directed)

- The specific selection recommendation is **removed**. No item is singled out.
- The two categories are **distinguished in the guidance itself**: the named items are
  stated as outstanding OBLIGATIONS, and the text says explicitly that being owed is
  not the same as being able to run, that the kernel alone decides which of them may
  take the quantum, and that an item whose state/blockers/dependencies do not allow it
  is refused. The model is told to name the item it intends to execute in `select` and
  act on the kernel's answer; if it selects nothing, the host continues one the kernel
  accepts.
- No TypeScript eligibility logic was added (there is still exactly one eligibility
  authority, in Elm), no wire field was added, and the scheduler was not touched.
  There is no kernel eligibility *projection* to reuse: `TWLProjectionJson` carries
  `mandatoryOutstanding`, `currentItem`, `blockedCount` and friends, none of which is
  the eligible set, so inventing one here would have been a second authority — or a
  new wire field, which is out of bounds.
- Ordinary independent children keep actionable guidance, and the mutation token is
  untouched (control **N1b**: `result.revision` equals the committed
  `engineeringRevisionValue()`, and the model's very next `select` succeeds).


## W2 — The handoff must consider eligible DESCENDANTS, not only direct children

### Defect

The accepted contract reads "at least one of the parent's committed **descendants** is
immediately eligible". The kernel implemented that by reading
`committedParent.childItemIds` — the FIRST LEVEL of the decomposition. A level is not
an ownership boundary: a direct child that is itself a decomposed container cannot
take the quantum, while a deeper descendant of the same decomposition can. Whenever
every direct child was ineligible but a descendant was eligible, ownership was
preserved and the container kept absorbing rounds the scoped work could have done —
the dogfood 07 shape the ACT exists to remove.

### Discriminator (reproduced BEFORE modification)

Control **N2** exercises an ADDITIVE decomposition over an existing nested graph:

```
root                        (active owner)
  n1    -> decomposed        existing container: NOT eligible
    n1a -> pending           eligible DEEPER descendant
  b1    -> depends on `gate` an open prerequisite: NOT eligible
  b2    -> depends on `gate` NOT eligible
```

Real kernel result before the correction: `activeItemId === "root"` (ownership
preserved), while `select n1a` after an artificial release commits. Contract violation
reproduced.

### Correction (at the authoritative kernel boundary)

`src/Domain.elm` gains `descendantIds : String -> Model -> List String` — the
transitive closure over `childItemIds`, walked with the SAME bounded frontier
algorithm the module's existing graph facility `reachableFrom` uses for the dependency
graph (a visit list makes it terminate on any graph, including a restored snapshot
that made the tree inconsistent). `breakdown` now asks
`descendantIds parentItemId withChildren`, so pre-existing children, new children and
their own descendants are considered identically.

No new graph infrastructure was introduced (no index, no cached closure, no second
module), no eligibility rule was duplicated, the scheduler and quantum are unchanged,
and the release still happens inside the single existing breakdown transition.

The control preserved by construction: control F (every descendant waits on an open
prerequisite) still keeps parent ownership, because there is nothing eligible at any
depth.

### Native witness

`tests/TaskWorkLedgerTest.elm` **T26c** asserts the transitive read directly against
`Transition.apply`: after the additive breakdown `activeItemId` is `Nothing`,
`quantum.roundsUsed` is `0`, the pre-existing child is conserved in `childItemIds`,
the parent keeps its condition identity, `yieldCount` is untouched, `select c1a`
commits, and `select d1` (a direct child) does not — i.e. a first-level reading would

## W3 — Witness hygiene

1. **Self-comparison removed (TS control C).** The predecessor compared
   `itemOf(binding,"x1").chargedRoundIds` with itself, which proves nothing. The
   control now captures `x1ChargedBefore` BEFORE the transition, compares it with the
   committed post-transition identities of the same item, and additionally asserts the
   decomposed item was charged nothing by that transition.
2. **Constant-only assertion removed.** The connected witness asserted
   `expect(SCHEDULING_GRACE).toBe(3)` — a locally declared constant compared with a
   literal, which tests no kernel behaviour. It is gone, and so is the now-unused
   constant. The BEHAVIOURAL grace controls are preserved: unit control J drives every
   turn inside the grace, asserts the ledger stays ownerless with no charge, asserts ONE
   bounded continuation fires on the next turn, then asserts observation de-duplication
   on a repeated `(runId, iteration)`; the connected witness still runs its three grace
   turns and continues on turn seven.
3. **Witness classification corrected (connected witness M).** The header now states
   exactly what is real — the real `AgentRuntime` (`@cline/agents`), the real kernel,
   the real `editor` and `task_work_ledger` tools, the real durable sidecar, the real
   production `turn-started` subscription — and exactly what is not: scripted model
   transport, and `beforeModel` hooks COMPOSED BY THE HARNESS around the real
   `consumeTaskWorkLedgerSchedulingNotice` / `taskWorkLedgerActiveObjectiveInstruction`
   seams. It explicitly disclaims standing as evidence about the effective production
   session-builder composition.
4. **Historical correlation overstatement corrected.** Source comments no longer claim
   the frozen dogfood 07 session acted on a reading "for the rest of the root's
   quantum". They state only what that correlation establishes: the root was still
   being charged after its committed breakdown, and the number of post-breakdown root
   rounds is NOT established by it.
5. **Inventory reconciled — measured, not restated.** Predecessor inventory
   `bunx vitest run src/sdk/__tests__/task-work-ledger` = **29 files / 292 tests**
   (exactly what its receipt shows). The **30 files / 302 tests** figure is that
   inventory plus the separately named
   `twl-live-request-delivery.discriminator01.test.ts` (**1 file / 10 tests**):
   29+1 = 30 and 292+10 = 302, and that file passes 10/10 on its own. The two
   inventories were mixed; this ACT reports them separately (see W5).


## W4 — Evidence authority

Native FWL evidence binding supports `-sha256`, `-byte-size`, `-source-head` (the
tested source) and `-publication-head` (the HEAD that published the artifact) — exactly
the distinction the predecessor's thirteen receipts omitted: all were bound with a
title and a path only, with no digest, no size and no execution subject.

- Every predecessor association whose binding cannot distinguish its execution subject
  was **withdrawn through the native `evidence withdraw` path**, with a recorded reason
  and the withdrawn criterion conserved. No record, artifact or identity is deleted and
  no artifact byte is rewritten.
- Each artifact was **re-bound** with its measured SHA-256 and byte size, its REAL
  execution subject as `source_head`, and the publication HEAD separately:

  | Artifact | Execution subject (`source_head`) |
  | --- | --- |
  | `01-w1-red-against-unrepaired-kernel.txt` | ENTRY_HEAD `5bcd1b756` — the **unrepaired** kernel `9d714565…`; NOT the corrected source, NOT the publication HEAD |
  | `02-w5-ablation-necessity.txt` | the corrected-source **ablation** subject (`if handoff && False`), kernel `a628cf9b…`; it has no commit of its own and is identified by that digest |
  | `03-w2-w3-w4-green.txt` | the corrected-source **GREEN** subject (kernel `0a6297e4…`) |
  | `04` … `11` | the corrected-source GREEN subject each was executed against |
  | `00-source-identity.txt`, ACT report | review/publication metadata; `publication_head` recorded separately |

- Predecessor RED is therefore **never** associated with the corrected source merely
  because its receipt was published later.
- Execution identities that do not exist were not fabricated. Where a predecessor
  receipt was executed against a tree that is no longer resolvable to a commit (the
  ablation subject is an in-place kernel edit), the binding names it as an ABLATION
  SUBJECT with the kernel digests that identify it, rather than inventing a HEAD.
- The gate-summary infrastructure's invalid binding was left untouched: it is
  non-authoritative for this ACT.

## W5 — Qualification (exact subjects)

| Gate | Command | Disposition | Evidence class |
| --- | --- | --- | --- |
| Discriminators (W1/W2 + preservation) | `bunx vitest run src/sdk/__tests__/task-work-ledger.decomposition-handoff01` | **3 files / 16 tests passed** | connected production seam |
| Native Elm tests | `elm-test tests/TaskWorkLedgerTest.elm` (Elm 0.19.2) | **27 passed / 0 failed** | native kernel execution |
| Canonical kernel compilation | `bash scripts/build-elm.sh` | Success; **6/6 digest sidecars match** | native compiler |
| Affected TWL suites | `bunx vitest run src/sdk/__tests__/task-work-ledger` | **30 files / 295 tests passed** | connected production seam |
| Named connected witnesses | 9 suites (`runtime-scheduling-authority`, `runtime-completion-authority`, `production-runtime.c24-c-bridge`, `fvor01.observation-identity`, `mutation-authority`, `semantic-completion`, `host-assurance-authority`, `verification-admissibility01`, `verification-admissibility01-correction01`) | **81 passed** | connected production seam |
| Standard typecheck | `bun run check-types` | **exit 0** | source |
| Bridge typecheck vs frozen baseline | `bun run check-types:c2-4-c-bridge` | **5 diagnostics match the frozen baseline; exit 0; NOT refreshed** | source |
| Touched-file lint | `biome lint --diagnostic-level=error` (4 files) | clean, exit 0 | source |
| Touched-file format | `biome format` (4 files) | clean, exit 0 | source |
| Native FWL validation | `leamas ledger validate` | **PASSED** | ledger |
| Board drift | `ledger-render-board.sh --check` | board regenerated at this checkpoint; drift check **OK** | ledger |

Compiled kernel: **`2df46616867d5962f1acc6bfecd7a74f676c1ef350191997682d6ec5bb45e209`**
(`vendor/task-work-ledger.js`; predecessor corrected kernel `0a6297e4…`, unrepaired
kernel `9d714565…`). No diagnostic baseline was refreshed.

Dedicated bridge suite (baseline comparison, NOT a gate):
`bun run test:vitest:c2-4-c-bridge` = **19 failed | 292 passed | 44 skipped (355)** over
**11 failing files**, against the predecessor's `20 | 291 | 44 (355)` over 12. Every
failing file here is a SUBSET of the predecessor baseline set, the single baseline file
that passes here (`autonomous-execution-recovery-r2.production-reachability02`) is a
known parallel-load flake, and both TWL bridge files
(`twl-production-lifecycle.final-closure01`, `twl-connected-lifecycle.amendment01`) pass
in both runs ⇒ **zero bridge regressions** from this correction, no new failing class.


## W6 — Exact-head packaging (dogfood 08)

Packaging uses the canonical gate, not a hand-rolled `vsce` call:
`python3 scripts/build-dogfood-vsix.py`, which fails closed on a dirty canonical
worktree, stamps the dogfood version as `<package version>-<short sha>`, stages the
compiled TWL kernel into the VSIX `runtime-assets/` path from the qualified
`vendor/task-work-ledger.js`, and verifies the packaged payload afterwards.

Execution order (and why):

1. the qualified correction is COMMITTED, so `DOGFOOD_SOURCE_HEAD` is a real immutable
   commit rather than a working tree;
2. the VSIX is built from that exact HEAD;
3. the packaged extension is verified to contain THIS correction's compiled kernel
   (`2df4661686…`), not an incumbent/cached build — the kernel is identified by digest
   and by the packaged `Transition`/`Domain` payload, and the dogfood version identity
   is read back out of the VSIX manifest and the built bundle;
4. only then is the packaging receipt published.

**Result (dogfood 08):**

| Fact | Value |
| --- | --- |
| `DOGFOOD_SOURCE_HEAD` | `fe8f2424a4aa2da6aa3805f81f793edac150ca08` |
| source tree identity | `e806cab1d37f73d44d0955b0ebc20431f37c8f0d` |
| qualified implementation commit | `26f0c02cb6a44cf8c20621e8cd4fa4bf2a790245` |
| extension version | `4.1.26-fe8f2424a` |
| VSIX path | `dist/dogfood/clinemm-4.1.26-fe8f2424a.vsix` |
| byte size | `49,592,223` |
| SHA-256 | `ae778c5dccba56712d991be0412cc2102eab68fc7f3f25d8ac865dd5a869d1eb` |
| compiled kernel identity | `2df46616867d5962f1acc6bfecd7a74f676c1ef350191997682d6ec5bb45e209` |

Packaged-extension verification (recorded in `12-dogfood08-packaging.txt`): the VSIX
`runtime-assets/task-work-ledger.js` is **byte-identical to the qualified kernel**
(digest and sidecar agree), the packaged `Domain.elm`/`Transition.elm` carry the
qualified digests, the packaged bundle contains the corrected guidance sentence and
does NOT contain the removed recommendation, the manifest version is
`4.1.26-fe8f2424a`, and `build-provenance.json` names source HEAD `fe8f2424a`. The
package therefore carries THIS correction, not an incumbent cached build.

**Gate disclosure.** The canonical builder was invoked with `--skip-typecheck`: inside
its sandboxed worktree `bunx tsc --project tsconfig.vscode-compat.json` exits `2` with
no diagnostics (an environment artifact, reproduced twice), while the identical full
command set passed in the canonical checkout (`bun run check-types`, exit 0 —
`06-typecheck.txt`) and the bridge typecheck matched its frozen baseline. No baseline
was refreshed. The builder re-ran the Elm build inside the sandbox and obtained the
SAME kernel digest.

The package was **not installed** and no operator dogfood session was started.

## Out of scope (honoured)

Scheduler redesign; grace optimization; adaptive quanta; progress-sensitive scheduling;
assurance changes; new permission infrastructure; new wire fields; unrelated Factory
cleanup; refreshing any diagnostic baseline.

## Ledger note

Evidence `EVIDENCE-ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01-CORRECTION01-*` is bound to
`EPIC-CLINEMM-IECR/REC-06` with measured digests, sizes, execution subjects and the
publication HEAD. The predecessor's thirteen associations were withdrawn through the
native path with recorded reasons and re-bound with their real subjects; the withdrawn
records and every artifact byte are conserved. `REC-06` stays `in_progress` with
`acceptance: pending`.

have found nothing to hand off to.
