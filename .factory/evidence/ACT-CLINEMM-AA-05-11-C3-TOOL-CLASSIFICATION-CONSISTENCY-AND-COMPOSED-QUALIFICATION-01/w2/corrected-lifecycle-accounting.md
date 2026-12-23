# W2 — Corrected lifecycle accounting (C2 measurement defect corrected)

## The C2 label defect (P1)
C2 labeled the count of `awaiting_approval` phase WRITES as `committedWaits`. Those are RAW
phase writes, not established distinct committed waits. C2 observed 2 raw writes per single
approval occurrence and reported "distinct committed waits = 2", overcounting.

## Corrected accounting (this ACT, executed at the real composed seam)
`apps/vscode/src/sdk/aa0511c3.classification-consistency.witness.test.ts` (RED-3) drives the
real `SdkInteractionCoordinator` + `SdkMessageCoordinator` + `createTaskProxy` with the
production `shouldAutoApproveTool → isToolAutoApproved` wiring and reports the fields
separately with honest observability:

| Field | Value (inspect_json, readFiles=true, no repair) |
| --- | --- |
| publications (real `type:"ask"` card appended by coordinator) | 1 |
| rawAwaitingApprovalPhaseWrites (`setTurnPhase("awaiting_approval")` count) | 2 |
| distinctCommittedWaits (correlated, occurrence-identified lifecycle transitions) | UNKNOWN |
| terminal result (resolved approval promise) | approved=true |

`distinctCommittedWaits` is reported UNKNOWN rather than 2: the incumbent observation seam
(`setTurnPhase`) carries no occurrence identity, so distinct committed waits are NOT independently
observable there and are NOT inferred from the raw write count. This corrects the C2 overcount
and avoids double-counting raw writes.

## Field separation (per contract §4)
- user selection / initial consent — UNMEASURED separately (incumbent workspace readFiles
  authority held fixed, not an extra interaction counted here).
- publication — 1 (observed).
- response — yes settled (approved=true).
- actual admission — the coordinator resolved approved; admission is the incumbent runtime's
  concern and is a terminal `approved=true` at this seam.
- terminal / error — approved=true, no error.
An unresolved wait is not reported as an observed terminal result.

## Effect on the C2 scoreboard conclusion
The prior 14/14 harness scoreboard (afterPublications=1, strictDecrease=false) stands; only the
mislabeled `committedWaits` field is corrected. With no repair, the AFTER route still requires
1 publication + 2 raw phase writes (distinct committed waits UNKNOWN) — NO_MEASURED_DELTA.
