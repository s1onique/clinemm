# ACT-CLINEMM-VTK-08-C8-C1 — K06 production-mutation detail integrity controls

Class: **SYNTHETIC validator control** (an injected producer fixture that writes
deterministic receipt/detail bytes and reports a controlled zero exit). It is
**not** a new real mutation campaign: the canonical positive is the fresh real
producer run recorded in `logs/layers/`.

Boundary exercised: the ACTUAL production-layer acceptance path —
`executeVtk08ExternalGate(target, productionGate, outDir, fixtureRunner)` in
`tools/formal-verification/gate/vtk-qualify.ts`. There is no test-only copy of the
acceptance condition.

Held FIXED across every case so K06 is the only discriminator: valid subject
(`a*40` / `b*40`), correct `VTK08C7_MODEL_SHA256` and `VTK08C7_GATE_SHA256`
markers, the full registered variant roster
(`M01,M02,M03,M04,M05,M06,M07,M07-per-job,M08`), `MUTANTS_KILLED=9/9`,
`PRODUCTION_BASELINE=PASS`, `PRODUCTION_RESTORED_POSITIVE=PASS`,
`PRODUCTION_MUTATION_LAYER=PASS`, the registered detail filename, and a
controlled `status: 0` child exit.

| ID | Input | Expected | Observed RED (pre-correction) | Observed GREEN (post-correction) |
| --- | --- | --- | --- | --- |
| K06-A | actual detail bytes + matching SHA-256 | ACCEPT | ACCEPT (matching positive control) | ACCEPT |
| K06-B | same detail, different but syntactically valid 64-hex digest | REFUSE at integrity boundary | **ACCEPT** (defect) | REFUSE `VTK08_PRODUCTION_DETAIL_INTEGRITY` |
| K06-C | correct receipt; one detail byte mutated after hash generation | REFUSE | **ACCEPT** (defect) | REFUSE `VTK08_PRODUCTION_DETAIL_INTEGRITY` |
| K06-D | correct receipt; detail missing / a directory / symlink resolving outside the invocation-owned output directory | REFUSE | **ACCEPT** (defect) | REFUSE `VTK08_PRODUCTION_DETAIL_INTEGRITY` |
| K06-E | only the terminal newline added or removed | REFUSE | **ACCEPT** (defect) | REFUSE `VTK08_PRODUCTION_DETAIL_INTEGRITY` |
| K06-F | restore the original exact bytes and receipt | ACCEPT | **ACCEPT** without ever refusing the damaged state (defect) | REFUSE damaged, then ACCEPT restored |

## Observed runs

* RED — `logs/k06-red.log`: `bun test tools/formal-verification/gate/vtk-qualify.test.ts`
  on the UNMODIFIED gate source, `exit=1`, `Ran 83 tests`, 6 failures, each
  `Expected: "VTK08_PRODUCTION_DETAIL_INTEGRITY"` / `Received: null`.
* GREEN — `logs/k06-green.log` (post-correction working tree) and
  `logs/gate-suite-committed.log` (committed subject
  `d90d9298a5563fe67e4f96c2b06f612dc6d865f9` / `36e1411cbff4563ca20bdf126cb7cf87225c59f0`):
  `exit=0`, `83 pass / 0 fail`.

## Conserved incumbent controls

The 77 incumbent controls (RED01–RED09, VTK-RID-C3, VTK-TOCA, VTK-08-C7 K01–K08,
including the malformed-digest control `VTK08C7_PRODUCTION_DETAIL_SHA256=not-a-digest`)
remain passing — 77 incumbent + 6 new = 83. The malformed-digest control is
conserved as a SYNTAX refusal; K06-B adds the MISSING semantic refusal (a
well-formed digest that is not the digest of the actual bytes).

## Real post-write hash check (W3)

Executed against the actual producer detail bytes, not a fixture:
`shasum -a 256 logs/layers/production-mutants-detail.txt` =
`4aed454e7b3d00f0c684aed8a5009b9fcb3a584985f92bc7283c330a8a490deb`
= `VTK08C7_PRODUCTION_DETAIL_SHA256` in
`logs/layers/production-mutants-receipt.txt`. The artefact is 13434 bytes and its
last byte is `0x0a`; the digest covers exactly those stored bytes, including the
terminal newline that the pre-correction receipt digest had excluded.
