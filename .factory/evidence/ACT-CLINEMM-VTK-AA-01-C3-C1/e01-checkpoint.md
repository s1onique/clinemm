# ACT-CLINEMM-VTK-AA-01-C3-C1 — E01 checkpoint (irreversible execution witness)

- ENTRY_HEAD: `625997efcf25743b9d8384d4697cd5ba7183e4bf` / tree `188c9505399909a74d5861490ee63d60d951fcdc`
- FROZEN_MODEL_SHA256: `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged)
- RUNTIME_SOURCE_SHA256 (`apps/vscode/src/sdk/sdk-tool-policies.ts`): `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656` (unchanged)

## Witness

`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c1.e01-executor-witness.test.ts`

Real production seam exercised end to end:

```
AgentRuntime.run (REAL SDK runtime; sdk/packages/agents/src/agent-runtime.ts)
  -> config.requestToolApproval
       production wiring: (request) => interactions.handleRequestToolApproval(request)
  -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
       -> options.evaluateCommandToolApproval
            REAL production callback from buildSdkControllerEvaluateCommandToolApproval
       -> deny / reformulation / auto-approve / manual-pending branches (REAL)
  -> AgentRuntime.requestToolApproval result consumed
  -> prepared.tool.execute(...)        <-- COUNTED irreversible admission
       -> injected executor (OS process boundary ONLY)
```

Mirrored boundary (declared): the `resolveHostAuthorization` closure body is
reproduced in the test (full `SdkController` cannot be instantiated in a unit
test); every callee inside it is a REAL production function
(`buildPathAuthorityEvidence`, `getCommandHostAuthorization`,
`resolveSessionHostAuthorization`, `stripRequiresApproval`,
`applySeatbeltAuthorityEnvelope`) stitched in the SdkController.ts:2598..2696
order.

Test doubles substitute ONLY external effects: the model provider
(`ScriptedModel`) and the OS process behind `run_commands.execute`.

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE.

## Observed results (fresh run)

Command (cwd `apps/vscode`):

```
bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c1.e01-executor-witness.test.ts \
  src/sdk/__tests__/act-clinemm-vtk-aa-01-c1.correspondence.test.ts \
  src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts
```

EXIT=0. `aa-suite-e01.log`: 3 files passed, 17 tests passed
(E01 witness 3, C1 correspondence 7, AA-01 authority 7). The pre-existing
C1/AA-01 suites are unchanged and still pass.

### E01 (P01/P02 seed)
DEFAULT persisted settings (manual base) + bound task ALL + real
in-workspace read-only command `head -20 <tmp fixture package.json>`:
- effective mode `all` from the valid task override over the manual base;
  real producer preserved canonical roots `[workspaceRoot]` and cwd
  `workspaceRoot`, `pathAuthorityEvidence` present;
- decision `allow` (`approved: true`), zero cline messages (no own manual
  pending), zero operator responses;
- exactly ONE executor invocation, `context.toolCallId === "tc_e01_read"`,
  run status `completed`;
- a late NO response after settlement resolves nothing (returns `false`) and
  adds no invocation.

### E01-NEG (companion negative control)
Manual base, no override: pending card exists (1 cline message), zero
executor invocations before the response; decision `ask`
(`approved: false`); matching NO settles (`true`) -> zero invocations, run
completes, runtime reports the canonical user-rejection reason
("This tool call was rejected by the user and not executed.").

### E01-YES
Manual base, no override, matching YES -> exactly one executor invocation,
bound to the occurrence `toolCallId`.

## Red/green history in this checkpoint

Two test-authoring errors were corrected before GREEN; no production source
was changed and no production defect was implicated:
1. `SessionAutoApprovalStore.getOverride` returns the canonical `"none"`
   sentinel (not `undefined`) for an unbound session — assertion corrected.
2. The coordinator denial path supplies `USER_REJECTED_TOOL_REASON`
   ("This tool call was rejected by the user and not executed.") as the
   runtime rejection text — assertion corrected to the canonical string.
