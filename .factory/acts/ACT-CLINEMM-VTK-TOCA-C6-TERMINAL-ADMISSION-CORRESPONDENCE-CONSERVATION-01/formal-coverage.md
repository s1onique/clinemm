# Formal coverage — ACT-CLINEMM-VTK-TOCA-C6-TERMINAL-ADMISSION-CORRESPONDENCE-CONSERVATION-01

The change is **fixture-only** (test chronology). No production runtime semantics, guards, gate parsers, frozen contracts or formal theorem sources were changed. The TOCA model and harness are byte-unchanged (`MODEL_SHA256=fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`, `HARNESS_SHA256=0619be4c3f4249ea202f9f81164f0758e42366e8a8ca1fac9884402d710b12ad`). No new semantic Dafny theorem was required because the conserved obligations are unchanged and re-verified on the unchanged proofs.

## Conserved obligations -> affected producer/consumer bridge

| Obligation (frozen) | Where proved / enforced | Affected bridge witness | Conservation evidence |
| --- | --- | --- | --- |
| Accepted-owner terminal admission: an identified terminal is admitted only against the independently bound owner; anonymous / stale / foreign terminals are refused before translation and current-owner mutation | OPD `opd01c3c8.terminal-admission-atomicity.dfy` (`FA1`), `opd01c3c3.terminal-application-authority.dfy`; production `sdk-session-event-coordinator.ts` (`isTerminalOccurrenceAuthorized`, C8 admission boundary) | C01 `SCN_C01_GENERATION_FENCE`; C03 `SCN_C03_INTERVENTION_PUBLICATION`, `SCN_C03_NEW_EPISODE_ADMITS` | OPD C7/C8 route 30/30 PASS incl. C8 `A1a/A2a/A2c/A3` refusal rows; negative controls (anonymous + mismatched) refused with 0 publication; OPD formal 76/77 (all authority/SEAM rows PASS) |
| TOCA current-generation intervention publishes exactly once; stale/foreign generation/owner cannot publish; duplicate publication is idempotent; genuine new episode admits fresh publication | TOCA `vtk_toca.terminal-authority.dfy` (130 verified obligations); `vtk_toca.correspondence.roster.ts` | C01, C03 bridges (same scenarios) | `VTK_TOCA_CORRESPONDENCE=PASS exact=true`, 22/22 scenarios, 162/162 steps, `EXACT_ORDERED_EQUALITY=EXACT`, `CONTROLS_DETECTED=7/7`, `GATE_CONTROLS_DETECTED=7/7` |
| Producer/adaptor run-identity contract (`turn-started.snapshot.runId` -> `iteration_start.runId`; `run-finished.result.runId` -> `done.runId`) | `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` (unchanged) | fixture `bindAcceptedOwnerStart` / `attemptCompletionWithBarrier(h, runId)` deliver the same run identity | real coordinator ingress used; discriminator PASS (`w1-causal-discriminator.log`) |
| TOCA model/mutation roster integrity (130 verified obligations, audit 0 findings, 13 mutants) | `vtk_toca.formal-verify.ts`, `vtk_toca.mutants.ts` | none (unchanged) | `VTK_TOCA_FORMAL_VERIFY=PASS` (verified=130, AUDIT_FINDINGS=0, NO_BYPASS_STATIC_SCAN=CLEAN); `VTK_TOCA_MUTANTS=PASS killed=10/10` |

## Uncovered / unobservable formal scope

- No production or formal source was modified, so no formal theorem was added or weakened.
- The single OPD formal row that did not pass (`A02 production:agent-runtime` manifest mismatch) is **pre-existing, out-of-scope HAA-04-03-C4 drift** (`agent-runtime.ts` changed by `cf91c683d` after the OPD manifest `6d3fce1be`); `agent-runtime.ts` is unmodified by this ACT and HAA-04 must not be reopened. It is unrelated to the fixture-only change and to the TOCA correspondence witnesses.
- The full canonical adversarial VTK qualification (including the VTK-03 normalization campaign 3/3) was not re-run by the agent in this session; it is delegated to the operator's manual packaging run.
