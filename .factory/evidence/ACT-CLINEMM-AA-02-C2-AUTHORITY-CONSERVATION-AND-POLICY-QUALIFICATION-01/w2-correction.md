# ACT-CLINEMM-AA-02-C2 — W2 bounded production correction

## Disposition: bounded conservative correction landed on the real seam

## Files changed (ACT-owned)
- `sdk/packages/core/src/runtime/command-policy/command-policy.ts`
  - import `isOpaqueShellRendered` from `./command-safe-rules`.
  - `evaluateOne`, `case "all"`: BEFORE the mode-ALL ALLOW (and the mandatorySeatbelt branch),
    if `isOpaqueShellRendered(renderNormalizedCommand(command).trim())` return
    `{ kind:"ask", source:"host_mode_all_opaque_authority_indeterminate", reason: ... }`.
- `sdk/packages/core/src/runtime/command-policy/command-policy-types.ts`
  - add source `"host_mode_all_opaque_authority_indeterminate"` to `CommandDecisionSource`
    (attributable, truthful decision metadata; no new UI approval engine).

## What the correction does / does NOT do
- DOES: treat an opaque shell composition under mode ALL as INDETERMINATE authority -> ASK.
  Closes the C1 representation differential (array ASK vs opaque ALLOW): both now ASK.
- DOES NOT: grant any new access; widen workspace roots; relax mandatory restrictions; touch
  hard-deny, cancellation, revocation, task binding or admission-revalidation semantics; use an
  unreliable operand heuristic as proof of containment; change the single-version
  decision-to-dispatch authority; commission a generic parser.
- STRICT SUBSET gate: only removes ALLOWs. Steps 1 (deny) and 2 (rule-matched / realpath gate)
  still precede the gate; non-opaque determinacy is unchanged (in-workspace simple read ALLOWs;
  outside read ASK via realpath).
- Mandatory restrictions preserved: hard deny still DENY; mandatorySeatbelt path still reached
  for non-opaque mode-ALL commands; the opaque gate does NOT treat Seatbelt as containment proof.

## Why not preserve the previously permissive opaque behavior
Frozen policy: "Previously permissive behavior is not automatically a valid grant. Preserve
independently established authorized behavior; do not preserve a product defect merely because an
old regression characterized it." The opaque-under-ALL ALLOW was the fall-through defect (same
authority, same resource, only representation differs), not an independently established grant.

## Compatibility consequence (recorded, not silently broadened)
Opaque shell compositions under mode ALL — including in-workspace compounds
(e.g. `wc -l IN && cat IN`, `cat A && cat B`) — now require explicit operator approval (ASK).
This is the accepted conservative consequence of the policy: the policy cannot establish the
governed resource operands of an opaque composition without a parser (out of scope). A valid
grant that cannot be recognized without new semantic capability is recorded as a compatibility
consequence, not interpreted as permission.

## Reason correspondence
`host_mode_all_opaque_authority_indeterminate` is emitted ONLY with kind=ask (source<->kind
coherence). The multi-command aggregate carries the source as the ASK-class reason when an
opaque element caused the aggregate to ASK.

## Unchanged / verified-conserved controls (see w4)
- hard deny under ALL (opaque and determinate) -> DENY.
- determinate in-workspace read under ALL -> ALLOW.
- determinate outside read -> ASK `host_workspace_realpath_authority`.
- no task override -> manual ASK.
