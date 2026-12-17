# C5-C3-C4 — W2/W3 correspondence producer + mutation campaign (honest partial)

## W2 — production correspondence producer

`tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts`
is the REQUIRED external `correspondence` gate for `toca.committed-handoff-settlement`.
It runs FRESH and FAILS CLOSED on:

- model / bridge / bridge-config / typecheck-project identity drift;
- a nonzero, signalled or unspawnable Vitest bridge;
- a missing or insufficient Vitest JSON report (positive parse of the passed test roster);
- a witness that is NOT in the `tsc -p tsconfig.c5c3c1.json --noEmit --listFilesOnly` program;
- ANY mandatory correspondence row that this execution cannot honestly ESTABLISH.

Executed bridge: `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
via `apps/vscode/vitest.config.c5c3c1.ts` (3/3 tests passed), plus the dedicated
witness typecheck project `apps/vscode/tsconfig.c5c3c1.json` (witness confirmed in program).

### Witness strengthening (this ACT)

Added the real-authority negative-authentication test `C08-C12` to the composed witness
(`composeFixture` gained an optional `autoCommit:false` switch; the real
`BackgroundNotifyCoordinator.commitDeferredCanonicalObservations` authority is exercised
directly). It asserts through REAL production code:

- wrong `toolName` rejected, J not discharged;
- `isError` payload rejected, J not discharged;
- foreign/other job payload rejected, J not discharged, foreign K conserved;
- a re-observed valid committed payload settles J ONCE; a duplicate commit of the same
  identity returns 0 and cannot discharge twice; foreign K conserved.

### Correspondence verdict matrix (real observed result)

Receipt: `raw/w2-correspondence-receipt.txt`, log `raw/w2-correspondence.log`,
Vitest JSON `raw/w2-bridge-vitest.json`.

- ROWS_ESTABLISHED = L01,L03,L07,L08,R02,R03,D02,D06,Q03
- ROWS_NOT_ESTABLISHED = L04,R01,R04  → gate EXIT 1 (fail-closed)
- D06 scope note: SEQUENTIAL status→completion ordering only; parallel/batched NOT executed.

> Not established (mandatory, must block a PASS):
> **L04** (stale predecessor authority / run fencing), **R01** (successor settles,
> stale predecessor rejected), **R04** (real deferred-capacity eviction then eligible
> re-observation + settlement). No synthetic shortcut was substituted for these rows.

## W3 — mutation campaign + gate negative controls

`tools/formal-verification/verification/vtk_toca.committed-handoff.mutants.ts`
(REQUIRED external `mutation-campaign` gate). Receipt `raw/w3-mutants-receipt.txt`,
log `raw/w3-mutants.log`, per-mutant logs `raw/mutant-M0x.log`.

- Positive control: unmutated V2 model verifies (123 verified).
- Semantic model mutants M01–M08 (disposable copies, canonical bytes untouched):
  **MUTANTS_KILLED = 8/8**, each rejected by `dafny verify` with a PROOF-OBLIGATION
  failure (never parse/resolution).
- Canonical-gate negative controls: **GATE_CONTROLS_DETECTED = 4/4**
  (G01 omitted required row; G02 stale model sha; G03 empty verification / missing
  marker; G04 nonzero-exit producer despite PASS text + stale bridge digest),
  with a positive control that the unmutated valid receipt is ACCEPTED.

## Canonical target execution (after W2/W3 producers)

Command (cwd repo root):
`TOCA_HANDOFF_RECEIPT_OUT=<path> bun tools/formal-verification/gate/vtk-qualify.ts --target toca.committed-handoff-settlement`

Observed: `raw/w2-w3-canonical-execution.log` — EXIT 1 (fail-closed):
- model identity PASS, audit clean, 123 verified / 0 errors;
- formal-verify external gate executed fresh exit=0;
- correspondence external gate executed fresh exit=1 → canonical gate reports
  `TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION` naming the outstanding rows L04, R01, R04.

## Honest boundary

This is NOT a D1 qualification. The target is registered, selected and executed by the
canonical gate with real producers; formal proof + mutation campaign PASS, and the
correspondence row matrix honestly reports the remaining mandatory rows that still need
real production-seam cases (L04, R01, R04). Evidence class: REAL_PRODUCTION_SEAM
(provider transport + continuation delivery substituted and disclosed); NOT LIVE.
