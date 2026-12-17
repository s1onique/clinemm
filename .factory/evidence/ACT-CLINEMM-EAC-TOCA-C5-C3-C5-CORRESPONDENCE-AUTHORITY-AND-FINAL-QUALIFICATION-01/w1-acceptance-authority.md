# W1 — correspondence acceptance authority and static gates

## 1. Executable RED at the REAL canonical validator

Committed `18982782d` — tests added to `tools/formal-verification/gate/vtk-qualify.test.ts`
(`TOCA-C5-C5` block). Raw log: `raw/w1-parent-validator-red.log` (exit 1, 43 pass / 5 fail).

Fixtures submit a **disposable correspondence receipt** to the real
`validateTocaHandoffGateReceipt` carrying every currently required marker
(`VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS`, `MODEL_SHA256`, `BRIDGE_EXIT=0`,
`EVIDENCE_CLASS=REAL_PRODUCTION_SEAM`, `GATE`) plus the CURRENT subject digests
(`BRIDGE_SHA256`, `BRIDGE_CONFIG_SHA256`), with **no established rows** and, separately, a strict
subset. Control: the complete roster receipt.

| Observed on unmodified entry (`78fec2494`) | Result |
| --- | --- |
| Receipt with every marker, ZERO rows, row keys omitted | **ACCEPTED** (returned a 64-hex digest) → RED |
| Receipt with a STRICT SUBSET of the 12-row declared roster | **ACCEPTED** → RED |
| Unexpected / duplicate / PARTIAL row | accepted → RED |
| Contradictory NOT_ESTABLISHED roster | accepted → RED |
| Stale GATE_SHA256 / TYPECHECK_PROJECT_SHA256 / missing nonce | accepted → RED |
| Positive control (complete roster) | accepted (as intended) |
| Nonzero producing child with PASS receipt | rejected at `TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION` |

The P0 claim is therefore REPRODUCED at the actual validator boundary, not inferred from absence of a
reported failure. The defect is an **acceptance-authority defect** (incomplete correspondence admitted),
not a production failure.

## 2. GREEN — canonical contract enforced (`abd460e4c`)

Raw log: `raw/w1-parent-validator-green.log` (exit 0, 51 pass / 0 fail).

### 2.1 Authoritative roster (`tools/formal-verification/gate/kernels.ts`)

`TOCA_HANDOFF_CORRESPONDENCE_ROWS` — 30 rows, one per original contract obligation, each with
`obligation`, `cases` (exact composed-witness test identities) and `scope` (`COMPLETE` / `PARTIAL` /
`UNWITNESSED`); `TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS` derived from it; the correspondence gate's
`carriesRows` is that roster; markers add `TYPECHECK_EXIT=0` and `WITNESS_IN_PROGRAM=YES`.

| Row | Scope today | Mapped witness case(s) |
| --- | --- | --- |
| L01 | COMPLETE | C01-C07 same-run composed witness |
| L02 | UNWITNESSED | — (W2) |
| L03 | COMPLETE | C08-C12 negative handoff authentication |
| L04 | UNWITNESSED | — (W2: L04/R01 successor fencing + progress) |
| L05 | UNWITNESSED | — (W3: L05/R06 exhaustion presentation) |
| L06 | UNWITNESSED | — (W3: L06/R05 intervention) |
| L07 | COMPLETE | C01-C07 + incident-shaped continuation |
| L08 | COMPLETE | C08-C12 |
| R01 | UNWITNESSED | — (W2) |
| R02 | COMPLETE | C01-C07 |
| R03 | COMPLETE | C08-C12 |
| R04 | UNWITNESSED | — (W2: capacity eviction + re-observation) |
| R05 / R06 / R07 | UNWITNESSED | — (W3) |
| D01 / D04 / D05 / D07 / D08 / D09 | UNWITNESSED | — (W2/W3) |
| D02 | COMPLETE | C01-C07 |
| D03 | PARTIAL | C08-C12 only (missing fact / wrong invocation / aborted paths outstanding) |
| D06 | PARTIAL | C01-C07 + continuation (SEQUENTIAL only; batch/out-of-order outstanding) |
| Q03 | COMPLETE | all three composed cases |
| Q04–Q08 | UNWITNESSED | — (W2/W3) |

No row is admitted as PASS on a PARTIAL or UNWITNESSED scope.

### 2.2 Acceptance rules (`tools/formal-verification/gate/vtk-qualify.ts`)

`validateTocaHandoffCorrespondenceRoster` plus the extended correspondence branch:

- absent/empty `ROWS_ESTABLISHED` → `TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER`;
- `ID=PARTIAL` / qualified verdict token → rejected;
- unexpected row, duplicate row, missing required row, sequence drift → rejected;
- `ROWS_NOT_ESTABLISHED` must be `NONE` → any named unestablished row is rejected;
- receipt-key whitelist: a PASS receipt may carry only the declared producer keys and `CASE_*` bindings
  (a contradictory `ROW_FAILED=…` marker beside PASS is rejected at `TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT`);
- dynamic binding of `TYPECHECK_PROJECT_SHA256`, `GATE_SHA256` (producer bytes) and a 32-hex
  per-invocation `INVOCATION_NONCE` in addition to model/bridge/bridge-config digests.

Independent (non-tautological) expectation: the test declares the contract roster from the ACT text
(L01–L08, R01–R07, D01–D09, Q03, Q04, Q05, Q06, Q07, Q08) and asserts registry identity equality, that
PARTIAL/COMPLETE rows name ≥1 case and UNWITNESSED rows name none, and that every named case identity
occurs verbatim in the canonical bridge source.

### 2.3 Case-derived evidence, not static verdict strings

Producer `vtk_toca.committed-handoff.correspondence.ts` now calls the new pure module
`vtk_toca.committed-handoff.case-index.ts::buildCaseIndex` over the FRESH Vitest JSON of the invocation:

- only files whose resolved path **is** the canonical bridge count (a same-titled case in another file is
  reported as `nonCanonicalFiles` and never establishes a row);
- the exact title must be the identity inside the reported `fullName` and `status` must be `passed`
  (skipped/failed do not establish);
- duplicate identities in the canonical bridge are reported;
- every case identity referenced by the roster must have PASSED, or the gate fails by name;
- the emitted PASS receipt carries `CASE_NN=<title>` bindings, `TYPECHECK_PROJECT_SHA256`, `GATE_SHA256`,
  `INVOCATION_NONCE`, and `ROWS_NOT_ESTABLISHED=NONE` (or the named list on FAIL).

Controls: `PRODUCER CONTROL` in the gate suite exercises wrong-file same-title, duplicate, skipped,
failed, wrong-fullName and missing cases at the real `buildCaseIndex` boundary.

### 2.4 Real static checking + negative control

The producer runs two SEPARATE compilers:

1. `tsc -p tsconfig.c5c3c1.json --noEmit` → real semantic checking (must exit 0);
2. `tsc -p tsconfig.c5c3c1.json --noEmit --listFilesOnly` → program inclusion only (must list the witness).

Executed control (`CONTROL: a disposable SEMANTIC type error…`): a temp project with
`export const n: number = "not-a-number"` exits non-zero with `TS2322` under `--noEmit`, while
`--noEmit --listFilesOnly` exits 0 and reports no diagnostic — proving listing cannot substitute for
checking.

### 2.5 G01 positive control repaired (`vtk_toca.committed-handoff.mutants.ts`)

The former control used `rejectedWith(..., "never")`, which counted *any* throw as acceptance. It is
replaced by a successful-return assertion: the validator must RETURN the 64-hex receipt digest and any
throw fails the control by name (`G01_POSITIVE_CONTROL=FAILED`).

## 3. Fresh producer invocation (honest fail-closed verdict)

Raw: `raw/w1-correspondence-run.stdout`, run dir `w1-correspondence-run/`.

| Observation | Value |
| --- | --- |
| bridge (vitest, canonical config) | exit 0, 3 tests passed |
| `tsc --noEmit` | exit 0 |
| `tsc --noEmit --listFilesOnly` | exit 0, `WITNESS_IN_PROGRAM=YES` |
| receipt | `VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL`, exit 1 |
| ROWS_ESTABLISHED | L01, L03, L07, L08, R02, R03, D02, Q03 (8) |
| PARTIAL | D03, D06 |
| ROWS_NOT_ESTABLISHED | L02, L04, L05, L06, R01, R04, R05, R06, R07, D01, D04, D05, D07, D08, D09, Q04, Q05, Q06, Q07, Q08 (20) |

Exit 1 is the **correct** fail-closed verdict of the repaired contract: the acceptance authority no
longer admits an incomplete roster, and the named gaps are the W2/W3 obligations.

## 4. Source identities (this ACT's W1 delta)

| File | SHA-256 |
| --- | --- |
| gate/kernels.ts | `df41bef69343a8ce5998d3ee6a69fb8f2e8e9154c367325d449f4bcce1a22998` |
| gate/vtk-qualify.ts | `518bcd30b35439d6224692e1bd84cb4e04d3d3f664a805c9247fde34057678be` |
| verification/vtk_toca.committed-handoff.correspondence.ts | `355e1d013d8cd4c56c851a9b6236fe91e852ddcfc56842f501ffeefc0981a6f2` |
| verification/vtk_toca.committed-handoff.case-index.ts | `2b9aed25ab6a1846938fb285ac4367cef9074ebee239fc3bf7f90b5d61d5996d` |
| verification/vtk_toca.committed-handoff.mutants.ts | `e429ccec74a50bf3068dd99a919c4e5150bd4e9eff6462edffea800b16b0437f` |

The V2 model, the composed witness bridge and the C4 Vitest config/tsconfig are UNCHANGED by this
delta (their frozen SHAs are recorded in `w0-admission.md`). Formal proof, mutation campaign and the
canonical target were therefore NOT re-executed in W1 — the frozen model bytes did not change.
