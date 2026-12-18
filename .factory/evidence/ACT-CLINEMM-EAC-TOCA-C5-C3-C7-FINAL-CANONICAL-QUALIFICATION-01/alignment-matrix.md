# W1 — ALIGNMENT MATRIX (A01–A09) on the frozen subject

Subject: `QUALIFICATION_SUBJECT_HEAD = 6bee5b8ae5b0b0d9acf32379e823ba2690727ebb`,
`QUALIFICATION_SUBJECT_TREE = 7aed1e7bbc8b32e461baa4b04f4687b365e3a89c`.
Model SHA-256 `c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d`
equals registry `TOCA_HANDOFF_MODEL_SHA`; 147 verified / 0 errors; 68 required declarations.

Evidence classification:
- **CLOSED-BY-EXECUTED-EVIDENCE**: obligation bound to a registered row + exact composed-witness
  case identity executed FRESH on the frozen subject in this ACT (witness 23/23 passed;
  correspondence producer 30/30 rows ESTABLISHED).
- **BOUNDED-LIMITATION**: exercised scope narrower than the obligation prose; recorded, NOT promoted.
- No previously accepted repair was reopened: no new counterexample appeared.

| ID | Issue | Registered obligation / case identity | Disposition | Honest classification |
| --- | --- | --- | --- | --- |
| A01 | Recovery-cycle granularity | Rows `L05`/`L06`/`R05`; cases `L05/R06`, `L05/L06/R05`, `L05/L06/R05-queued`, `SR_LIFECYCLE`, `SR_QUEUED`; model lemmas `L06_NoProgressDecreasesBudget`, `L06_BudgetZeroBecomesExhausted`, `L06_BoundedAutonomousNoProgress`, `L06_ExhaustedStopsAutonomy` verified (F01) | CLOSED-BY-EXECUTED-EVIDENCE for the exercised policy (threshold 5, allowance 2, run ceiling 4) | BOUNDED-LIMITATION: the abstraction distinction (dispatch/tool call != budget-consuming cycle) is asserted by the executed exhaustion fixture; report does NOT claim ceiling 4 exhausted where only 2 spent |
| A02 | R04 completion intent | Row `R04`; case `L02/R04`; model `R04_CapacityEvictsOldestAndReobservationSettles` in the admitted corrected model (`c7e68b88e`) | CLOSED-BY-EXECUTED-EVIDENCE | Accepted corrected model; no new counterexample; no model change in this ACT |
| A03 | Late settlement completion intent | Row `R06`; case `L05/R06-late` | CLOSED-BY-EXECUTED-EVIDENCE for the exercised obligation | BOUNDED-LIMITATION: demonstrated obligation = what the production contract admits; no wording manufactured; no second-request substitution |
| A04 | Run and activation identity | Rows `L04`, `R07`, `D08`; cases `L04/R01`, `L07/R07 lifetime isolation`, `L07/R07 stale continuation of an older activation` | CLOSED-BY-EXECUTED-EVIDENCE | BOUNDED-LIMITATION: identity fencing distinguished from exhaustion rejection by the executed stale-continuation case; no synthetic identity introduced |
| A05 | Pause lifecycle | Row `R06`; case `R06 pause lifecycle` (real SessionRuntime, interrupted-run resumable writer, late commitment, authorized Resume) | CLOSED-BY-EXECUTED-EVIDENCE for the exercised pause lifecycle | BOUNDED-LIMITATION: NOT promoted to UI event delivery / operator cancel / end-to-end live (Q14 operator-only) |
| A06 | Terminal taxonomy and authentication | Rows `D01`, `D03`, `L08`; cases `D01 terminal taxonomy`, `D03 negative authentication`, `C08-C12` | CLOSED-BY-EXECUTED-EVIDENCE (D01 manager lifecycle vs committed tool observation; D03 missing fact / wrong invocation / aborted / dropped callback; valid commitment = positive control) | BOUNDED-LIMITATION: no aborted wire field invented; compact evicted-receipt scope unchanged |
| A07 | Batch and count semantics | Rows `D05`, `D06`, `Q07`; cases `D05 duplicate registration and mixed jobs`, `D06 parallel/batch ordering`, `Q07 composed conservation` | CLOSED-BY-EXECUTED-EVIDENCE (duplicate records under one invocation, multi-call batch, dispatch/tool-call/settlement counts distinguished) | BOUNDED-LIMITATION: Q07 retained-runtime identity composed with executed real SessionRuntime cases (`SR_LIFECYCLE`, `SR_QUEUED`), not relied on alone |
| A08 | Notify/wake and Elm authority | Row `Q08`; case `Q08 production predicates`; composed witness drives the REAL completion-authority Elm kernel | CLOSED-BY-EXECUTED-EVIDENCE: Elm vendor kernels actually built (pinned Elm 0.19.2; `raw/f09-elm-build/build-elm.log`); real-Elm C09 bridges pass 5/5 after the build | BOUNDED-LIMITATION: legacy harness ALLOW NOT counted as production Elm oracle |
| A09 | Receipt authority | Producer receipt binds `MODEL_SHA256`, `BRIDGE_SHA256`, `BRIDGE_CONFIG_SHA256`, `TYPECHECK_PROJECT_SHA256`, `GATE_SHA256`, 32-hex `INVOCATION_NONCE`, `BRIDGE_EXIT=0`, `TYPECHECK_EXIT=0`, `WITNESS_IN_PROGRAM=YES`, `ROWS_ESTABLISHED` exact 30-row roster, `ROWS_NOT_ESTABLISHED=NONE`; `validateTocaHandoffCorrespondenceRoster` rejects partial/duplicate/missing/foreign rows and unexpected keys | CLOSED-BY-EXECUTED-EVIDENCE (`raw/f06-correspondence/correspondence-receipt.txt`) | BOUNDED-LIMITATION: no ceremonial acceptance layer added |

## Mapping (model ↔ production) on the frozen subject

- Formal model: `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy`
  (hand-written state-machine model; Dafny 4.11.0; 147 verified / 0 errors; audit 0 findings;
  no `assume`/`axiom`/`{:verify false}`/`decreases *`/`extern`).
- Production correspondence: canonical correspondence producer over the REAL composed production
  seam (C1 committed-handoff witness, 23 executed cases) + mutation campaign (8/8 killed, 4/4 controls).
  This target declares NO compiled execution harness.

## Bounded assumptions (explicit)

1. Progress claims are conditional on the production admission/delivery assumptions already
   encoded in the incumbent model; no fairness assumption added (no model edit in this ACT).
2. `nix develop` devshell could not be entered (read-only nix fetcher-cache DB in sandbox);
   pinned Dafny 4.11.0 resolved from system PATH, matching `DAFNY_VERSION=4.11.0`.
3. F08 unscoped adversarial qualification NOT concluded on the frozen subject — see
   `qualification-matrix.md` F08 for exact state and reopen condition.
