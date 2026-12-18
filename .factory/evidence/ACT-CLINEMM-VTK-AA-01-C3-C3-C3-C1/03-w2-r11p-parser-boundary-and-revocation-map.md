# 03 — W2 R11-P parser-helper-boundary and decision→dispatch linearization receipt

ACT: ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2)
Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts`
Result: 8/8 GREEN at the frozen subject (log `w2-green-r11p.log`; also `w4-affected-tests.log`).
Historical named RED preserved: `w2-red-r11p4b.log` (R11-P4b admitted 1 instead of 0).

## Harness (as authorized)

Real production-selected controller/coordinator/runtime with a deterministic deferred parser-helper invocation; real host override RPC / cancellation ingress (`driveSessionAutoApprovalOverride`, `hostCancelTask`); counted executor behind `prepared.tool.execute`; controlled helper response. No sleep-based timing; no artificial production await added.

## Row results

| ID | Contract | Observed | Status |
| --- | --- | --- | --- |
| R11-P1 | Parser await revoke wins | Under DEFAULT manual + bound task ALL: pre-override base + composed ALL obtained and execution PAUSED in the real parser-helper await. Revoke ALL through the real host ingress before release -> base authorization and original tool input applied; 0 auto invocations; lawful ASK is owned by current A with 0 admissions until fresh authorization. | PASS |
| R11-P1b | Original-input discrimination | Safe-only base: revocation at the parser await decides with the ORIGINAL unstripped input (`requires_approval=true` escalates base allow to a manual ASK). No parsed/frozen operation replaced with incompatible input. | PASS |
| R11-P2 | Unchanged authority positive | Paused parser await, NO invalidation: valid scoped ALL retains eligibility, invokes once, zero own pending. Hard-deny and ordinary-manual controls conserved. | PASS |
| R11-P3 | Owner/incarnation invalidation | Active owner switch at the parser await: old A publishes/grants/dispatches nothing; fresh B under the new owner admits once. | PASS |
| R11-P3b | Real host cancel (epoch fence, same session) | Cancelled occurrence must not grant/dispatch under the stale grant. | PASS |
| R11-P4 | Revoke then re-enable (ABA) | Override withdrawn then re-enabled during evaluation: A is freshly decided under the CURRENT live authority (no consumption of the revoked snapshot); one admission; no invented blanket terminal revocation of prospective mode changes. | PASS |
| R11-P4b | Terminal cancellation is distinct from ABA | Terminal cancellation during the parser await: the cancelled occurrence CANNOT be re-admitted by re-enabling ALL (0 admissions). Fresh B under live authority may admit once. | PASS (was RED; repaired) |
| R11-P5 | Decision→executor boundary | No macrotask suspension exists between decision/approval result and counted `prepared.tool.execute`: a real ingress scheduled after the decision cannot interleave before dispatch. Asserts the revoke had NOT fired before dispatch (`scheduledRevoke` undefined, override still `"all"`, 1 admission) then drives post-dispatch revocation through the real host ingress (inverse order). Computed on actual serialization guards (microtask/queue inspection), not an artificial gap. | PASS |

## Causal RED → repair → GREEN (W2)

- **RED** (`w2-red-r11p4b.log`): R11-P4b failed — `expected 1 to be +0` at the admissions assertion: a terminally cancelled occurrence could still be admitted after ALL was re-enabled because the auto/eval branch in `runRequestToolApproval` consumed a `commandEval` computed before cancellation; the manual branch already checked owner identity, the eval branch did not.
- **Causal discriminator**: the frozen-model distinction between context change (override withdrawal before Decide) and terminal occurrence revocation/identity switch (`Revoke`/`SwitchIdentity` / `AA08_PreDispatchRevokeBlocks`, `AA08_RevokedCannotBeReAdmitted`, `AA08_SwitchIdentityBlocksStalePending`). Owner identity = captured `(sessionId, minter.epoch)` at approval entry; terminal cancellation raises the epoch fence and owner switch changes session id. Consuming a stale eval result dispatches under an owner that no longer owns the occurrence.
- **Repair** (single, minimal, authoritative boundary): in `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` `runRequestToolApproval`, after the `evaluateCommandToolApproval` await, revalidate:
  `this.options.getSessionId() === approvalOwnerSessionId && this.getMinter().epoch === approvalOwnerEpoch`;
  on mismatch return `{approved:false, reason:"The task changed while the approval was being evaluated; the operation did not happen."}`. Manual branch already had an equivalent check. No new authority subsystem, no generic dedup/history service.
- **GREEN** (`w2-green-r11p.log`): 8/8 PASS, with inverse-order control (R11-P5 post-dispatch revocation), positive unchanged-authority control (R11-P2), and fresh-occurrence positive controls (R11-P3/P4b/P4) conserved.

## Mode withdrawal vs terminal revocation mapping (explicit)

- Override ALL -> absent before Decide = **context change**: the occurrence is re-decided under the then-live authority (base OrdinaryAsk / safe-only). Legitimate; not a terminal `Revoke`.
- Terminal cancellation / teardown before dispatch = **occurrence-terminal invalidation** (`Revoke` + epoch fence): occurrence is inactive; re-enabling ALL cannot re-admit it; old bound reply inert.
- Owner switch = `SwitchIdentity`: stale pending/dispatch under the old owner is blocked; fresh occurrence under the new owner is lawful.

## Conservation of changed boundary

The fallback decision uses the exact ORIGINAL unstripped tool input and parser evidence (command identity preserved; frozen command/plan linkage respected). No widening of deny/containment/hardened-plan/Seatbelt/temp-evidence constraints (R11-P1b, R11-P2 hard-deny control). Full P04/P14/A7 campaign remains open and out of scope.
