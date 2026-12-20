# ACT-CLINEMM-AA-02-C2 — W1 conservative decision contract

## Frozen policy (operator option C)
ALL authorizes automatic approval WITHIN established delegated authority. ALL is not
unrestricted authority and is not itself a new resource grant. A controlling denial,
revocation or mandatory restriction remains controlling. Missing or indeterminate resource
authority cannot establish automatic permission. Where the existing policy permits explicit
operator approval, a request with unresolved authority may require that approval; otherwise it
is refused. No change in representation alone enlarges authority.

## Decision contract (repository types)
Inputs (real authority sources):
- mode: `CommandHostMode` = manual | safe-only | all (delegated grant).
- denyRule: explicit host deny pattern match (mandatory refusal; step 1).
- taskValid: the ALL override is valid AND bound to the live task identity (`SessionAutoApprovalStore`
  override resolved for the active session).
- repr: `isOpaqueShellRendered(renderNormalizedCommand(cmd))` — Determinate | Opaque.
- ruleMatched: `findSafeRuleMatch(cmd, explicitAllowRules)` matched (impossible when Opaque).
- pathBearing: matched rule class carries R0 path operands (`extractR0PathOperands`).
- evidenceBound: host `pathAuthorityEvidence` present, root/cwd/operand bound, realpath-conforming.

| Authority state | Expected security property | Seam outcome |
| --- | --- | --- |
| Controlling explicit denial / mandatory refusal | No admission | DENY (`host_hard_deny`) |
| Valid in-scope authority, other checks satisfied | Preserve existing automatic-approval | ALLOW |
| Valid authority, approval required by policy | No admission before explicit approval | ASK |
| Missing / stale / indeterminate / contradictory authority | No automatic admission | ASK |
| Revoked / invalid task identity | No admission | manual base (ASK) |
| Different representation, same established authority | No increase in permission | opaque => ASK |

## How the incumbent represents unknown authority
The seam represents indeterminacy via `isOpaqueShellRendered`: an opaque shell composition
cannot be positively evaluated by the safe-rule engine, so `findSafeRuleMatch` returns
`undefined`. Before this ACT, that undefined silently fell through to mode-ALL ALLOW — i.e.
indeterminacy was treated as permission. The contract requires the opposite: an opaque
representation is an INDETERMINATE authority marker and must not auto-admit.

## ASK vs DENY
ASK is a request for a decision (an explicit operator approval event, a separate valid authority
event). DENY is an absorbing refusal (no interaction). Neither is an admitted execution: in the
seam `approved === (decision.kind === "allow")`; ASK and DENY both surface `approved=false`.

## Existing AA-01 correspondence
`aa01.auto-approval-authority.dfy` `Decide` already places `pathBearing && !EvidenceBound ->
OrdinaryAsk` BEFORE `mode == All -> AutoGrant` (AA01_EvidenceNotBoundNeverGrants). The C2 bounded
contract adds the REPRESENTATION dimension (opaque => indeterminate) and preserves that same
conservative precedence. No second policy engine is introduced; the C2 model is a compact
decision contract whose governed facts map 1:1 to the seam's real inputs.
