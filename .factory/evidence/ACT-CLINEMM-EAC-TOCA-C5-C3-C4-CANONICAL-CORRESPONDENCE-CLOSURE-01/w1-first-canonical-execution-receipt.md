# C5-C3-C4 — W1 FIRST canonical execution receipt (honest negative first increment)

## Registration

- Canonical target ID registered: `toca.committed-handoff-settlement`
  (repository naming required no mapping change: the existing TOCA family target is
  `vtk-toca-terminal-authority`; the new target ID uses the dot-form requested by the ACT).
- Registry: `tools/formal-verification/gate/kernels.ts`
  - `TOCA_COMMITTED_HANDOFF_TARGET`, `TOCA_HANDOFF_REQUIRED_ROWS` (L01–L08, R01–R07),
    `TOCA_HANDOFF_REQUIRED_ROWS` ids + `REQUIRED_DECLARATION_COUNT = 68`,
    `TOCA_HANDOFF_MUTANT_IDS = M01..M08`, `TOCA_HANDOFF_GATE_CONTROLS = G01..G04`,
    required external gates: `formal-verify`, `correspondence`, `mutation-campaign`.
- Dispatcher: `tools/formal-verification/gate/vtk-qualify.ts`
  - `qualifyTocaCommittedHandoffTarget`, `tocaHandoffMain` (`--target`),
    `tocaHandoffScopeSelection` + default-roster inclusion in the unscoped `main`.
- Real producer implemented: `tools/formal-verification/verification/vtk_toca.committed-handoff.formal-verify.ts`
  (fresh `dafny verify --verification-time-limit:120` on the V2 model + `dafny audit` + static
  no-bypass scan + required-row declaration roster + gate negative controls; receipt-bound).
- Producer file hashes at this subject:
  - `vtk_toca.committed-handoff.formal-verify.ts`
    sha256 = dae76d8570b638ea982067c17e6ea2a18690ae75ea9e679b07020d58ed33536a
  - `tools/formal-verification/gate/kernels.ts`
    sha256 = 0d75a1aad4e88d69f086775c8b5e1a533e747d44fa1b2ada9b87b4169a74cdb6
  - `tools/formal-verification/gate/vtk-qualify.ts`
    sha256 = 116f466ca30f976054fd1ce65aa8e6785767c8d2c5be345d19e68bcc33e5c8f8

## Canonical command (cwd = repository root)

```
TOCA_HANDOFF_RECEIPT_OUT=<path> bun tools/formal-verification/gate/vtk-qualify.ts \
  --target toca.committed-handoff-settlement
```

Toolchain: dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), bun 1.4.4 (`~/.bun/bin/bun`),
node v26.0.0 (`/opt/homebrew/bin/node`).

## Observed result — EXIT 1 (fail-closed, honest negative)

Raw: `raw/w1-first-canonical-execution.log`, `raw/w1-first-canonical-execution-receipt.txt`

```
PASS  [TOCA_HANDOFF_MODEL_IDENTITY] sha256=36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147
PASS  [TOCA_HANDOFF_PROOF_AUDIT] static no-bypass scan clean
PASS  [TOCA_HANDOFF_PROOF_AUDIT] dafny audit clean
PASS  [TOCA_HANDOFF_PROOF_VERIFICATION] verified=123 (budget 120s)
PASS  [TOCA_HANDOFF_EXTERNAL_GATE] formal-verify executed fresh exit=0 receipt=345a3bfed2ec7113
FAIL  TOCA_HANDOFF_REQUIRED_GATE_MISSING: mandatory external gate 'correspondence' has no
      producer at tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts;
      outstanding required rows: L01,L03,L04,L07,L08,R01,R02,R03,R04,D02,D06,Q03
EXIT=1
```

Interpretation: the target was SELECTED and RESOLVED, the real model proof producer EXECUTED
FRESH (123 verified / 0 errors, audit 0 findings, required-row roster 68 declarations covering
L01–L08 8/8 rows and R01–R07 7/7 rows), and the canonical gate then FAILED CLOSED because the
mandatory `correspondence` producer does not exist yet. The mutation-campaign producer is also
not yet implemented (the dispatcher reports the first missing mandatory gate in roster order).
This is an honest canonical negative — NOT a qualification PASS; no obligation was removed and
no optional shadow target was created.

## Outstanding mandatory rows named by this execution

- correspondence producer: L01, L03, L04, L07, L08, R01, R02, R03, R04, D02, D06, Q03 (and the
  remaining W2 correspondence scope as declared in the registry).
- mutation-campaign producer: M01–M08, G01–G04.

Next: implement the correspondence producer (reusing the C1 composed witness) and the mutation
campaign producer, then re-run the same canonical command.
