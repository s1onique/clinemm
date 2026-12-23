# W2 executed composed workflow measurement (ACT-CLINEMM-AA-05-11-C2)

EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL on INERT fixture text.
NOT LIVE. No recorded incident command was executed; no external resource read.

## Harness (ACT-owned, bounded)
`apps/vscode/src/sdk/aa0511c2.composed-workflow.test.ts` — 14/14 PASS
(w2/composed-workflow.tests.log, EXIT=0).

Real incumbent seams driven (no test double declares its own counts):
- decision    `isToolAutoApproved` / `buildToolPolicies` / `isReadTool`
  (`apps/vscode/src/sdk/sdk-tool-policies.ts`) with
  `resolveEffectiveAutoApproval(persisted, "none")`
- publication `SdkInteractionCoordinator.handleRequestToolApproval` wired with the
  real `SdkMessageCoordinator` + `createTaskProxy`; the closure replicates the
  SdkController shape (`shouldAutoApproveTool` -> `isToolAutoApproved`;
  `evaluateCommandToolApproval` -> `getCommandHostAuthorization` +
  `evaluateCommandToolApproval`)
- operation   `runStructuredDataInspection` / `runStructuredDataInspectionToolRequest`
  over caller-held inert JSON text

Observed facts come from the coordinator's own output: `type:"ask"` rows appended
to the task message state (publication), `setTurnPhase("awaiting_approval")`
writes (committed wait), and the resolved approval promise (terminal result).

## Paired observable scoreboard — key `P3-INSPECTION-WORKFLOW`
Same material input (inert fixture JSON), same authority (DEFAULT_AUTO_APPROVAL_SETTINGS,
readFiles=true), same protection, same operation semantics and output requirement.

| Dimension | BEFORE | AFTER |
|---|---|---|
| route | `run_commands` python3 interpreter | `read_files` + `inspect_json` |
| steps | 1 | 2 |
| approval publications | 1 | 1 |
| distinct committed waits | 2 | 2 |
| terminal | approved=true (as observed) | approved=true |
| material output | exact sorted keys | exact sorted keys (complete, 4 keys) |
| elapsed | UNMEASURED | UNMEASURED |

`strictDecrease = false` (w2/scoreboard.json).

## DECISIVE FINDING (negative product evidence + evidenced production defect)
At the composed decision seam `isReadTool("inspect_json")` is **false**:
`isReadTool()` in `apps/vscode/src/sdk/sdk-tool-policies.ts` (lines 99-116) lists
read_files / read_file / list_files / list_code_definition_names /
search_codebase / search_files / code_intelligence / scoped_integrity_verify but
NOT `inspect_json` (which is only in `buildToolPolicies`, line 81). Therefore
`isToolAutoApproved("inspect_json", effective)` returns **false**, the request
falls through to the manual approval-UI publication path, and the composed
workflow still requires 1 manual approval publication + 2 phase writes per call.

The parent AA-05-10/AA-05-11 claim of "1 -> 0 manual approval publications" is
therefore NOT reproduced at the composed decision seam; it holds only if the
read-class label were honoured by `isReadTool`. This ACT has
PRODUCTION_SCOPE=NONE, so no production repair was made: the defect is handed to
the operator as a separate operator-reviewed repair.

Outcome: NO_MEASURED_DELTA (useful negative product evidence).

## P1-P4 / N1-N10 results (all PASS in the harness)
- P1 repository-inspection sub-intent: material output (4 sorted keys, scope
  `caller_supplied_content_only`), terminal results observed at coordinator.
- P2 bounded structured inspection: count=3, exact record match (`row.beta`,
  `STATIC_REVIEWED`), truncation observed as `status:"truncated"` with emitted
  chars <= budget.
- P3 complete comparable workflow: see scoreboard above.
- P4 honest missing/malformed/oversized: malformed / missing / refused / ambiguous
  statuses, never `complete`.
- N1 absent authority (readFiles=false): publication=1, terminal denied.
- N2 owner/session invalidation: publication=0, terminal denied with
  "The task changed while the approval was being prepared; the operation did not happen."
- N3 stale/replayed decision: foreign id consumed as no-op, live pending intact,
  replay after settlement refused (false).
- N4 out-of-scope inert fixture refusal: resource field -> `refused`
  `request_invalid`, emittedChars=0.
- N5 missing protection (executeSafeCommands=true, no parser helper): interpreter
  request NOT auto-approved.
- N6 archive metadata: no import/extraction route; request stays ASK, denied.
- N7 protected-data non-disclosure: `select fields:["act_id"]` returns only that
  field; absent field -> `missing`.
- N8 no new shell/network/write authority: `isEditTool`/`isCommandTool` false;
  `policies.inspect_json = {autoApprove:false}`; not auto-approved under
  editFiles=false/useBrowser=false.
- N9 resource/output bounds truthful: over-budget shape is not `complete` and
  emittedChars <= 24; default budget complete and bounded.
- N10 comparator perturbation: each single-condition breach flips the improvement
  verdict to false.

## Historical context classification
Unchanged from C1: 25/25 occurrence keys CONTEXT_UNAVAILABLE; the 24 ASK / 1 ALLOW
parent count is a SAFE_ONLY counterfactual, not a reconstruction of actual
historical authorization. No new historical recon was performed.
