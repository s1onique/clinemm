# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-09 — REAL MARKER CORRESPONDENCE AND EXACT QUALIFICATION CLOSURE

2026-12-25 | EXECUTE | qualification only | PRODUCTION_DELTA=NONE

**TERMINAL DISPOSITION: D2 — OPD01_C9_C1_CONTINUATION09_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED**

This session closed the C8 D2 reopen condition on its FIRST deliverable — a real
observed-vs-compiled comparison at the existing C3-C8 A2b/A2d marker witness —
and executed the mandatory fresh Dafny verify + audit + compiled correspondence
of the frozen closure. The remaining mandatory families (F6 corrected model,
F1, F3–F5, M1–M6 mutants, canonical OPD gate, affected CQ receipts, lint) were
NOT executed this session; the exact reopen condition is recorded below.

## W0 — custody (observed)

- Root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- origin `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY_HEAD `5371306610ebc98c8529bf8e42aa148a5e50e623` (C8 final)
- ENTRY_TREE `50be585d909880b0a13cb7119d27aa3838518933`
- `git status --porcelain=v1` empty (clean tracked/staged); no active Git op
- Stash `SEP01-baseline-vscode` preserved; foreign prunable worktrees preserved
- Frozen participants (verified by sha256sum):
  - `opd01c9c1c8.harness.dfy` = `bfcdf6c5c838d5bae919fdbdfaf61eb35405b8c815a16d13e2bba4a10dd26a3a`
  - `opd01c9c1c8.w3b.expected-rows.json` = `10acfcb8324803ec5589413ee801aa920cb53e126d36c7917877b2350c368fb8`
  - `opd01c3c8.terminal-admission-atomicity.test.ts` = `1577e4e46639009228677c97477f161c1746786bcdd06f59ec630d8dd787860d` (never mutated)


## First real A2b/A2d observed-vs-compiled correspondence — GREEN

Witness `apps/vscode/src/sdk/__tests__/opd01c9c1c9.f6-marker-correspondence.test.ts`
(qualification-only extension; the frozen C8 helper head was copied verbatim so
the original file is preserved byte-exact). Route
`apps/vscode/vitest.config.opd01c9c1c9.ts`.

Command: `bunx vitest run --config vitest.config.opd01c9c1c9.ts src/sdk/__tests__/opd01c9c1c9.f6-marker-correspondence.test.ts -t 'F6-A2b'`
→ exit 0, **10 compared rows, 0 mismatches**. Identity problems `[]`.

- **A2b → F6_0..F6_6 (GREEN)** — legitimate B marker deposited under B's admitted
  generation (markerBound=true, interrupted=true, gen=2, occ=1 real B
  occurrence), retained under the still-owned blocker, releases B's own
  Resumable occurrence (eff=1), duplicate re-evaluation is a no-op (eff=1).
- **A2d → F6_9..F6_11 (GREEN)** — deposit at gen=2, supersede advances gen=3
  with displacement=1 (marker retained), obsolete-generation discard clears the
  marker with NO publication.
- Publications observed with committed writer/seq/reason/occurrence: A2b has a
  CONTROL `streaming` activation write plus ONE `TERMINAL_SETTLEMENT`
  `resumable` (writer `session-event-turn-complete-interrupted-resumable`, cause
  `execution_stagnation_exhausted`, occurrence `run_C-uUTbCo`); A2d has only two
  CONTROL `streaming` writes and ZERO terminal settlements (discard published
  nothing).

## Fresh Dafny verify AND audit + compiled correspondence (dafny 4.11.0)

- `dafny verify opd01c9c1c7.composed-owner-lifecycle.dfy` → 5 verified, 0 errors (exit 0)
- `dafny verify opd01c9c1c8.harness.dfy` → 8 verified, 0 errors (exit 0)
- `dafny audit opd01c9c1c7.composed-owner-lifecycle.dfy` → 0 findings (exit 0)
- `dafny audit opd01c9c1c8.harness.dfy` → 0 findings (exit 0)
- `dafny build --target:js` of the frozen harness reproduces byte-identical
  compiled JS `8eed5961f145faa03eaaf514c0c456442c5167aa4362ca529b2ba26047fad3de`;
  `node` run exit 0 → 39 rows, byte-identical to the recorded fixture output.

Custody note (documentary residue, P2): the C8 fixture's own
`identity.harnessSha256` field (`22ee91b2…`) is STALE historical metadata — the
ACT-declared frozen harness is `bfcdf6c5…`. The load-bearing identity holds: a
fresh build of the on-disk frozen harness (`bfcdf6c5…`) reproduces the exact
recorded compiled JS (`8eed5961…`) and identical 39 rows.

## F6_12 known model discrepancy — retained RED

Witness `runScopeInvalidScenario`: a legitimate Q5 marker is deposited, then the
active session sessionId is swapped out of scope while the marker is preserved,
then the REAL `reevaluateDeferredContinuation` is driven. Production explicitly
DISCARDS the out-of-scope marker with NO publication
(`sdk-session-event-coordinator.ts:2320-2328`) → observed markerBound=false,
markerInterrupted=none, markerGen=-1, markerOcc=-1; only 1 CONTROL streaming
write, 0 terminal settlements. The frozen model `F6_12_SCOPE_INVALID_RETAIN`
expected RETAIN (markerBound=true, interrupted=true, gen=2, occ=1) → 4-field
mismatch retained as RED (the test asserts the mismatch is present, exit 0).

This confirms a QUALIFICATION-MODEL defect (not a production defect), requiring
a bounded W2 versioned model correction (a committed discard case with explicit
provenance from old F6_12).

## Short host gates (this session)

- `git diff --check` -> clean
- `cd apps/vscode && bunx tsc --noEmit` -> exit 0 (no ACT-owned diagnostics)

## Exact reopen condition (D2)

Mandatory rows/commands NOT executed - to reopen and reach D1:

1. F6 corrected model: versioned successor correcting F6_12 scope-discard
   (provenance from old F6_12, new corrected case ID), then fresh
   `dafny verify`/`dafny audit` + `dafny build --target:js` + `node` run and
   regenerated expected rows; same witness GREEN.
2. F6_7/F6_8 ordinary deposit/release (`awaiting_followup`), plus the distinct
   `deferredCompletionBarrier` requested/applied/control observation.
3. F1 (queued successor / real pending-prompt producer), F3 (rejected-terminal
   translation occurrence), F4 (real terminal phase authority / Error),
   F5 (stateful A->B->C duplicate effective-vs-raw).
4. P1 inline committed writer/occurrence publication classifier correction.
5. W3c M1-M6 subvariants + inherited mutants + comparator corruption controls,
   exact restore, GREEN rerun.
6. W4 canonical scoped invocation:
   `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`,
   affected CQ receipts, targeted lint.
7. Exact committed-subject ledger settlement + host gates.

PRODUCTION_DELTA=NONE. ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED.
LIVE_QUALIFICATION=PENDING_OPERATOR. No qualified handoff is authorized by D2.
