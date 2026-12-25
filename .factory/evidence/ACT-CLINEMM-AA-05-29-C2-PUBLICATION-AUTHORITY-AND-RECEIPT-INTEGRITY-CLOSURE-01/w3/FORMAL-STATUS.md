# W3 — formal and executable correspondence: NOT DELIVERED (D2)

Toolchain availability was verified: the pinned `dafny` on this host reports
`4.11.0`, matching the C1/parent pin. The formal receipt set was NOT produced in
this ACT:

- no successor model `tools/formal-verification/verification/aa0529c2.*.dfy`
- no fresh `dafny verify` / `dafny audit` logs
- no one-site semantic mutants for C2-F1..C2-F6
- no compiled oracle (`dafny run`) and no expected-row emission from proved
  decision relations
- no strict keyed comparator, no negative-perturbation controls

CONSEQUENCE: the mandatory W3 receipt set of the ACT is UNMET. This alone makes
the disposition D2 independent of the engineering result. The frozen C1 and
AA-05-29 model/harness/evidence bytes were NOT touched and remain intact.

C2 direct correspondence is therefore NOT claimed. The W2 witness DOES emit 33
direct rows from the real production seam (w2/direct-rows.txt) with a frozen
roster and field contract (w2/case-roster.md, w2/case-fields.json); these are
OBSERVED rows, not matched model correspondence, and are reported separately.

REOPEN: author the successor Dafny model for C2-F1..F6, the executable harness,
the mutants and the comparator with negative controls, then run them with the
pinned Dafny and seal the raw logs.
