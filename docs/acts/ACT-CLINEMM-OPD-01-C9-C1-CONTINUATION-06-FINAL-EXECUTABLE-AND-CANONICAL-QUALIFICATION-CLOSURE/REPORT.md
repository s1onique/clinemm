# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06-FINAL-EXECUTABLE-AND-CANONICAL-QUALIFICATION-CLOSURE

2026-12-25 | EXECUTE | qualification only | PRODUCTION_DELTA=NONE

**HONEST TERMINAL DISPOSITION: D2 (partial milestone)**
`OPD01_C9_C1_CONTINUATION06_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

This PARTIAL milestone commits the W0 custody, the W3b MILESTONE-1 decisive
executable production correspondence with the S7 abandoned fence ACTUALLY
COMPARED (skipped=0) and the four bounded P1 comparator fixes, and the fresh W2
verify AND audit of the C6 composed model + harness. NOT executed: the remaining
F2-F6 production-mapped roster, the W3c semantic mutants / comparator corruption
controls, the W4 canonical scoped OPD gate invocation, affected CQ renewal,
targeted lint and the fresh short host gates. It does NOT claim D1.

## 1. W0 - Custody (observed)

- ROOT `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
  origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- ENTRY_HEAD = `a3b6ad9102ab3730951829c40571f68b3c927e0a`
- ENTRY_TREE = `5b2f37653767bee4e2e9bc0ec0b5efe37acb50e1`
- `git status --porcelain` EMPTY at entry (0 lines); no active
  MERGE / REBASE / CHERRY_PICK; stash `SEP01-baseline-vscode` and the four
  prunable foreign worktrees preserved.
- Predecessor C5 manifest
  `docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05-.../SHA256SUMS`
  verified **8/8 OK**.
- Frozen C5 participants re-observed and matching the brief: C5 model
  `51743c59...`, C5 harness `bf348929...`, C5 pre-harness `22ca3116...`, C5
  `expected-rows.gen.ts` `88e4a90b...`, C5 `w3a.expected-rows.json`
  `329ee241...`, C5 test `b9acd6d6...`, C5 vitest config `46560291...`.
- Runtime closure re-observed and matching: `SdkController.ts` `93eb2095...`,
  `sdk-session-event-coordinator.ts` `33b276c0...`,
  `sdk-task-start-coordinator.ts` `8b051b1d...`, C3 F2 test `e1ee786e...`,
  `vitest.config.opd01c9c1c3.ts` `c4f1bdf4...`.
  (The brief places the C5 test under `src/sdk/tests/`; the actual path is
  `apps/vscode/src/sdk/__tests__/`, the same correction the C5 report recorded
  for the C3 fixture.)
- Toolchain: dafny 4.11.0, z3 4.16.0, node v22.22.3 via
  `nix develop path:./tools/formal-verification` (the default
  `~/.cache/nix` fetcher cache is read-only on this host, so `XDG_CACHE_HOME`
  is redirected to `/tmp`).

## 2. W3b milestone 1 - real compared S7 + four bounded P1 fixes

### 2.1 What changed (qualification only, versioned; frozen bytes preserved)

The frozen C5 model/harness/generator/comparator are untouched. Six NEW
qualification successors were authored:

| File | Role |
| --- | --- |
| `tools/formal-verification/verification/opd01c9c1c6.composed-owner-lifecycle.dfy` | C6 model; includes the C5 model BYTE-EXACT; adds the S7-corrected-context, S8 positive control and F2-F6 witnesses |
| `tools/formal-verification/verification/opd01c9c1c6.harness.dfy` | C6 compiled executable oracle; S7 now branches from `c6` (settled B), S8 is the positive control |
| `tools/formal-verification/verification/opd01c9c1c6.expected-rows.gen.ts` | STRICT generator (P1a + P1c) |
| `tools/formal-verification/verification/opd01c9c1c6.w3b.expected-rows.json` | derived fixture (9 compared rows) |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c6.w3b-production-correspondence.test.ts` | real-seam comparator with P1a-d |
| `apps/vscode/vitest.config.opd01c9c1c6.ts` | route config (all C5 predecessors stay in the include set) |

### 2.2 S7 - the corrected context, ACTUALLY compared

The frozen C5 harness branched S7 from `c3` (A settled) and the frozen C5
comparator then SKIPPED the row (`if (id === "S7_ABANDONED_NOOP") continue`).
The C6 harness starts S7 from `c6` (the independently settled B state) and the
skip is GONE.

The production seam drives the REAL abandoned fence: a second `initTask` is
started and blocks inside the deferred `sdkHost.start`; a genuine newer
`initTask` supersedes its fence and SETTLES (B); the abandoned initiation is
released AFTER B settled and must abandon at the fence. The comparator asserts,
from direct observation: unchanged accepted owner (ownerRun / pending /
displaced / generation), unchanged committed phase, unchanged committed WRITER
ID, unchanged exact boundary SEQ, unchanged `sourceOccurrence`, and an unchanged
`sdkHost.send` dispatch count (no dispatch attributable to abandoned A).
The positive control (S8) then proves a CURRENT permitted operation still
proceeds from the same settled state.

### 2.3 The four bounded P1 fixes

- **P1a exact roster.** `validateRoster` compares the expected and observed case
  ids in BOTH directions against the REQUIRED CARDINALITY, and re-parses the RAW
  oracle stdout to detect a duplicate row id that `JSON.parse` would have
  collapsed. It reports duplicate fields, malformed/unknown rows, missing/extra
  ids and fields, zero rows and type/schema/enum violations. Nothing is skipped
  or filtered.
- **P1b actual effective effects.** The C5 `EffectiveSettlementTracker` counted a
  `Set` of `sourceOccurrence`; the C6 `EffectivePublicationTracker` subscribes to
  the production turn-state tracker's OWN phase-commit seam and counts EVERY
  committed terminal-authority publication WITH MULTIPLICITY (a same-occurrence
  duplicate is counted again), while non-settlement control writes (the
  `streaming` activation write) are NOT counted. The C5 distinct-occurrence
  measure is retained as a SEPARATELY NAMED diagnostic.
- **P1c freshness and provenance.** `verifyIdentity` re-verifies the model,
  harness and compiled-artifact SHA-256 against the bytes on disk BEFORE any row
  is consumed, and fails when the compiled artifact is absent (a historical
  `/tmp` path is not qualification). The generator additionally refuses a stale
  build receipt and cannot emit a malformed/duplicate/zero-row fixture.
- **P1d truthful phase projection.** `c8phase` is NO LONGER presented as a
  second independent observation: the actual committed production phase is read
  once, `phase` is its truthful bijection, and `c8phase` is the VERIFIED EXPLICIT
  PROJECTION of `phase` (identity except `AwaitingFollowup` -> `Streaming`).
  Projection consistency is asserted separately over every expected row.

### 2.4 Observed results (ACTUAL)

- `dafny verify` C6 model -> **41 verified, 0 errors**
- `dafny verify` C6 harness -> **3 verified, 0 errors**
- `dafny audit` C6 model -> **0 findings**; C6 harness -> **0 findings**
- no-bypass token grep (`assume|axiom|verify false|{:axiom}|extern|{:verify|decreases *`)
  over both files -> **0 hits**
- `dafny build --target:js` -> compiled artifact
  `evidence/c6-compiled/comp.js` sha
  `cda6f1f8a774a939d86dc284c988cb4cf84bdd0f18ea6b08ce425aeb374c3250`
  (build receipt `comp.js.build.json` binds model `5b499505...`,
  harness `fc5646c4...`)
- compiled oracle run -> `RUN_EXIT=0`, 9 compared rows S0..S8
- **real-seam comparator: `IDENTITY_PROBLEMS=[]`, `ROSTER_PROBLEMS=[]`,
  `W3B_MISMATCHES=[]`, 1 passed.** Effective publications observed:
  `[resumable, resumable]` (2); distinct-occurrence diagnostic: 2.
- Control: the frozen C5 comparator STILL runs GREEN
  (`OPD01C9C1C5_W3A_MISMATCHES=[]`, 1 passed), so the compiled `@cline/core`
  seam and the toolchain are sound.

Compared field schema: `phase c8phase ownerBound ownerRun pending gen
displacedBound displacedRun eff`. `stamp` and `markerBound` are recorded as
MODEL-ONLY diagnostics: the model's raw publication `stamp` has no 1:1
production observable (the production boundary `seq` is a shared-minter value
that also advances on non-model writes such as the streaming activation), and
the marker is not observable through these internals. This is declared, not
silently dropped.

## 3. What remains (D2 exact reopen condition)

- **W3b step 2** - the remaining production-mapped F2-F6 roster: F2 legal local
  A->B->C vs the RAW older replay and explicit trusted reactivation; F3
  rejected/mismatched terminal; F4 real interrupted / completed /
  awaiting_followup / error branches; F5 stateful A->B->C duplicate effective
  vs raw; F6 requested-only / applied / hold deposit / retain / discard /
  eligible release. The C6 MODEL witnesses for all of these already verify; what
  is missing is the PRODUCTION-side driving + comparison of those rows.
- **W3c** - semantic mutants M1-M6 (and subvariants) killed by target-invoked
  semantic VC or executable mismatch, plus comparator corruption controls, with
  exact restore and restored GREEN.
- **W4** - registration of the C6 closure in the incumbent canonical route;
  scoped `opd01-canonical-adversarial-gate` invocation; affected CQ renewal;
  targeted lint; `git diff --check`; repository-hygiene and extension-typecheck
  on the committed subject; ledger settlement of the remaining obligations.

PRODUCTION_DELTA=NONE. ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED.
LIVE_QUALIFICATION=PENDING_OPERATOR.
