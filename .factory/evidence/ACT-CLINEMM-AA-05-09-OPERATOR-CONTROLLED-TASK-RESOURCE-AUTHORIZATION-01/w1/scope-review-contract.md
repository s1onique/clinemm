# AA-05-09 W1 scope-review contract (as delivered)

## Four concepts kept separate

1. PROPOSED INTENT (untrusted until reviewed)
   - `propose` records a `PROPOSED_UNREVIEWED` record bound to the CURRENTLY active task/owner.
   - A proposal naming a foreign task/owner leaves no record (`consentState = NONE`).
   - A proposal for a non-read operation is recorded `OUT_OF_SCOPE`.
   - A proposal never creates consent (`decisions == 0`).
   - Origin vocabulary: `operator_ui` is the trusted review boundary; `model_output`, `command_text`,
     `repository_reference`, `parsed_command_structure`, `toolchain_diagnostic`, `prior_successful_execution`
     are untrusted (`isOperatorReviewBoundaryOrigin` returns false for each).
2. EXPLICIT OPERATOR DECISION
   - `accept` / `decline` / `withdraw` only, delivered through the operator RPC seam
     (`reviewTaskResourceScope`), each bound to `proposalId`, `taskId`, `ownerId` and `expectedEpoch`.
   - Mismatched / inactive / stale / foreign / duplicate decisions change NOTHING.
3. EXISTING ENFORCEABLE AUTHORIZATION AND PROTECTION STATUS (independently established)
   - `enforceability` is a SEPARATE axis; production supplies no `resolveEnforceability` producer, so a sibling
     repository read is truthfully `NOT_CURRENTLY_ENFORCEABLE`.
   - Consent never changes enforceability; enforceability never follows from workspace trust, filesystem access,
     a model claim, a platform name or backend discoverability.
4. ACTUAL ADMITTED OCCURRENCE
   - Never claimed by the projection: `admitsExecution: false`, `admitsResourceAccess: false` are literal fields.
   - No code path in this increment performs a read, a spawn or a command.

## Terminal states

`NONE` (no record) / `PROPOSED_UNREVIEWED` / `OPERATOR_ACCEPTED` / `OPERATOR_DECLINED` /
`OPERATOR_WITHDRAWN` / `INVALIDATED` (owner switch / task settlement) / `OUT_OF_SCOPE`.
Every terminal state is understandable to the operator through `consentState` + `enforceability` + a static `detail`.

## Explicitly unchanged

- `SessionAutoApprovalOverride` ALL/none semantics, the shell evaluator, the ASK->ALLOW lattice, approval
  publication, mandatory containment, and the AA-05-02-C2 native-integrity fail-closed behaviour.
- No new automatic shell authority, no path inference, no wildcard root, no inherited sibling-directory access,
  no ASK->ALLOW transformation, no command rewriting, no alternate executor, no background invocation, no
  implicit approval replay.
- No write/delete/script/network/credential/subprocess/arbitrary-Git scope: those are `OUT_OF_SCOPE`.
