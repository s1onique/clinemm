# Seam map — actual registered workflow seams and observation labels

PRODUCTION DELTA = NONE (no production source edited this ACT; the C4 one-line
`isReadTool` membership is retained as committed).

| Dimension | Real seam | Observed field(s) | Model-only? |
|---|---|---|---|
| eligibility decision | `apps/vscode/src/sdk/sdk-tool-policies.ts` `isToolAutoApproved` / `isReadTool` / `isCommandTool` / `isEditTool` | `eligible`, `readFiles` | no |
| approval publication | `SdkInteractionCoordinator.handleRequestToolApproval` → task message state `type:"ask"` rows | `publications` | no |
| raw phase write | `setTurnPhase("awaiting_approval")` callback count | `rawAwaitingApprovalPhaseWrites` | no |
| distinct committed wait | incumbent `setTurnPhase` carries NO occurrence identity | `distinctCommittedWaits = "UNKNOWN"` | UNKNOWN (not zero, not numeric) |
| admission | approval promise `terminal.approved` | `admitted` | no |
| actual read | `createReadFilesTool(createFileReadExecutor({includeLineNumbers:false}))` over disposable `/tmp` inert fixture | `content` (525 chars), `executorInvocations` | no |
| typed transform | `createStructuredDataInspectionTool()` / `runStructuredDataInspectionToolRequest` (strict schema, no path/uri/ref/root/grant) | `status`, `shape.keyCount`, `shape.keys`, `truncated`, `emittedChars` | no |
| paired accounting | measured before/after routes, setup steps counted | `beforeTotal`, `afterTotal`, publications delta | predicate rows MODEL-ONLY |

## Key label corrections (W1)
- C4 evidence called raw `awaiting_approval` phase writes "committed waits". Corrected: raw writes
  are a SEPARATE observation; distinct committed waits are UNKNOWN (no occurrence identity).
- The approval callback's resolved decision is NOT a tool execution terminal; the typed tool's
  `status=complete` after an ACTUAL executor invocation is the operation terminal.
- A caller-held fixture passed into a transform is NOT evidence of a returned read. The C5 harness
  reads the inert bytes through the real read tool executor and passes the ACTUAL returned content
  into the typed transform.
- A configured override is NOT evidence a historical request had that context; the ALL pair is
  reported separately and never assumed for NONE.

## Contexts
- NONE + `readFiles=true` (ordinary read consent context).
- ALL + base `readFiles=false` (explicitly granted task context) — reported separately, never forced.
