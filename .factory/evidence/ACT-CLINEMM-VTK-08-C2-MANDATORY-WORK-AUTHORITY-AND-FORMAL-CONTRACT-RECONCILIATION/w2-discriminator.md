# VTK-08-C2 — W2 decisive real-authority discriminator (executed)

ACT_ID=ACT-CLINEMM-VTK-08-C2-MANDATORY-WORK-AUTHORITY-AND-FORMAL-CONTRACT-RECONCILIATION
Subject: HEAD a4e0268ebb1d4c554f66ac3da4f898d536020a8b, tree 5954d737511da15b6356299af17a30bf16c0a0f8

Harness (test-only, no production change):
`apps/vscode/src/sdk/__tests__/vtk08c2.mandatory-work-authority.discriminator.test.ts`
EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (offline; NOT LIVE).

REAL production seams used (nothing stubbed):
- `attachTaskWorkLedgerForStartedSession` -> SidecarTWLSnapshotStore -> TaskWorkLedgerCoordinator -> compiled Elm kernel (sole transition authority)
- `taskWorkLedgerCompletionGate` / `taskWorkLedgerCompletionHold` — the REAL gate installed at `completionPolicy.completionGate` (cline-session-factory.ts:1920)
- `coordinator.proposeBreakdown` / `coordinator.verifyItem` — real kernel transitions / real host verification of `exists:<path>`

Command (cwd apps/vscode):
`bun x vitest run --config vitest.config.ts src/sdk/__tests__/vtk08c2.mandatory-work-authority.discriminator.test.ts`
Tool versions observed: vitest 4.1.10, node 22.22.3 (nix), bun 1.4.4.
Result: 1 file passed, **4 tests passed (4)**.

| Case | Intervention | Observed authority outcome |
| --- | --- | --- |
| A01 | real mandatory child `mandatory-child` created by `proposeBreakdown` with `verificationCondition: exists:<abs path>` on the same TWL root; artifact NOT created | `binding.projection().mandatoryOutstanding` contains `mandatory-child`; durable `coordinator.model().revision > 0`; `taskWorkLedgerCompletionHold` returns a hold STRING ("TASK WORK LEDGER"); `taskWorkLedgerCompletionGate` non-undefined (HOLD). No completion authorised. |
| A02 | SAME fixture; artifact created; `verifyItem("mandatory-child")` and `verifyItem("root")` both `committed` | before settlement the gate HELD; after the real settlement `mandatoryOutstanding` no longer contains the child, zero outstanding items, and the SAME gate returns `undefined` (RELEASED). Eligible control is not deny-all. |
| A03 | same fixture; artifact missing; `verifyItem("mandatory-child")` attempted | host verification answers NOT `verified` (`lastItemObservation` verdict != verified); the obligation remains in `mandatoryOutstanding`; the gate still HOLDS. |
| A04 | two independent ledgers: one settled (gate released), one with its own outstanding mandatory child | the settled ledger's gate stays `undefined`; the second ledger's gate is non-undefined. No foreign evidence satisfies local work; no cross-ledger blocker invention. |

## W2 decision (per ACT contract)

**Authority exclusion established for the exercised domain.**
A01 is refused by an identified REAL authority — the TWL kernel completion
authority consulted through `completionPolicy.completionGate`
(`AgentRuntime.getCompletionGateHold`, agent-runtime.ts:3780, called at :4145
and :7529). A02 shows the matched eligible path is admitted. No authoritative
contradiction (D4) was observed.

NOT established by W2: an unrestricted theorem that every completion caller is
guarded; the immediate `turn_complete` path; live/installed behaviour.
