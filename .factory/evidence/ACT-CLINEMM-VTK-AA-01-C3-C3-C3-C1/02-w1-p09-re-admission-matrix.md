# 02 — W1 P09 same-occurrence re-admission closure (matrix + dispositions)

ACT: ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W1)
Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts`
Result: 9/9 GREEN (log `w1-p09-and-predecessor-c3.log`; under the frozen subject also in `w4-affected-tests.log`).
EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE (no OS process launch claimed).

## Actual ingress / occurrence identity (as driven by the witness)

Real chain: `AgentRuntime.run` -> model stream assembly (tool-call-delta coalescing keyed by `toolCallId`) -> `executeToolCalls` -> `prepareToolExecution` -> `requestToolApproval` -> `SdkInteractionCoordinator.handleRequestToolApproval` -> real authority evaluation -> `executePreparedTool` -> counted `prepared.tool.execute`.

- **Occurrence key**: the host-minted approval occurrence identity = (`messageTs` minted monotonically by `message-id-minter`, `approvalRequestId`, owning session + minter epoch). `toolCallId` is the protocol/model tool-call identity; a new protocol turn reusing the same `toolCallId` allocates a NEW occurrence (fresh `messageTs`/`approvalRequestId`).
- Owner incarnation = (active sessionId, `minter.epoch`), captured at approval entry.

## P09 row matrix

| ID | Observed behavior | Disposition |
| --- | --- | --- |
| A09-1 | Manual positive: A becomes owned pending (`approvalRequestId` present), 0 invocations; matching bound YES admits exactly 1; 1 counted executor call; pending cleared. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-2 | Repeated same-key `tool-call-delta` in one stream coalesces (runtime assembly) to ONE occurrence; 1 decision record; pending unchanged (`approvalRequestId` and `messageTs` identical); 0 invocations until YES; YES -> exactly 1 invocation. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-2b | New protocol turn reusing the same `toolCallId` + text allocates a DISTINCT occurrence (fresh `approvalRequestId` and `messageTs`); old bound YES cannot settle the new occurrence (new pending preserved, 0 admissions); its own YES admits once. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-3 | After actual dispatch, repeated bound YES ingress is inert: admissions stay 1, executor called once, no pending, no new decision record. Same-occurrence re-entry at the real ingress is excluded by actual guards: (a) runtime assembles tool calls keyed by `toolCallId` (one occurrence per call), (b) settlement removes the pending owner and the occurrence is terminal. | EXCLUDED_BY_ACTUAL_GUARD (nearby control executed: duplicate bound response ingress) |
| A09-4 | Matching NO settles A rejected: 0 invocations, 1 decision; late bound YES inert (0 admissions, 0 executor calls); genuine new B allocates distinct identity and admits 1. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-5 | Real host cancel (`hostCancelTask`: clearPending + epoch fence) before dispatch: minter epoch increased, pending cleared, 0 admissions for A; old bound YES inert; fresh B in a new owner/incarnation under fresh scoped ALL admits once with 0 pending. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-6 | Key substitution: reusing the same stable `toolCallId` with a CHANGED command fingerprint allocates a new occurrence (fresh `approvalRequestId`/`messageTs`), because occurrence identity is host-minted monotonic. A's old bound YES cannot admit the substituted occurrence (pending preserved, 0 admissions); the substituted occurrence's own YES admits it once with the changed command. Actual ingress cannot supply a same-key different-fingerprint occurrence, so the reachable competing negative is executed. | EXCLUDED_BY_ACTUAL_GUARD (monotonic host-minted identity) + executed control (PASS) |
| A09-7 | Two genuinely distinct admitted occurrences with identical command text each execute exactly once (2 executor calls, distinct `toolCallId`s); no text-based dedup or coalescing. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |
| A09-8 | Scoped ALL valid: eligible occurrence A auto-admits once with zero own pending; a repeated same-key event in the stream does not double-admit (1 admissions, 1 decision); fresh B admits once under the same live authority. | ESTABLISHED_REAL_PRODUCTION_SEAM (PASS) |

## Structural exclusion argument (A09-3 / A09-6)

- `AgentRuntime` stream assembly keys tool-call deltas by `toolCallId`; a repeated delta for a live key mutates/coalesces into the same pending tool-call record, so the protocol ingress cannot enqueue two admissions for one occurrence. This was exercised directly by A09-2/A09-8's duplicate-delta steps (1 decision, 1 admission).
- The host approval occurrence is allocated at the approval-emission boundary with a host-minted monotonic `messageTs` and `approvalRequestId`; two approval emissions can never share both. Reusing a `toolCallId` across turns (A09-2b, A09-6) yields a fresh occurrence and the old bound response is inert.
- Terminal guards: rejection (A09-4), dispatch settlement (A09-3), and cancellation epoch fence (A09-5) all remove the pending owner; there is no production path that re-instates a settled occurrence identity.

## Causal repair status for W1

No P09 production defect was reproduced at the actual ingress. No speculative admission/dedup change was introduced for W1. The single production delta of this ACT is the W2 parser-boundary owner-identity revalidation (see 03/04).
