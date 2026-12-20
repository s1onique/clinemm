# ACT-CLINEMM-CHP-02-C3 — canonical counts, additions, unknowns and reopen

## Canonical catalogue counts (JSON, mechanical)

| Classification | BEFORE | AFTER | delta |
| --- | --- | --- | --- |
| UNQUALIFIED | 83 | 67 | -16 |
| PARTIAL_OVERLAP | 10 | 24 | +14 |
| CLINEMM_ONLY | 3 | 4 | +1 |
| OPENCODE_ONLY | 0 | 1 | +1 |
| **TOTAL** | **96** | **96** | **0** |

| Intent | BEFORE | AFTER |
| --- | --- | --- |
| UNREVIEWED | 82 | 66 |
| KEEP | 14 | 29 |
| ADOPT | 0 | 1 |

No stable ID was removed, renamed or split. No new ID was added: every one of the 16 admitted candidates
has independently meaningful semantics that the existing contract could represent, so no atomization was
required and lineage is conserved. Total remains 96.

## Projection reconciliation

Rendered from the catalogue (no hand edit): chp-capability-matrix.md/csv, chp-decision-summary.md,
chp-claim-cards.md. Rendered twice; byte-identical (see render-hashes-run1/2.txt and gates.txt).

## Material unknowns (explicit, with exact reopen)

1. **session.automation — ClineMM dispatch ownership and persistence.**
   Established: a CLI `schedule` command exists (`createScheduleCommand` -> `registerScheduleCommands`), with an HTTP
   client (`schedule/client.ts`), delivery-input parsing, import/export and model-selection helpers, activated from
   `apps/cli/src/main.ts:585-586`. NOT established: where the schedule is persisted and which component elects a
   scheduler / dispatches due runs.
   Reopen: locate and read the server/backing implementation behind `schedule/client.ts` (the request/response
   contract and its persistence) before comparing dispatch, lease and next-due semantics with OpenCode's
   `Automation` service.

2. **session.remote — ClineMM inbound client/server session access.**
   Established: `sdk/packages/core/src/remote` is an SSH remote-environment service (profiles, helper, connection
   states, remoteCommand/remoteTunnel). NOT established: any inbound HTTP/server session-access surface with an
   access policy comparable to OpenCode's `remote-access` middleware.
   Reopen: search `apps/cline-hub` and `sdk/packages/core/src/hub` for an inbound session API and its access
   control before claiming remote-session or remote-policy parity. No live network probing.

3. **agent.subagent — ClineMM host-gating boundary.**
   The shipped documentation states subagents are available in the Cline CLI and Cline Desktop and that the VS Code
   and JetBrains extensions do not use them. The code-level refusal boundary (if any) in the extension host was not
   located; the row therefore uses REACHABLE_GATED on the ClineMM side rather than claiming default availability.
   Reopen: locate the host capability gate that disables `spawn_agent` in the VS Code extension host.

4. **Scope exclusions (not reopened here):** provider/model functionality (C4), general tool/context catalogues (C5),
   general agents/skills/plugins/MCP (C6), UI breadth (C7), general config/observability/operational governance (C8),
   hosted service guarantees.

## Cross-links (NOT re-counted as new wins)

cm.admission.durable, cm.continuation.cardinality, cm.completion.elm, cm.verification.twl, cm.resource.admission.

## Non-load-bearing pin note

`pins.json` was not advanced in C3. The comparison pins remain coherent with C2. The observed OpenCode `dev` pin
(285ae0a4e7d11efa8591fed211fa4183957a5802) was NOT used as evidence and is not present in the bare snapshot.
