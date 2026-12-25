# ACT-CLINEMM-SDT-03-C1-CONTINUATION-05-ENVIRONMENT-PREMISE-AND-QUALIFICATION-CLOSURE-01

Epic: EPIC-SDT — Structured Developer Tools. Qualification-only continuation of the
accepted C04 D2. **PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE.**
COMPOSED_HARNESS_ORACLE_COMPARATOR_DELTA=NONE.

Allowed delta actually used (test-only, no production source):
- NEW test-only fixture `apps/vscode/src/sdk/__tests__/fixtures/sdt03c1.premise-recorder.ts`
  (append-only premise sidecar; no-op unless `SDT03C1_PREMISE_DUMP` is set).
- NEW test-only file `apps/vscode/src/sdk/sdt03c1.continuation.premises.test.ts`
  (18 tests). No incumbent test, oracle, comparator, harness, model or production
  file was edited.

## 1. Custody (W0)

- actual root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`;
  origin `git@github.com:s1onique/clinemm.git`; branch `main`.
- ENTRY_HEAD `0613e7fb9e2e5f8eadb6398eb6f53e68b434760d` / ENTRY_TREE
  `180cfca3beca22d2cf1d90ae4404d2bd6abb5e2a` (= C04 SUBJECT and observed FINAL).
  Clean tracked/staged state, no active Git operation, no stashes, one worktree.
- C04 evidence root `SHA256SUMS` verified 6/6 OK against committed bytes.
- Frozen input conservation: all 9 production/model blobs and the 2 fixture blobs
  matched C04 SUBJECT blob ids exactly. The ACT text path
  `apps/vscode/src/sdk/tests/fixtures/...` resolves in the repository as
  `apps/vscode/src/sdk/__tests__/fixtures/...`; both blobs match
  (`sdt03c1.raw-stream-comparator.ts` `e8a2038d…`,
  `sdt03c1.oracle-rows.txt` `e54ac646…`). All 4 incumbent anchors matched.

## 2. CQ applicability (Q6)

- policy `tools/formal-verification/status/ci-qualification.ts`
  (blob `21b783e87f79367f5fc7423b82a1587e5ef4a90b`):
  `CI_MANDATORY_COHORT_POLICY_VERSION = "cq06-nine-subject-mandatory-cohort-v1"`,
  frozen closed 9-member cohort (renewal-budget, espc02, sdt05, sdt02, VTK03×2,
  VTK04, VTK06×2).
- registry `tools/formal-verification/status/registrations.ts`
  (blob `47b5afe66b283cbf1c7b03a68e1c0a92fdc27ce3`): **no `sdt03` registration**.
- ⇒ denominator 9, SDT-03 membership ABSENT ⇒ **verified out-of-cohort pending**.
  No mandatory CQ gate applied; **no CURRENT / aggregate GREEN claim**. No CQ
  enrollment, activation, policy, index, roster or validator change was made.

## 3. Frozen toolchain and input closure (W2b)

- Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), Bun 1.4.4, Python 3.12.14;
  Node is not on this shell's PATH (vitest ran through Bun).
- No dependency change, no lock change, no upgrade.

| file | verify | audit |
| --- | --- | --- |
| `sdt03.bounded-composition.dfy` | 14 verified, 0 errors, exit 0 | exit 0, 0 unresolved findings |
| `sdt03c1.bounded-composition-closure.dfy` | 23 verified, 0 errors, exit 0 | exit 0, 0 unresolved findings |
| `sdt03c1.correspondence-harness.dfy` | 11 verified, 0 errors, exit 0 | exit 0, 0 unresolved findings |

`dafny run --target:py tools/formal-verification/verification/sdt03c1.correspondence-harness.dfy`
exit 0. Raw executed stream `dafny-oracle-raw.txt` SHA-256
`6c1ddf6b46faa2e8c361ab664aaddf299e849d94cabe5dd9b52ae35987986676`
(identical to C04's committed raw oracle stream). Extracted 29 rows
(`expected-rows.raw.txt`) SHA-256
`a7fbc4127bc3b7c38ba71375d324b29e2dd319f83be2108cb10f41a3d47eeb58`
= byte-identical to the frozen fixture rows. No oracle regenerated.

## 4. Executable gates (W2c)

From `apps/vscode`: `bun x vitest run --config vitest.config.ts` on the
correspondence, negative-control and premises suites with `SDT03C1_DUMP_OBSERVED`
and `SDT03C1_PREMISE_DUMP` set → **62 passed (62)**: 37 correspondence +
7 negative controls + 18 premises. Roster unchanged: 29 dynamic (26 original +
F5-c-p1, C-column-shift, C-preview-change) + 8 structural = 37 ids; comparator
discrepancies all zero.

Observed raw stream `observed-rows.raw.txt` SHA-256
`68809b0a159d5cf893ecde2e2fcb44f51f6f84a18f8079a20e4f0f0fcf15d415`
(identical to C04's committed observed stream). Its 29 rows equal the frozen
oracle rows; only the trailing framing newline differs, which the incumbent
comparator normalises.

Parent / native conservation: `sdt03.bounded-composition.witness.test.ts` (23) and
`sdt03c1.qualification.test.ts` (10) → **33 passed (33)**.

## 5. Independent premise records (W1) — ACTUAL observed values

`premises.jsonl` — append-only, 79 events, SHA-256
`18c49c598d91d6dc21026908540b045e1b61984e0357e6031efdbef33a50b371` (written by
the suite itself through the test-only `SDT03C1_PREMISE_DUMP` opt-in). Recorded
at OBSERVABLE boundaries only: a recording runtime that DELEGATES to the
incumbent `DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME.readFileBounded` and returns its
exact result, plus a host binding answering the incumbent interface.

| Premise | actual observed values |
| --- | --- |
| **P-E6** positive | logical `dispatches=4`; actual receiving actions 4 (2 search @1048576 B, 2 dependent @65536 B); admitted 2 candidates / 2 matches / 2 ranges; `status=complete` |
| **P-E6** foreign ordinal | 2 receiving actions, **0** dependent, `dispatches=2`, `partial`/`incomplete`, note `selection:dependency_invalid` |
| **P-E6** F4-c budget | 3 receiving actions, 1 dependent, `dispatches=3`, `partial`/`dispatch_budget`, 1 range |
| **P-E6** final refusal | 4 actual receiving actions, 2 dependent, **`dispatches=0`**, `refused`/`authority_unavailable`, 0 candidates/matches/ranges, 1 path denial |
| **P-E3** F4-d | min admissible 285 B; full envelope **812 B** (`complete`); cap **732**; returned envelope **707 B** ≤ cap; `truncated=true`, `truncatedBy=output_budget`, `status=partial`, `rangeCount=0` |
| **P-E3** multibyte | UTF-16 code units **616** vs UTF-8 bytes **808** (Δ **192**); cap 800; returned **717 B**; `partial`/`output_budget` |
| **P-E3** below-minimum | requested cap 284 (< 285) ⇒ `refused`/`request_invalid`, returned envelope 285 B = `WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES` |
| **P-E5** discovery | effective `candidateLimit=1`, native `maxEntries=1` (default 200, maxVisitedDirectories 2000, maxConsideredEntries 20000, maxPendingDirectories 2000); native `entryCount=1`, `truncated=true`, `truncatedBy=limit`; composed `candidateCount=1`; search read exactly that candidate |
| **P-E5** search / dependent | search per-file allowance observed **1048576** = `DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxFileBytes`; dependent range read `maxBytes` observed **65536** = `maxRangeReadBytes`, guarded |
| **P-Q1** phase 1 | `peq1-f5c-p1`: `cancelled`/`cancelled`, `dispatches=0`, 1 actual receiving action, **0** dependent, abort requested, 1 terminal response |
| **P-Q1** phase 2 | `peq1-f5c-p2`: `complete`, `dispatches=4`, 4 receiving (2+2), 2 candidates / 2 matches / 2 ranges, 1 terminal response, same tool/host, `maxDispatches=4` |
| **P-Q4** C-healthy | admitted (line 1, column 1, preview `sharedMarker alpha`, `previewClipped=false`) EQUALS independently recomputed fields; `complete`, 1 range |
| **P-Q4** C-red | literal absent ⇒ not equal; `partial`/`incomplete`, `rangeCount=0`, `range:match_dependency_mismatch` |
| **P-Q4** C-column-shift | literal found, line equal, column **1 → 4**, preview changed; `partial`, `rangeCount=0` |
| **P-Q4** C-preview-change | literal found, line and column EQUAL, preview `sharedMarker alpha` → `sharedMarker omega`; both `previewClipped=false` (no changed clipped flag claimed); `partial`, `rangeCount=0` |
| **P-Q5** A-red | 4 receiving actions all `ok`, alpha authorized at its own dependent read, first DENIED decision index strictly after the last receiving event, `bindingResolutions>0`, `revisionCalls>0`, final `refused`/`authority_unavailable` and **zero** disclosed candidates/matches/ranges/span |
| **P-Q5** A-healthy | `complete`, `dispatches=4`, 2/2/2, span 3, no denied decision |
| **P-Q5 discriminator** | identical receiving prefix in both runs; denial armed in both; ONLY the final answer flipped ⇒ `refused`/zero → `complete`/retained. Actual permitted row `SDT03C1|A-red|status=complete|…|pubRows=2` vs the unchanged oracle ⇒ comparator `ok=false`, `mismatch=1`, `mismatchIds=["A-red"]`, missing/extra/duplicate 0. Restored denied `A-red` row + healthy `A-healthy` row ⇒ comparator `ok=true`, `mismatch=0` |
| **W2a contradictions** | minimal contradictory copies REJECTED (extra dependent receiving outside the admitted set; dependent receive after the cancelled terminal boundary; envelope above the reported cap; unmarked cut; effective-limit mismatch; falsely equal shifted-column / changed-preview fields; disclosed payload under contradictory authority); negative verdicts recorded separately |

## 6. Gate conjunction

29-row exact comparator **AND** all W1 premise record checks **AND** the executed
W2a discriminator restored positive. No success is claimed on row equality alone.

## 7. Claim limits

- `CLAIM_LIMITS = FINITE_OBSERVED_PREMISES_AND_EXECUTED_MODEL_CORRESPONDENCE`.
- `NATIVE_LIVE_QUALIFICATION = NOT_EXECUTED`; `ECONOMIC_EFFECT = UNMEASURED`.
- A finite real production-seam measurement over inert temp fixtures plus an
  explicit verified-model / environment-premise composition is **not** native or
  live qualification.
- No production, model, harness, comparator or oracle byte changed; no dogfood
  feature-registry entry is required (no new runtime capability).
- No push, no release, no VSIX build/install. CQ enrollment remains EPIC-CQ's.
