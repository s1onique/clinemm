# ACT vtk-08-c5 — mutation and canonical binding ledger

## Mutation controls M01–M08 — NOT_EXECUTED

No isolated mutant campaign was run in this ACT. No mutant copy was created, no scratch baseline
was mutated, and no production working-tree source was touched. The successor model contains the
designated detecting theorems per row (M01→T01/CP02, M02→T02/CP04, M03→T03/CP06,
M04→T04/CP07–08, M05→T05/CP01/09, M06→T06/CP10, M07→T07/CP08/11, M08→T08/CP12), but a theorem
that WOULD detect a mutant is NOT a kill. Row dispositions: M01–M08 = NOT_EXECUTED.

Consequence: G07 = NOT_EXECUTED. This alone prevents D1.

## Canonical registration G08 — NOT_ESTABLISHED (exact missing capability)

Resolved incumbent entry: `tools/formal-verification/qualify.sh` -> `tools/formal-verification/gate/vtk-qualify.ts`
(dispatches kernel/target specs from `tools/formal-verification/gate/kernels.ts`).

Search evidence: `grep -n 'VTK08\|vtk08' tools/formal-verification/gate/*.ts` returns NO match.
The incumbent gate registers VTK-03/05/06/07, VTK-RID and VTK-TOCA targets only. There is no
supported composite VTK-08 registration: binding this qualification would require extending the
gate engine (`vtk-qualify.ts` dispatch and `kernels.ts` target schema), which the ACT's allowed
changes explicitly forbid ("No ... default gate-engine implementation changes").

No alternative "canonical" shell was written outside the incumbent authority. The source-local
receipts (dafny verify, hygiene, check-types, witness regression logs) are preserved in `logs/`
and are NOT represented as a canonical PASS.

Binding controls (missing proof/receipt, wrong subject/tree, malformed receipt, duplicate
substitution, failed verdict, restored positive) were therefore NOT_EXECUTED: they require a
canonical validator that does not exist for VTK-08.

G08 = NOT_ESTABLISHED, G09 = NOT_EXECUTED.
