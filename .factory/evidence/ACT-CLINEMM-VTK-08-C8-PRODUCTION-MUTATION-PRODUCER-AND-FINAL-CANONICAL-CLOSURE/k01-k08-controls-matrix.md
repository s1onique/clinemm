# ACT-CLINEMM-VTK-08-C8 — K01–K08 exact-subject binding controls

Canonical gate suite: `bun test --timeout 60000 tools/formal-verification/gate/vtk-qualify.test.ts`
Result on the committed subject: **77 pass / 0 fail** (log: `logs/gate-suite.log`).
The C7 71-test baseline is conserved and extended by the C8 exact-subject controls.

## Controls (real validator function `validateVtk08GateReceipt` / `executeVtk08ExternalGate`)

| ID | Control | Observed |
| --- | --- | --- |
| K01 | missing required producer / layer / case / variant (incl. `M07-per-job`) | K01=REFUSED (absent producer => `VTK08_REQUIRED_GATE_MISSING`; missing case => `VTK08_EXTERNAL_GATE_RECEIPT`; production roster without `M07-per-job` => `VTK08_EXTERNAL_GATE_RECEIPT`) |
| K02 | wrong / missing / unavailable HEAD or tree, zero / stale / foreign subject, stale digest | K02=REFUSED (`VTK08_SUBJECT_MISMATCH`, `VTK08_SUBJECT_IDENTITY`; 40-zero, `UNAVAILABLE`, malformed and absent tree all refused; stale roster digest refused) |
| K03 | malformed / truncated / incomplete receipt, unclassified variant | K03=REFUSED (`VTK08_EXTERNAL_GATE_RECEIPT`; zero exit without a fresh receipt refused) |
| K04 | duplicate / substituted identity cannot satisfy the roster | K04=REFUSED (`parseRidReceiptStrict` rejects duplicate keys; roster equality is positional) |
| K05 | contradictory Vitest exit / case count, non-zero child, signal/timeout, surviving mutant | K05=REFUSED (`VTK08_EXTERNAL_GATE_EXECUTION`, `VTK08_WITNESS_CASE_ROSTER`, `VTK08_EXTERNAL_GATE_RECEIPT`; production `8/9` refused) |
| K06 | tampered evidence / unbound self-reported aggregate | K06=REFUSED (forged suite roster => `VTK08_WITNESS_CASE_ROSTER`; unbound detail digest => `VTK08_EXTERNAL_GATE_RECEIPT`) |
| K07 | restored true complete positive, all layers fresh, independently bound to the same committed subject | K07=FRESH_REAL_PRODUCERS_POSITIVE |
| K08 | existing targets / default CLI / classifier behaviour conserved | K08=CONSERVED (unknown target => `MANIFEST`; incumbent suites pass) |

## K07 — the REAL positive (not a fixture)

Command: `bash tools/formal-verification/qualify.sh --target vtk-08-completion-admission`
(fresh run dir `/tmp/vtk08c8-campaign/canonical/run1`, receipt
`canonical-receipt.txt`; log `logs/canonical-target-run1.log`).

```
PASS  [VTK08_SUBJECT_IDENTITY] head=e01076168459d987bc0ffdc51f6327220b447f78 tree=8ed267339d3df758fe33913e1d3f8cfac72890b0
PASS  [VTK08_MODEL_IDENTITY] sha256=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6
PASS  [VTK08_PROOF_AUDIT] static no-bypass scan clean
PASS  [VTK08_PROOF_AUDIT] dafny audit clean
PASS  [VTK08_PROOF_VERIFICATION] verified=67 (budget 120s)
PASS  [VTK08_EXTERNAL_GATE] witness-correspondence executed fresh exit=0 receipt=d63356c1e38ae083
PASS  [VTK08_EXTERNAL_GATE] model-mutation executed fresh exit=0 receipt=d856212e2c2ac3e7
PASS  [VTK08_EXTERNAL_GATE] production-mutation executed fresh exit=0 receipt=7ed6f73d3f9b104d

VTK08_QUALIFICATION_VERDICT=PASS
```

The three producers were executed FRESH by the gate itself; each receipt was
validated for exact HEAD/tree equality against the invocation subject
`e0107616… / 8ed26733…`, and the subject was re-asserted unchanged before the
verdict. K07 here is an actual observed run, not a unit fixture.
