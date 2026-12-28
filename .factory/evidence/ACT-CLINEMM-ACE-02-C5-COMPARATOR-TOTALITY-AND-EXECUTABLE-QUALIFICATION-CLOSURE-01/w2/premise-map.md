# ACE-02-C5 W2b — source-established premise map (production V1/V2)

Read-only source establishment from the admitted production source. No production byte was
modified. Line anchors are citations of the ranges read in this session, not host-verified
claims.

## V1 is the final authority; V2 is layered on top of it

`sdk/packages/core/src/runtime/command-policy/command-risk.ts`

- **645-670** — V2 is layered AFTER V1's hard floor. V2 may **promote** a V1 ASK to ALLOW only
  when **all** of: (a) `v2.promoteToAllow` is set; (b) the V1 ASK is **structure-only**
  (`isStructureOnlyPromotableAsk(finalSource)`); (c) the V1 ASK was specifically caused by an
  **opaque shell composition token** (`opaqueCommands.length > 0`); (d) `finalDisposition` is not
  already `never-auto-approve` (V2 never promotes a hard floor). V2 may **strengthen** V1 ASK to
  `never-auto-approve` when the parser result is source-bound, `v2.downgradeToNeverAutoApprove`
  is set and V1 was ASK or ALLOW. **V2 never weakens V1's verdict** (no DENY→ASK/ALLOW).
- **698-700** — `parserSubjectFaithful = normalized.every(cmd => isArgvFaithfulProjection(cmd))`.
  Every parser-derived promotion is withheld unless every normalized command's rendering is a
  token-faithful projection of the exact argv (the Q2 exact-subject rule).
- **743-790** — the **parser-proven promotion** branch: `hasParserProvenLeaf` (at least one
  per-statement parser-proven source label) AND `v2SourceBound` (`parseConfidence === "complete"`)
  AND `finalDisposition !== "never-auto-approve"` AND `isStructureOnlyPromotableAsk(finalSource)`
  AND the path-bearing evidence binding (per-operand identity + canonical containment +
  authority context bound to the current `workspaceRoots`/`cwd`).
- **781-782** — the structure-only eligible V1 ASK reasons are exactly
  `host_mode_safe_only_fallthrough` and `risk_opaque_composition`. Authority-bearing ASK sources
  (`host_workspace_realpath_authority`, `host_workspace_path_authority`, `host_mode_manual`,
  `host_mode_all_argv_projection_indeterminate`, deny/model-escalation sources) are **not**
  promotable.

`sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts`

- **23-50** — the eight `canPromoteToAllow` gates: (1) parser result bound to the normalized
  source via SHA-256 (`sourceSha256`); (2) protocol version matches; (3) parser status
  `complete`; (4) supported dialect (bash/posix/mksh); (5) no opaque/dynamic constructs;
  (6) no write-like redirects to sensitive targets (else never-auto-approve); (7) every reachable
  simple command independently matches the canonical V1 safe-rule matcher; (8) V1's ASK reason is
  structure-only. **Never** promote a V1 `never-auto-approve`, **never** promote a V1 DENY, and a
  parser result without a matching `sourceSha256` reduces to V1-only behaviour.

`sdk/packages/core/src/runtime/command-policy/command-policy.ts` **625-631** — under mode ALL, a
rendering that is not a token-faithful projection of the exact argv yields
`ask / host_mode_all_argv_projection_indeterminate`.

## What this establishes about the C4 divergences

- `Q2_quote_token.decisionTypedEvidence`: the runtime answer `ask` is produced by a V1 ASK that
  is (at most) structure-only eligible while gate (c) — an opaque composition token caused by the
  rendered input — is absent, so no V2 promotion occurs. The C4 oracle answered `allow` because
  its `PromoteV2` only checked source binding and operand binding; it is a gate abstraction, not
  the production decision.
- `Q2_faithful_positive.source`: an ordinary V1 safe-rule ALLOW keeps its real V1 source
  (`host_mode_safe_only_rule`); `promotion_gate_only` is not a synonym for it, and a genuine V2
  promotion must use a distinct promotion source.

## Residual (not delivered)

The additive versioned successor model `ace02c5.*.dfy` that encodes these three promotion paths
(parser-proven promotion, mode-ALL opaque authority, structure-caused promotion) plus the final
V1 reason/disposition is **not written**. Consequently there is no fresh verify/audit of a C5
successor, no renewed C2 semantic mutation and no new C5 semantic mutant, and the two C4
divergences above remain unresolved. This map is the premise input for that successor.
