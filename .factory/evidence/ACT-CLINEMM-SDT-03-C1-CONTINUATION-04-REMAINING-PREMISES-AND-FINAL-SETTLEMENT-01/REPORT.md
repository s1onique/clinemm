# ACT-CLINEMM-SDT-03-C1-CONTINUATION-04-REMAINING-PREMISES-AND-FINAL-SETTLEMENT-01

**Terminal disposition: D2 — `SDT03C1_CONTINUATION_04_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`**

`PRODUCTION_DELTA=NONE`. This continuation is **PARTIAL**. It closes the Q5
direct-final-publication harness gap and adds the Q1 phase and Q4 continuity
contrast executable rows; it does **not** close Q2, Q3, the independent
premise-record layer for Q1/Q4/Q5, CQ re-resolution or the host gates.

## 1. Custody (W0)

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY_HEAD | `5b153d716c034178742103bf7fbf65e8565efeb3` |
| ENTRY_TREE | `a676783597ec58ca37f262732256b0d15b43a5a1` |
| Tracked/staged dirt | none (`git status --short` empty, no staged delta) |
| Stashes / worktrees | none / single worktree, no foreign worktrees |
| Active Git operation | none |

The prescription's prior checkout path (`…/clinemm`) differs from the authorized
working root (`…/clinemm-review`); origin and branch match.

## 2. Predecessor evidence conservation

`.factory/evidence/ACT-CLINEMM-SDT-03-C1-CONTINUATION-03-EXECUTABLE-CORRESPONDENCE-AND-SETTLEMENT-01/`
`SHA256SUMS` (3 entries) verified **3/3 OK** against committed bytes:

```
0dd1f43eceb4f1ef36da212647b550a442a2bf9aaf8d7051aa83ca9dfebbb840  observed-rows.raw.txt
98332d0dadd2980edf9c175f39ca039f4f68483dd0efa3826d3a943438b5a22e  expected-rows.raw.txt
7d7aee94e22c256c4d3e991f9431a2ae11f5b946a03bb506fc7aaa1ae82385fb  REPORT.md
```

The historical Continuation-03 FINAL `c8f6af410080f565aeccdc7f9a129a127c0e91fc`
is **not an object in this repository** (`git`: *Not a valid commit name*); no
forced ancestry floor was applied. The Continuation-03 work is present locally as
`62186d438` (composed executable correspondence) and `5b80b255b` (evidence
manifest). `git diff 5b80b255b..ENTRY_HEAD` touches only the additive, unrelated
OPD-01 formal-verification files (`opd01c9c1c4.*.dfy`) — the accepted additive
baseline drift. No predecessor manifest or receipt was repaired.

## 3. Frozen input closure (blob identity at ENTRY_HEAD)

11/13 prescription blobs match **exactly**. The two fixture paths in the
prescription are written `…/tests/fixtures/…`; the **actual tracked path** is
`apps/vscode/src/sdk/__tests__/fixtures/…`, and the blobs there match exactly.

| Path | Expected blob | At ENTRY_HEAD |
| --- | --- | --- |
| `apps/vscode/src/sdk/workspace-read-composition.ts` | `3647d0f8…` | match |
| `apps/vscode/src/sdk/workspace-read-composition-decision.ts` | `9c9cf4c5…` | match |
| `apps/vscode/src/sdk/repository-inspection-tool.ts` | `15b2ad76…` | match |
| `apps/vscode/src/sdk/exact-content-search.ts` | `ecd7c986…` | match |
| `apps/vscode/src/sdk/sdk-tool-policies.ts` | `37b1e1ef…` | match |
| `apps/vscode/src/sdk/vscode-runtime-builder.ts` | `acb18108…` | match |
| `tools/formal-verification/verification/sdt03.bounded-composition.dfy` | `6906c230…` | match |
| `tools/formal-verification/verification/sdt03c1.bounded-composition-closure.dfy` | `470fa715…` | match |
| `tools/formal-verification/verification/sdt03c1.correspondence-harness.dfy` | `58a73f7d…` | match |
| `apps/vscode/src/sdk/__tests__/fixtures/sdt03c1.raw-stream-comparator.ts` | `e8a2038d…` | match |
| `apps/vscode/src/sdk/__tests__/fixtures/sdt03c1.oracle-rows.txt` | `8012660d…` | match |
| `apps/vscode/src/sdk/sdt03c1.continuation.correspondence.test.ts` | `23fd3fb5…` | match |
| `apps/vscode/src/sdk/sdt03c1.continuation.negative-controls.test.ts` | `85624f31…` | match |

**No production source, no frozen proof and no comparator core was modified.**

## 4. Toolchain

| Tool | Version |
| --- | --- |
| Dafny | 4.11.0 |
| Bun | 1.4.4 |
| Node | v26.0.0 |
| Python (Dafny `--target:py`) | 3.12.14 |

No dependency or lock change.

## 5. What IS closed in this continuation

### Q5 — direct final publication denial (E2) — **closed (executable only)**

Final closure was **executable only** (harness + mapping), per the prescription.

- Rows are now emitted through `EmitRowAuth(id, …, finalAuthorized, retainedRows)`,
  whose `status` and `pubRows` come from the **actual returned `Publication`**
  (`FinalPublish(...).status` / `.disclosed`).
- **Public-view suppression is derived from the actual final outcome**
  (`PubSuppressed(pub) ≡ pub.status == refused || pub.status == cancelled`),
  not from a pre-publication `authorityLost`/`cancelled` flag.
- **A-red** is now a reachable state that RETAINS its rows
  (`admittedRanges == 2`, `published == true`, **no** inner `AuthorityLoss`)
  with `FinalPublish(s, false, 2)` → `Publication(refused, 0)`. The prior
  formulation (`FinalPublish(s, true, …)` over `[AuthorityLoss, EvPublished]`)
  is gone.
- **A-healthy** is `FinalPublish(s, true, 2)` → `Publication(complete, 2)`.
- Emitted rows: `A-red` = `status=refused|…|pubRows=0`; `A-healthy` =
  `status=complete|…|pubRows=2`. Both rows are **byte-identical** to their
  Continuation-03 values — the correction is in the **provenance / executed
  path**, exactly as the prescription framed it ("no Classify-only status hiding
  a direct-denial discrepancy").
- Frozen `Publication` type is unchanged (status/count only).
- Production side: `A-red` already reaches the incumbent final synchronous
  per-path revalidation in `runReadWorkspaceMatchesToolRequest`
  (`publicationAuthorized(boundAuthority, publicationRequest, retainedPublicationPaths)`,
  guarded by `candidate.status !== "refused" && !== "cancelled"`). The denial is
  applied at the **last dependent range read**, so the composition completes with
  2 retained ranges and the refusal happens at the **outer** publication boundary.

### Q1 — terminal/fresh isolation (F5-c) — **model + two-request execution**

- Harness: `F5cTerminalPredecessor` (2 dispatches, 2 candidates, 1 match, then
  `EvCancelled`), `F5cFreshSuccessor` (fresh `Initial()` via `TwoCandTwoMatch`),
  the **proved** isolation predicate `F5cIsolated(c)` and the discriminating
  witness `F5cIsolationDiscriminating`, which fails verification unless:
  (a) the predicate holds on the two-phase composition;
  (b) an **inherited-latch mutant** is rejected (it runs on top of the
      predecessor and never executes fresh work — `dispatches == 2`,
      `admittedRanges == 0`);
  (c) a **post-terminal dependent effect** is absorbed
      (`Step(p, RangeAdmitted(0,1,1), c).admitted == false`).
- Test: `runF5cPhases()` issues **two sequential requests on ONE tool instance
  and ONE host/runtime fixture** — phase 1 aborts mid-await having consumed
  operation-owned budget; phase 2 uses a fresh `operationId`/context/signal and
  completes with `dispatches=4` inside `maxDispatches=4`.
- `F5-c` keeps its existing fresh-success row; the terminal predecessor is the
  linked phase record `F5-c-p1`.

### Q4 — column/preview continuity (C) — **executable contrasts**

- `C-column-shift`: same physical line, literal RETAINED, first occurrence
  column shifted 1 → 4 → continuity NOT held → 0 ranges, `held=no`, never complete.
- `C-preview-change`: literal at same line/column, comparable preview changed
  (`alpha` → `omega`) → continuity NOT held → 0 ranges, `held=no`, never complete.
- Each uses a **dedicated minimal fixture** (`cshiftdir/`, `cprevdir/`) because
  the incumbent `C-red` rewrites `cdir/c.txt`; sharing that directory contaminated
  later cases (observed `matches=0`, `no_matches`) — a real defect found and fixed
  during this continuation.
- `C-red` (missing literal) is preserved.

## 6. Executed gates (real receipts in this directory)

| Gate | Exit | Result |
| --- | --- | --- |
| `dafny verify tools/formal-verification/verification/sdt03.bounded-composition.dfy` | 0 | **14 verified, 0 errors** |
| `dafny audit …sdt03.bounded-composition.dfy` | 0 | **0 findings** |
| `dafny verify …sdt03c1.bounded-composition-closure.dfy` | 0 | **23 verified, 0 errors** |
| `dafny audit …sdt03c1.bounded-composition-closure.dfy` | 0 | **0 findings** |
| `dafny verify …sdt03c1.correspondence-harness.dfy` | 0 | **11 verified, 0 errors** |
| `dafny audit …sdt03c1.correspondence-harness.dfy` | 0 | **0 findings** |
| `dafny run --target:py …sdt03c1.correspondence-harness.dfy` | 0 | **29 rows** |
| `bun x vitest run --config vitest.config.ts src/sdk/sdt03c1.continuation.correspondence.test.ts src/sdk/sdt03c1.continuation.negative-controls.test.ts` | 0 | **44 passed / 44** |

Files in this directory: `dafny-verify-audit.log`, `dafny-oracle-raw.txt`,
`dafny-oracle-stderr.txt`, `vitest-correspondence-and-nc.log`,
`expected-rows.raw.txt`, `observed-rows.raw.txt`.

### Roster / comparator result

- **Dynamic roster: 29** (26 prior + `F5-c-p1`, `C-column-shift`, `C-preview-change`).
  **Structural cases: 8** (unchanged). **Total: 37.**
- Oracle fixture regenerated **from execution** (not hand-edited); the 26 prior
  rows are byte-identical, 3 rows added.
- `expected-rows.raw.txt` == the committed oracle fixture (byte-compared).
- Shared raw comparator over the full roster: `ok: true`; `missing = extra =
  malformed = unknownLine = duplicateId = duplicateRoster = mismatch = 0`.
- Raw counts: expected 29 rows → 29 unique; observed 29 rows → 29 unique.
- NC-A…NC-E preserved; they now derive roster size from the actual roster
  instead of a stale literal 26.

Class: `REAL_PRODUCTION_SEAM` / `SYNTHETIC_REAL` (inert temp fixtures).
`NOT LIVE`. `NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED`.

## 7. EXACT REOPEN CONDITION (what is NOT closed)

This continuation must NOT be read as D1. Smallest remaining obligations:

1. **Q2 / E6 — actual receiving actions.** Still missing: an append-only
   receiving-event record (ordered normalized paths, effective byte bounds,
   receiving stage, entry/outcome at the actual receiving boundary *before*
   dedup, refused/failed attempts), the mapping of stage-level attempts vs native
   subordinate I/O vs selected dependent reads to `CallerSelectionStep`/`CallerRun`,
   and a case where real receiving activity is distinct from suppressed public counters.
2. **Q3a / E3 — UTF-8 envelope bound.** Still missing: the actual serialized
   envelope measured with `Buffer.byteLength(JSON.stringify(result), "utf8")` at
   the tool serialization boundary, effective cap, bound predicate,
   status/partialCoverage/cause, protected-data suppression, a multibyte fixture
   and a constrained admissible cap forcing truncation paired with a fitting
   positive case (incumbent minimum-admissible-cap semantics
   `WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES`).
3. **Q3b / E5 — native subordinate limits.** Still missing: effective per-stage
   constraints and inherited native subordinate bounds (candidate limit, match
   limit, admitted candidate paths, `maxRangeReadBytes`) with exact current
   input/limit identity and actual composition receiving traces proving no
   search/read outside admitted scope.
4. **Q1/Q4/Q5 premise records.** The executable rows exist; the required
   **independently measured** premise records do not (receiving-event order for
   Q1; comparable fields + `previewClipped` + the `observableMatchHeld` mapping
   for Q4; actual final authority decision/order for Q5).
5. **Q5 discriminating negative control.** Still missing: flip only the actual
   final authorization premise/model call input on `A-red` and require the
   direct-publication mismatch to be detected.
6. **Q6 — CQ applicability.** NOT re-resolved here. The previous
   `PENDING_OUT_OF_COHORT` remains historical only; no `CURRENT`/`GREEN` claim.
7. **Host gates.** `bun run verify:repository-hygiene` and `apps/vscode`
   `bun run check-types` were **not** executed for this continuation.
8. **Root settlement.** Withheld. D1 attestation is **not** claimed.

## 8. Claim limits

- `CLAIM_LIMITS = FINITE_EXECUTED_CORRESPONDENCE_AND_EXPLICIT_ENVIRONMENT_PREMISES`.
- No production change; no new runtime capability, so no dogfood feature-registry
  entry is required.
- `NATIVE_LIVE_QUALIFICATION = NOT_EXECUTED`; `ECONOMIC_EFFECT = UNMEASURED`.
- No push, release, VSIX build or installation.
- The Q1 isolation predicate is a statement over the **verified abstract model**
  and the **observed two-request execution** at the existing seam; it is not a
  claim of universal no-race isolation.
- The Q5 correction establishes the executed direct-denial branch; it is not a
  new theorem (the incumbent `Lemma_PublicationDeniedDisclosesNothing` already
  holds).
