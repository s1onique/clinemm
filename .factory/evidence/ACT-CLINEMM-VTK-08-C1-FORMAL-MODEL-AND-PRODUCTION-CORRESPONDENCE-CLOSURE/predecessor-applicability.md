# VTK-08-C1 — G03 predecessor applicability and conserved regressions

ACT_ID=ACT-CLINEMM-VTK-08-C1-FORMAL-MODEL-AND-PRODUCTION-CORRESPONDENCE-CLOSURE
Subject: HEAD a4e0268ebb1d4c554f66ac3da4f898d536020a8b, tree 5954d737511da15b6356299af17a30bf16c0a0f8.

Purpose: bind each reused predecessor contract identity to a source-verified applicability
statement for the VTK-08-C1 bounded deferred-admission contract, and record the focused
applicable regression result. This is NOT a re-proving of the predecessor projects.

## Bound predecessor identities (model/contract digests at subject)

| Predecessor | Identity (file @ sha256) | Source-verified applicability |
|---|---|---|
| VTK-05 containment/observation authority | `tools/formal-verification/verification/vtk05.background-delivery-authority.dfy` @ `0f059ca89bff025329135717391eee272c0726a506b1df5ad1c82d1ace658507`; harness `harness_vtk05_correspondence.dfy` @ `8b95a0c4...` | AUTHORITY CITED IN THE SETTLEMENT PRODUCER: `apps/vscode/src/sdk/background-notify-coordinator.ts:3368,5939,8261` cite `ACT-CLINEMM-VTK-05-C3-CONTAINMENT-AUTHORITY-REPAIR-AND-EXECUTED-...`; that coordinator is the producer of `unconsumedOwnedTerminalJobIdsForOwner`/`unconsumedTerminalCountForOwner` consumed at coordinator L3463/L3496. |
| VTK-06 local receipt consumption | model `vtk06.local-receipt-consumption.annotated-source.ts` @ `81ee8446a007e8463a449b68002a80ce72463767341011341ab9f62861e59723`; harness `harness_vtk06.dfy` @ `7544227a...`; frozen contract `contracts/vtk06.contracts.frozen.txt` @ `ff42202a...` | APPLICABLE by contract reuse of the receipt-vs-settlement distinction (CP04/CP06 "receipt/delivery != authoritative settlement") and by shared production source `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts`. |
| DEV-03 deterministic-execution verification | cited in `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts:114,205,911,963` and `obligation-verification-settlement.ts:247,274,294` | APPLICABLE only as the evidence-validity/freshness authority referenced by the local qualification contract; no admission-seam citation found in `sdk-session-event-coordinator.ts` (applicability LIMITED). |
| VCC-03I-R completion-intent conservation | model `vcc04b.completion-intent-lifecycle.dfy` @ `5528dc2d8cee68275be312ba2c2239c6748356a7ee30bc4081976a0bf5cc5674`; strict witness `apps/vscode/src/sdk/__tests__/completion-intent-conservation-vcc03ir.strict.test.ts` | DIRECTLY APPLICABLE: `sdk-session-event-coordinator.ts:3946,3982,4093,6540,7085,7167,7186` cite `ACT-CLINEMM-VCC-03I-R` at the admission re-register (keeping `marker.completionAuthorityRow`) and second commit site — the CP10 held-candidate conservation contract. |
| EAC-TOCA / VTK-TOCA terminal authority & committed handoff | `vtk_toca.terminal-authority.dfy` @ `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`; harness `vtk_toca.execution-harness.dfy` @ `0619be4c...` | APPLICABLE: `sdk-session-event-coordinator.ts:1229,3613,4197,4994,5205,5683` cite `ACT-CLINEMM-EAC-TOCA` at the deferred-admission and successor-admission-generation boundary; `background-notify-coordinator.ts:428,4126,4215,5685,5785` cite EAC-TOCA-C3/C4 at the settlement producer. |
| VTK-07 composition / multi-target authorization | `vtk07.multi-target-authorization.annotated-source.ts`, `vtk07.composition-lemmas.dfy`, `contracts/vtk07.contracts.frozen.txt` | WEAKLY APPLICABLE to this deferred-only theorem (multi-target aggregation is not the deferred-admission relation); bound for inventory completeness only. |

## Focused applicable regression executed

Command: `bash tools/formal-verification/qualify.sh --kernel local-receipt-gate`
(VTK-06 pre-observation local receipt gate, the predecessor whose receipt/settlement
distinction CP04/CP06 reuse), with `node` v22.23.2 (nix) and `bun` 1.4.4.
Result: see the terminal log capture recorded in the item checkpoint
(log `/tmp/vtk08c1_g03_receipt_gate.log`, plus the command-job terminal observation).

## Scope limitation

Conserved predecessor results are reused ONLY with matching subject/contract and the
source-verified applicability cited above. No predecessor project was re-proved here, and
no predecessor result is promoted to a VTK-08-C1 theorem or V1/V2/V3 claim. G05 (formal
proof), G06 (correspondence), G07 (mutations), G08/G09 (canonical qualification) remain
NOT_EXECUTED / unestablished.
