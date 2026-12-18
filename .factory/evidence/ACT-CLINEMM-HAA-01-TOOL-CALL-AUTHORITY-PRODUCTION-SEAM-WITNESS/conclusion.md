# ACT-CLINEMM-HAA-01 — Conclusion

## Engineering disposition

**D3 TOOL_CALL_AUTHORITY_WITNESS_PARTIAL** — bounded production-seam witness
executed GREEN for the reachable C10 rows (R01, R06, R03); the hook-rewrite rows
(R02, R04) are a justified GUARDED_DOMAIN_EXCLUSION (no reachable vscode hook
argument-rewrite channel); the W2 dispatch-composition rows (R07, R08), the W3
composite-decline/stop/correlation rows (R09, R10, R11), the R05 stale-approval
row and the W4 missing-result recovery seam were NOT executed in this bounded
slice (inherited VTK-AA witnesses cover parts; see `witness-matrix.json`).

Scope is explicitly bounded; this is NOT a universal safety proof and NOT a
claim that a new feature landed. `PRODUCTION_DELTA=NONE_REQUIRED` (test-only
commit).

## Per-invariant finding (exercised scope only)

- **I1** (effect admitted only for the validated effective input/plan): R01/R06/R03
  support this on the exercised route. The real `createShellTool` runs
  `normalizeRunCommandsToolInput` then the zod `validateInput` BEFORE approval and
  BEFORE the executor. R03 shows a schema-invalid input is rejected with zero
  decision requests and zero admissions. R06 shows the decision and the executor
  both observe the canonical effective input B (never the raw JSON text).
- **I2** (authorization bound to occurrence/effective revision): partially
  supported. R01/R06 show the decision is evaluated on the effective input; R03
  shows an invalid input never reaches a decision. R04/R05 (post-decision change /
  stale response replay) were not executed here.
- **I3** (executed input / transcript / audit identify the same occurrence and
  effective revision; M remains provenance): supported for R01/R06. The executed
  command and the transcript `tool-result` carry the same `toolCallId`; the raw
  model input \(M\) is preserved in the transcript as provenance
  (`findToolCallInput` assertion).
- **I4** (composite deny/stop propagation): NOT_EXECUTED (W3).
- **I5** (result association by occurrence; no fabricated success): partially —
  R03 produces an honest `isError=true` terminal result for the rejected
  occurrence (no fabricated success). Reverse-order/duplicate correlation NOT_EXECUTED.
- **I6** (existing hard deny / constraints conserved): not re-qualified here;
  R01/R06 run under mode "all" and conserve real policy evaluation.

## First failed transition / RED

None demonstrated. No invariant breach was reproduced. The only non-green moment
during authoring was a test-assertion mismatch (the production tool leaves the
optional `tool-result.isError` undefined on success); the assertion was corrected
to `toBeFalsy()` to match the real production contract, not to conceal behaviour.

## Causal scope and limits

- The witness uses REAL production runtime (`AgentRuntime`), REAL production tool
  (`createShellTool` with real `normalizeInput`/`validateInput`), and the REAL
  production evaluator (`evaluateCommandToolApprovalWithPlan`). Sole substitutions:
  model emission (scripted), physical terminal effect (executor spy), and the
  approval UI layer (bypassed to observe the real evaluator decision directly).
- NOT_LIVE. No OS spawn, no user-file mutation, no live provider workload.
- Hook-rewrite exclusion rests on source evidence (see `seam-map.md`): the vscode
  hook adapter cannot rewrite tool input; the core `overrideInput` hooks belong to
  the local-runtime-host route, not the ClineMM vscode route.
- No minimal successor contract is proposed: no defect was demonstrated.

## Reopen condition

Execute the remaining witness rows (R02/R04 hook-rewrite exclusion re-check against
any future vscode hook-input capability; R05 stale approval; R07/R08 dispatch
composition; R09/R10/R11 composite decline/stop/result-correlation; W4 missing-result
recovery) under their own bounded scope. Do not infer universal correctness from
this bounded passing slice.
