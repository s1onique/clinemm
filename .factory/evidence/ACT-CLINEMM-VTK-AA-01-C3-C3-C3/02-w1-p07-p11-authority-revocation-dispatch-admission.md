# C3 W1 — P07 actual host mode ingress + P11 current-occurrence revocation before dispatch

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. SDK dispatch admission only.

Fixture: `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` (the accepted authentic host seam, extended). Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3.host-authority-revocation.host.test.ts`.
Real production pieces: `buildSdkControllerResolveHostAuthorization`, `buildSdkControllerEvaluateCommandToolApproval`, `SdkInteractionCoordinator`, `core/controller/state/setSessionAutoApprovalOverride` RPC → `SdkController.prototype.setSessionAutoApprovalOverride` → `SessionAutoApprovalStore`, `core/controller/task/askResponse` ingress, `AgentRuntime` with a counted executor.
Declared substitutions: ScriptedModel transport, counted OS executor, fixture `this` for prototype methods, inert StateManager reader, rebuild coordinator `handleOverrideChanged` (idle-deferred in production).

## P07 actual host mode ingress (all GREEN)
- P07-1 DEFAULT persisted manual (`executeSafeCommands=false`) + bound override `none` → genuine manual ASK (awaiting_approval frame, pending owner + approvalRequestId), 0 admissions; NO settles with 0 admissions.
- P07-2 real RPC `setSessionAutoApprovalOverride("all")` binds `all` to the active session (1 rebuild request) → eligible command auto-admits exactly once, no pending.
- P07-3 real RPC `setSessionAutoApprovalOverride("none")` → bound override `none`, rebuild `prev="all"`, persisted settings NOT widened → manual ASK resumes (pending owner, 0 admissions).
- P07-4 fresh valid `all` after `none` → one fresh legitimate admission (1), no pending.

## P11 same-occurrence revocation — event ordering and admission counts
Deterministic barrier: `setPathAuthorityGate` gates the REAL `buildPathAuthorityEvidence` await inside `buildSdkControllerResolveHostAuthorization` (the real async boundary of authority evaluation). Counted boundary: the counted executor behind `AgentRuntime` tool `run_commands` (`prepared.tool.execute`).

- R11-1 auto path, revocation wins — EXECUTED RED → GREEN.
  - RED on admitted HEAD 1c8bc0222: under bound ALL, occurrence A enters authority evaluation, gate pauses at the real await; revocation driven through the REAL RPC ingress (`setSessionAutoApprovalOverride("none")`) while paused; release; observed 1 counted admission for the SAME occurrence (expected 0). First incorrect authoritative transition: the stale `override` snapshot (read synchronously before the await) was composed into ALL authority AFTER the await; the AUTO path returned `{approved:true}` with no revalidation.
  - Necessary cause (ablation): the override snapshot is carried across the `buildPathAuthorityEvidence` await and (second window) across the `helper.invoke` await before `evaluateCommandToolApprovalWithPlan` decides.
  - Bounded repair (smallest authoritative seam, `SdkController.ts` only):
    1. `buildSdkControllerResolveHostAuthorization` reads the active session id + bound override AFTER the path-authority await (was read at entry); returns `authorityRevalidation = { baseHostAuthorization, baseToolInput, isStillValid() }` when ALL was composed.
    2. `buildSdkControllerEvaluateCommandToolApproval` revalidates that bound authority AFTER the parser-helper await and BEFORE Decide: if lost (owner moved or override no longer `all`), it decides against the pre-override base authority with the original unstripped input (frozen model: `Compose(base, overrideValid=false) == base` → `OrdinaryAsk`).
  - GREEN: 0 admissions; occurrence falls to a genuine manual ASK (pending owner = toolCallId); NO settles at 0 admissions.
- R11-2 manual path — accepted `clearPending("Task cancelled")` before dispatch: pending cleared, 0 admissions, late bound YES cannot admit (0).
- R11-3 owner switch during evaluation — real owner-switch ingress (`switchActiveOwner`: active session id moves + `MessageIdMinter.bumpEpoch()` = frozen-model `SwitchIdentity`): suspension at the real await, owner + epoch moved, release → 0 admissions, no pending publication, decision not approved (manual-path L4 owner guard + repaired post-await override read see the new owner).
- R11-4 dispatch wins — revoke AFTER the committed admission: exactly 1 admission conserved, no extra admission (inverse ordering control).
- R11-5 fresh positive — fresh valid scoped ALL after restore → 1 admission, no pending.

## Formal correspondence (frozen model aa01, unchanged SHA-256 31a00ddc…d1ac3)
- Context.overrideValid = bound task-scoped ALL override. `Compose(base,false,…) == base` (AA01_StaleOverrideNoAuthority) ⇒ OrdinaryAsk.
- `Revoke(st,o)` before dispatch removes grant/pending and blocks dispatch (AA08_PreDispatchRevokeBlocks); after dispatch it is a no-op on the dispatch record (AA08_PostDispatchRevokeKeepsDispatch).
- Production mapping: session override `"none"` = authority-context revocation (overrideValid false); occurrence-scoped `Revoke` = `clearPending`/deny for a pending occurrence; `SwitchIdentity` = owner id + epoch move. No model/policy change was made.
