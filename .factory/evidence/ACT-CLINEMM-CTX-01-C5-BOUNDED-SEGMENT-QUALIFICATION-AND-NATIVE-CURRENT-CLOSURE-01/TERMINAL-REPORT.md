# ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01 — TERMINAL REPORT

Date: 2027-01-01
Parent: ACT-CLINEMM-CTX-01-C4-TOOLCHAIN-RECEIPT-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01 (D2)
Mode: QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE, TWL_DELTA=NONE, PUSH=NONE.

## 1. Disposition

**D2 — CTX01_C5_SEGMENT_FORMAL_EXECUTABLE_OR_NATIVE_CURRENT_RESIDUAL.**

The W1 qualification-transport work is genuinely delivered, committed and controlled: the
suspected candidate-handoff defect (B04) is **confirmed as a real defect** and repaired, the C5
execution owner/root are rebound (B05), the C1 model runner now has **strict bounded selection**
and **causal semantic classification** (B01/B02), and a closed **source-bound segment contract**
exists (B03). Both mandatory host gates pass on the committed subject.

The **executable** half did NOT run: zero C1 model mutant segments were executed, no fresh Dafny
verify/audit, no correspondence run, no 32 remaining native mutants, no final native invocation,
no accepted successor and no strict native CURRENT. Per this ACT's own terminal rules that is
D2, not D1. No CURRENT is claimed, and the incumbent C2 accepted row remains the only active CTX
acceptance.

## 2. Identities

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY_HEAD / ENTRY_TREE | `8c7a5ee3a372f7ece4cd5692b9359ddb04c9d4c6` | `2d60300eb21185b1209b79ed828f25865cfe211b` |
| W1 B04 (candidate handoff) | `f800fc2c2b1663b5ff78a96993619800072a0935` | — |
| W1 B05 (C5 owner/root rebinding) | `d77f9c3663e60c538424429e4d4b23822d1db729` | — |
| W1 B01/B02 (strict selection + causal classification) | `c450d9ecc965cf9bb4977b5f21a0752a41fbe6e5` | — |
| W1 B03 (segment contract) | `276f4f63bf96bf7b15738cf5d4d91a4ab020a686` | `068dbd1f5826e2b48e71adf7c1fd2afa05b5e5c8` |
| QUALIFYING_HEAD / TREE | **NOT ESTABLISHED** — no segment/native execution this ACT | — |
| PUBLICATION_HEAD | **NONE** — no accepted successor published | — |
| FINAL_HEAD / FINAL_TREE | the final commit that adds this report; reported in the terminal response (no circular self-SHA) | — |

Ancestry: ENTRY is the unaffected integrated `main` (`origin/main` == HEAD, tracked tree clean).
Every W1 commit is a linear descendant of ENTRY. No rebase, merge, reset, push or stash-pop.

## 3. W0 — admission (established, not assumed)

- Actual authorized subject discovered: HEAD `8c7a5ee3a…`, tree `2d60300eb…`, branch `main`,
  `origin/main` == HEAD, tracked tree clean. Expected C5 baseline `8815217747ca…` **is** an
  ancestor of HEAD; the integrated C4 subject `3d25f531f9da…` **is** an ancestor of HEAD. HEAD
  legitimately advanced via unrelated OPD-family commits; no CTX commit post-dates the baseline.
- **C4 source conservation CERTIFIED** byte-for-byte: `git diff d269a228bd606e3f2e05c9a992d7577aa8857c06..<ENTRY>`
  over all 13 CTX qualification files (10 under `verification/`, 3 under `status/`) is EMPTY.
- No in-progress Git operation (MERGE_HEAD / REBASE_HEAD / CHERRY_PICK_HEAD / rebase-merge /
  rebase-apply / sequencer all absent). `.git/AUTO_MERGE` is a stale merge-ort leftover whose
  content equals `HEAD^{tree}`, not an in-progress operation.
- Protected stash `SEP01-baseline-vscode` untouched; the four prunable historical worktrees present.
- `tools/formal-verification/verification/ctx01c5.correspondence.ts` is an **OPD-02 family**
  artifact (introduced by `1d9f6766d` / `cf656abb1`), NOT CTX C5 — never touched.
- **Pinned toolchain measured by real execution**:
  `XDG_CACHE_HOME=/tmp/nixcache nix develop --offline --no-write-lock-file path:./tools/formal-verification --command bash -c …`
  observed dafny **4.11.0**, z3 **4.16.0** ("Z3 version 4.16.0 - 64 bit"), node **v22.22.3**;
  host bun **1.4.4**. Note the bare host PATH has dafny but **not** z3, so any campaign run must
  happen inside the pinned devShell or the fail-closed toolchain measurement exits 4.

## 4. B04 — the ACT's "new structural finding" was a REAL defect (confirmed, then repaired)

The ACT asked for a cheap discriminator before any expensive work. It was built and run.

**Root cause (real evidence, not inference).** The committed C2 receipt
`.factory/evidence/ACT-CLINEMM-CTX-01-C2-…/C2-FORMAL/campaign3/campaign-receipt.json` records
`invocation.argv = ['--ref','5da8c6a0c…','--out-dir','.factory/evidence/…/campaign3']` and every
phase artifact as a **bare filename** (`dafny-verify-model.log`, `oracle-build.log`,
`c2-mutants.json`, …) — because the CTX runner's `writeArtifact(outRoot, name, text)` returns
`{ path: name }`. The typed parser re-reads actual bytes at `${invocationRoot}/${requiredFile}`
(`ctx01c2.composed.receipt.ts:411,522`). The shared candidate overlay
(`selective-requalify.ts:2962-2984`) keyed `evidenceTexts` by
`normalizeRelativePath(artifact.path)` — a bare name — and read it via
`deps.readFileIfExists(path)` relative to the **repo root**. A bare CTX name therefore resolves
to a non-existent repo-root path, `evidenceTexts` gets no entry, and the candidate snapshot
could not observe CTX artifact bytes at all. Foreign composed families are unaffected because
they already record repo-relative paths (`espc02.composed.campaign.ts` `writeArtifact` returns
`toPosixRelative(ctx.repoRoot, abs)`).

**Cheap discriminator (SYNTHETIC_REAL — actual typed parser + actual `FixtureSnapshot`
overlay; publishes nothing):** `tools/formal-verification/status/ctx01c2.composed.receipt.c5.test.ts`
— 3 pass / 0 fail.

- B04-RED: bare-name overlay keys → `acceptanceValid:false` + `CTX01C2_PHASE_ARTIFACT_UNREADABLE`
- B04-GREEN: invocation-root-prefixed keys → `acceptanceValid:true`
- B04-NEG: a repo-root decoy at the bare name never satisfies the invocation-root read

**Bounded CTX-only repair.** For the CTX composed binding kind ONLY, the overlay now keys and
reads CTX artifact bytes by the CONFINED CANONICAL INVOCATION ROOT derived from
`composedProofInvocationOutDir(deps.evidenceRoot, deps.snapshot.commit)` — never from a
receipt-supplied path. If the prefix cannot be established, no overlay is fabricated and the
parser fails closed. Foreign families keep their existing behaviour untouched.

## 5. B05 — fresh C5 ownership (rebound, definition conserved)

Subject `ctx01c2.bounded-context-accounting`, scope, four phase ids, the 26-path closure and the
C2 exact-tuple historical read context are **unchanged**. Execution owner is now the full C5 ACT
id; the fresh root is
`.factory/evidence/ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01`.
`SELECTIVE_CTX01_C5_EVIDENCE_ROOT` is admitted in the closed allowlist and the **C4 CTX root is
removed** from it (C4 produced no successful receipt → sealed diagnostic root, alongside the
sealed C2 root). The CTX-only fresh-supersession admission now requires the registered binding
to name the C5 confined root. `acceptedByAct` unchanged; no foreign root or foreign row touched.

## 6. B01/B02 — strict bounded selection and causal semantic classification

**B01** (`ctx01c1ParseStrictSelection`): a SUPPLIED filter must be an explicit, nonempty,
DISTINCT set of REGISTERED ids — `EMPTY_SELECTION` / `EMPTY_ID` / `DUPLICATE_ID` / `UNKNOWN_ID`
are refused with exit 3 and **zero arm executions**; the exact requested == executed
intersection is asserted BEFORE any work. The incumbent default is preserved exactly: **no**
filter argument still runs the whole frozen roster.

**B02** (causal classification — a nonzero exit is no longer a detection):

- `PROOF_DETECTED` now requires a genuine `dafny verify` of the mutated model reporting a
  SUBSTANTIVE verification failure (`verifierErrors > 0`). Syntax/parse/resolution/tool
  failures become `INVALID_ARM`.
- `DIFFERENTIAL_DETECTED` now requires the compiled oracle to have actually RUN (exit 0) AND
  the comparator to report its own registered mismatch evidence (`compared>0` AND
  `mismatches>0` AND real `MISMATCH` rows). `ORACLE GATE FAILED` / `compared=0` / nonzero
  oracle → `INVALID_ARM`.
- Every child records raw argv / status / signal / error / stdout+stderr sha256 / tail.
- Gate-owned `NODE_PATH` (`tools/formal-verification/node_modules`) is supplied EXPLICITLY to
  the oracle and comparator children, so `bignumber.js` resolves in every invoked process.
- Exit is 0 only when every arm is detected AND `invalid == 0`.

## 7. B03 — source-bound C1 segment contract (declaration + validation, NOT executed)

`tools/formal-verification/verification/ctx01c5.model-segments.ts`: the frozen C1 MODEL roster
M01–M14, a closed `Ctx01c5SegmentPlan` (frozen illustrative partition seg-01…seg-05), a
`Ctx01c5SegmentManifest` record, and pure validators —
`ctx01c5ValidatePlanCoverage` (disjoint + exact-union), `ctx01c5ValidateSegmentManifest`
(schema/plan/owner/subject/scope/commit/tree/closure binding, `CHILD_SIGNALLED`,
`CHILD_EXIT_NONZERO`, requested/executed id exactness, duplicate/missing/unexpected arm rows,
every arm genuinely detected, model sha validity), and `ctx01c5AggregateAcceptedSegments`
(union == frozen roster exactly once; derives the canonical aggregate only from accepted
manifests).

**NOT YET WIRED:** the composed campaign's `MUTANT_ROSTER` phase does not yet consume validated
segments, and the typed parser does not yet re-read segment artifacts. This is the load-bearing
remainder.

## 8. Verification actually executed

| Control surface | Result | Job |
| --- | --- | --- |
| CTX receipt suites (c5 B04 + c4 R01–R11 + receipt.test.ts) | **28 pass / 0 fail / 157 expect()** | `cmd_myd4rt50r05cl7uq`, re-run `cmd_myd4w35yvgsji424` |
| B01/B02 receiver controls (`ctx01c5.c1-segment-controls.test.ts`) | **10 pass / 0 fail / 19 expect()** | `cmd_myd4yan875668hfb` |
| B03 contract controls (`ctx01c5.model-segments.test.ts`) | **10 pass / 0 fail / 19 expect()** | `cmd_myd4zbe6uy7vvn6f` |
| `selective-requalify.test.ts` | **20 pass / 0 fail / 213 expect()** | `cmd_myd4tv35nrbv9ews` |

Known **pre-existing environment failures** (NOT caused by this ACT; both suites raise at module
load because their historical subject commits are absent from the local object store:
`git cat-file -t 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6` and
`git cat-file -t c18433a486c63ff53d06033701f1a86634f9d3dc` both return "could not get object
info"): `selective-requalify.espc.test.ts` and `selective-requalify.sdt05.test.ts` —
13 pass / 10 fail / 1 error. No all-green claim is made.

## 9. Mandatory host gates (both PASS on the committed subject)

| Gate | Command | Result |
| --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — 32776 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (tree blobs 32775, tree entries 37792) |
| extension-typecheck | from `apps/vscode`: `bun run check-types` | **EXIT 0** — after rebuilding the STALE untracked `@cline/shared` dist |

Note on the typecheck: the first run FAILED with 10 × `TS2694/TS2305 AgentAppliedStopRecord has
no exported member` from `sdk/packages/shared/dist/index`. The source
`sdk/packages/shared/src/agent.ts:2112` DOES export it; the untracked build artifact
`sdk/packages/shared/dist/index.d.ts` was stale (mtime 10:59, predating all C5 commits) and did
not declare it. `bun run build` in `sdk/packages/shared` regenerated it (now declaring the
symbol in `dist/agent.d.ts`) and the gate then exited 0. The tracked tree stayed clean
throughout (the protos/biome step's "Fixed 1 file" produced no net tracked change).

## 10. Terminal answer table

| Item | Status | Evidence |
| --- | --- | --- |
| Segmentation controls (B01/B02/B03/B04) | **PASS** | §4–§8; 48 controlled assertions, 3 jobs |
| 14 C1 model segments | **NOT_EXECUTED** | no segment runner executed this ACT |
| 4-file Dafny verify | **NOT_EXECUTED** | — |
| C1/C2 audits | **NOT_EXECUTED** | — |
| C1/C2 correspondence | **NOT_EXECUTED** | — |
| 32 remaining native mutants | **NOT_EXECUTED** | — |
| Exact aggregate 20 model + 26 production | **NOT_EXECUTED** | — |
| Final native run | **NOT_EXECUTED** | — |
| Committed successor | **NOT_EXECUTED** | incumbent `ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958` still the only active CTX row |
| Strict CQ CURRENT | **NOT_EXECUTED** | no receipt claims CURRENT; no CURRENT observed |
| repository-hygiene | **PASS** | §9 |
| extension-typecheck | **PASS** | §9 |
| Final custody | **PASS** | clean tracked tree, protected stash and worktrees intact, no mutant scratch |

PRODUCTION_DELTA=NONE. TWL_DELTA=NONE. PUSH=NONE. LIVE_BEHAVIOR_NOT_OBSERVED.

## 11. TDI residual (separate successor, no action here)

TDI (`tdi01c3.trusted-toolchain-dependency-injection`) remains **UNKNOWN** — inherited, not a C5
regression. Its accepted row, historical receipt and 44-input closure are untouched. The shared
qualification files this ACT moved (`tools/formal-verification/status/selective-requalify.ts`,
`tools/formal-verification/status/ctx01c2.composed.receipt.ts`,
`tools/formal-verification/verification/ctx01c2.composed.campaign.ts`,
`tools/formal-verification/verification/ctx01c1.mutation-campaign.ts`) are the known TDI
input-drift set; the TDI successor ACT must re-evaluate that exact set against its own final HEAD.

## 12. Minimum lawful reopen

Resume at the W1 head `276f4f63bf96bf7b15738cf5d4d91a4ab020a686` (clean tracked tree, both host
gates green) and execute, in the pinned devShell:

1. wire `ctx01c5.model-segments.ts` into the composed campaign's `MUTANT_ROSTER` phase and the
   typed parser (segment artifacts under the canonical invocation root);
2. run the five disjoint segments as separately contained commands (measured C4 cost ≈ 45 s per
   C1 model arm ⇒ ≈ 45 s / ≈ 135 s per 1–3 arm segment, well inside the 600 s quantum);
3. run ONE final selected native invocation for the remaining 32 variants + verify/audit +
   correspondence;
4. publish the accepted successor and observe strict CQ CURRENT.

No production change, no proof/pin/scope/roster weakening and no new governed infrastructure is
required.
