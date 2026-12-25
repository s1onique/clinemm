# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 — SCOPE-DISCARD CORRECTION AND FINAL QUALIFICATION CLOSURE

2026-12-25 | EXECUTE | remaining qualification only | **PRODUCTION_DELTA=NONE**

## Disposition

**TERMINAL_DISPOSITION = D2**
`OPD01_C9_C1_CONTINUATION10_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

The reproduced F6_12 scope-discard qualification-model defect is CORRECTED and the
SAME real production witness now compares GREEN against the corrected compiled row.
The remaining mandatory qualification rows, the mutation/control matrix, the
canonical scoped gate, the affected CQ renewal and the host gates are **NOT
EXECUTED** in this session. The root work-ledger item is deliberately LEFT
UN-ATTESTED (the ACT forbids root attestation except for D1).

## W0 — custody (discovered values)

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `32c4f8bcba876a4fa76959552db587d09b91f928` |
| ENTRY tree | `2708091bf68965d6cf4bc2ddc328bc0ec421d616` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| porcelain | clean (no tracked/staged dirt) |
| active Git operation | none |
| preserved | `stash@{0}` `SEP01-baseline-vscode`; 4 foreign prunable worktrees |

Frozen participant bytes verified byte-exact (all 6), with ONE path correction:
the two test participants live at `apps/vscode/src/sdk/__tests__/` (the ACT text
says `.../tests/`). Hashes match at the actual path:

- `opd01c9c1c9.f6-marker-correspondence.test.ts` `b99cf588…`
- `vitest.config.opd01c9c1c9.ts` `245dff71…`
- `opd01c9c1c8.harness.dfy` `bfcdf6c5…`
- `opd01c9c1c8.w3b.expected-rows.json` `10acfcb8…`
- `opd01c9c1c7.composed-owner-lifecycle.dfy` `ac31f68d…`
- `opd01c3c8.terminal-admission-atomicity.test.ts` `1577e4e4…`

Runtime closure verified byte-exact (all 5): SdkController `93eb2095…`,
sdk-session-event-coordinator `33b276c0…`, sdk-task-start-coordinator

## W2/W3b milestone 1 — F6_12 scope-discard correction (EXECUTED, GREEN)

### The corrected relation (qualification-only, versioned over immutable predecessors)

`tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy`
includes the frozen C7 model **byte-exact**. The frozen `C4.ComposedRelease`
conflated invalid scope/authority with blocker retention; the real production
`SdkSessionEventCoordinator.reevaluateDeferredContinuation()` discards first:

| # | production branch | corrected relation |
| --- | --- | --- |
| 1 | `!marker` | no-op |
| 2–5 | absent active session / sessionId / taskId / epoch mismatch | DISCARD marker |
| 6 | `ownerGeneration != acceptedOwnerGeneration` | DISCARD marker |
| 7 | phase ∈ {resumable, error, completed} | DISCARD **before** blocker |
| 8 | owner still running | RETAIN |
| 9 | unattributable running job | RETAIN (fail closed) |
| 10 | unresolved containment failure | clear + publish `resumable` once |
| 11 | eligible | marker-derived release, once |

`DiscardMarker` preserves EVERY other field and changes only the marker. It
deliberately does NOT reuse `C8.Release` for a same-generation marker (that
increments the raw stamp and overwrites phase/cause — publication, not discard).

`ReleaseContext` fields are source-mapped predicates; no scope equivalence was
invented. `ComposedStep10` dispatches `IRelease10` through `Release10`, so the
compiled harness EXECUTES the corrected relation (no lemma/helper bypass).

### Fresh verification / audit / build / run (this session)

| Command | Exit | Result |
| --- | --- | --- |
| `dafny verify opd01c9c1c10.composed-owner-lifecycle.dfy` | 0 | 22 verified, 0 errors |
| `dafny verify opd01c9c1c10.harness.dfy` | 0 | 11 verified, 0 errors |
| `dafny audit opd01c9c1c10.composed-owner-lifecycle.dfy` | 0 | 0 findings |
| `dafny audit opd01c9c1c10.harness.dfy` | 0 | 0 findings |
| `dafny build --target:js --output /tmp/opd10-scratch/opd01c9c1c10 …harness.dfy` | 0 | 11 verified |
| `node /tmp/opd10-scratch/opd01c9c1c10.js` | 0 | 47 rows |

Compiled artifact identity: `/tmp/opd10-scratch/opd01c9c1c10.js`
sha256 `fa6313715d9611034a6f60e8b0c3318dcd3e29af461972d3e901a7a3e5074989`.
Toolchain: Dafny 4.11.0; Node `v26.0.0` (host Homebrew — NOT the historical
v22.22.3; recorded truthfully in the fixture). Run required
`NODE_PATH=tools/formal-verification/node_modules` for `bignumber.js`.

### Same real witness GREEN

`runScopeInvalidDiscardScenario()` drives the SAME seam the C9 retained-RED used
(legitimately deposited Q5 marker independently brought out of scope by swapping
the active session; then the REAL `reevaluateDeferredContinuation`).

- `OPD01C9C1C10_F6_12_MISMATCHES=[]` against `F6_12_SCOPE_INVALID_DISCARD`
  (`markerBound=false|markerInterrupted=none|markerGen=-1|markerOcc=-1`)
- pre/post boundary identical: `phase=streaming, seq=2,
  writerId=session-event-pending-prompt-submitted, cause=null`
- NO terminal settlement; only the CONTROL pending-prompt publication; `eff=0`
- Positive control: compiled `F6_13_VALID_BLOCKER_RETAIN_CONTROL` keeps the
  marker (`preMarker=true|postMarker=true`), and the REAL A2b production retain
  row `F6_4_RETAIN_BLOCKER` is conserved — a blanket discard cannot pass.

Test run: 5 files, **36 tests passed**, including the conserved 10-row A2b/A2d
real comparison (`OPD01C9C1C9_MISMATCHES=[]`, `COMPARED_ROWS=10`).

`8b051b1d…`, C9 F2 discriminator `e1ee786e…`, opd01c3 vitest config
`c4f1bdf4…`. C9 `SHA256SUMS` present (11 entries). **PRODUCTION_DELTA=NONE** —
no production/runtime file was modified.

## NOT EXECUTED (exact outstanding work)

- F6 remaining: ordinary/straggler release, completion-barrier requested/applied/control
  witnesses, Error projection, authoritative-phase straggler discard on the real seam.
- P1 publication-classifier correction (writer/context-driven authority instead of
  `isTerminalAuthorityPhase`), exact per-occurrence multiplicity.
- F3 / F4 / F5 / F1 real fixture rows (terminal rejection/translation occurrence,
  Error semantics, legal A->B->C duplicate effective-vs-raw, queued successor via
  `PendingPromptsController`).
- M1-M6 subvariants + inherited mutants + corruption controls + exact restore.
- Canonical scoped gate:
  `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`;
  OPD_TARGET registration, C5-C5 correspondence manifest, affected CQ renewal.
- Targeted lint, `git diff --check`, `check-repository-hygiene.ts`,
  extension-typecheck.

## Ledger

Root left UN-ATTESTED (blocked). Blocked prerequisites recorded through the
incumbent ledger mechanism. Historical ledger NOT reopened; C9 terminal-completed
attestation NOT inherited as D1.

`ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED`
`LIVE_QUALIFICATION=PENDING_OPERATOR`
