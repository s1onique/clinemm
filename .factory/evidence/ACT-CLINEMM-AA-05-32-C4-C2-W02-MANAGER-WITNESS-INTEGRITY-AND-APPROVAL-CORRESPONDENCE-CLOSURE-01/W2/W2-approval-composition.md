# W2 — ASK → response → authorized dispatch → artifact composition (bounded)

New additive witness: `apps/vscode/src/sdk/aa0532c4c2.w02-approval-composition.witness.test.ts`

Frozen before the run: benign producer = NINE bytes `41 42 43 0A FF 44 45 46 0A` (`printf 'ABC\n\377DEF\n'`,
including the invalid UTF-8 byte 0xFF), destination = an ACT-owned `mkdtemp` workspace directory
(`aa0532c4c2-w2-*`), never the audited checkout, never a protected or session-evidence location.

Receiving seams used (all REAL, no second invented coordinator):
- `evaluateCommandPolicy` (consumed through `@cline/core`) with `commandHostAuthorization({mode:"manual"})`;
- `SdkInteractionCoordinator.handleRequestToolApproval` (the real approval owner: posts the
  ask message and retains the pending occurrence);
- `SdkInteractionCoordinator.resolvePendingToolApproval` (the real response transport, with the
  occurrence-bound `approvalRequestId` fence);
- `capturePendingApprovalRequestId()` for the live pending identity.

The operator responses are a FIXTURE operator stand-in driving real response plumbing — NOT live
operator consent and NOT a fake approval.

Run: `AA0532C4C2_W2_ROWS_DIR=<ACT>/W2 /opt/homebrew/bin/node apps/vscode/node_modules/vitest/dist/cli.js
run --root apps/vscode src/sdk/aa0532c4c2.w02-approval-composition.witness.test.ts`
→ `Test Files 1 passed (1) / Tests 3 passed (3)` (vitest 4.1.10, node v26.0.0).
Raw rows: `W2/rows-approval-composition.jsonl` (3 lines).

## Executed rows (measured values, EVIDENCE CLASS SYNTHETIC_REAL at the receiving seam)

| Key | Observed |
| --- | --- |
| `A01_ASK_PENDING` | `policyDecisionKind: ask`, `policyDecisionSource: host_mode_manual`; approval owner posted `postedAskCount: 1` with `postedAskKind: command` and retained the pending occurrence (`approvalOwnerRetained: true`, `pendingRequestId: apv1.session-aa0532c4c2-a01.0.1.tool-call-a01`); `destinationExistsBefore: false`; `dispatchAttempts: 0` |
| `A02_DENIED` | `responseType: noButtonClicked`, `resolutionHandled: true`, `approved: false`, `destinationExistsAfter: false`, `dispatchAttempts: 0` |
| `A03_FOREIGN_STALE_MISMATCH` | wrong identity (`stale-approval-request-id`) → `wrongIdentityHandled: true` with `pendingUntouchedAfterWrongIdentity: true` (the live pending slot survived); matched identity → `matchedIdentityHandled: true`, `matchedApproved: true`; a DUPLICATE response after settlement → `duplicateHandled: false` (cannot re-approve); `destinationExistsAfter: false` |

## Not executed — exact boundary (D2), NOT simulated

| Key | State | Boundary |
| --- | --- | --- |
| `A04_APPROVED_RECEIVING_SEAM` | **PARTIAL** | the positive response for the matched identity is measured at the approval response seam (`matchedApproved: true`), but the SAME invocation was NOT carried through the registered `run_commands` authorization/dispatch/prepare boundary with independent receiving counters. No dispatch attempt was made and none is claimed. |
| `A05_APPROVED_EXACT_ARTIFACT` | **OPEN / BOUNDARY** | requires a real contained native child start of the nine-byte producer plus independent post-termination byte readback. No native positive is claimed. Two independent prerequisites are missing: (1) **operator authorization for a contained native launch** — the ACT requires separately scoped operator authorization for an actual native launch and it has not been supplied (withheld by contract, not by choice); (2) native containment is not available in this runner (C4's measured record: native manager start fails closed `spawn_failed`; `NATIVE_ENFORCEMENT=NOT_EXECUTED`). Policy was NOT weakened and no native positive was simulated. |
| `A06_CONSERVATION` | **NOT EXECUTED** | read authority does not authorize a redirect and a sibling destination keeps ordinary policy — the C4 A-family admission rows (rerun fresh on this subject in W5: A02/A04 decision `ask`, destination absent) record the policy side; the composed sibling-operation panel row at the real dispatch boundary is not executed because A04's dispatch boundary is not composed. |

## Honest statement

W2 is therefore **bounded, not complete**. The executed rows establish the real ASK decision, the
real approval-owner retention, the real denial path and the real occurrence-bound identity fence
(including duplicate-response refusal), with zero destination effect. The positive-authorization →
authorized-dispatch → exact-artifact composition (A04/A05) and the sibling conservation row (A06)
remain open on the two named missing prerequisites. No assertion in this ACT claims a native or
end-to-end pass.
