# ACT-CLINEMM-ALM-05-C5 — W3b trust / provenance / composition witnesses

Date: 2027-01-01
Classification: REAL_PRODUCTION_SEAM (real runtime approval gate, real adapter,
real translator, real component) with one disclosed SYNTHETIC_REAL input.

## 1. Committed witnesses

| Commit | File | Result |
| --- | --- | --- |
| `30ed20b6` | `apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts` | 4 passed |
| `e756e365` | `apps/vscode/src/sdk/__tests__/alm05c5.authority-vocabulary.test.ts` | 3 passed |
| `b4ef23bd` → `1d1a5bef` | `apps/vscode/src/sdk/__tests__/alm05c5.q15-host-gate-composition.test.ts` | 2 passed |

## 2. Genuine host gate → adapter → translator → command row

`alm05c5.q15-host-gate-composition.test.ts` drives the REAL `AgentRuntime`
approval gate (`toolPolicies: { run_commands: { enabled: true, autoApprove: false } }`,
`requestToolApproval` returning `{ approved: false, reason: "authority_not_established",
decision: { kind: "deny", reason: "authority_not_established", source: "host_policy" } }`).

Observed: the executor was never called (real no-start at the receiving seam); the
runtime's model-visible tool-result part carries the typed refusal; feeding that real
host-produced message into the REAL `RuntimeEventAdapter` yields a `content_end`
carrying `policyRefusal`; the REAL `translateSessionEvent` emits a command row with
`policyRefused: true`, `commandExecutionDisposition: "rejected_before_execution"` and
the `authority_not_established` detail (job `cmd_myd6k8qexxujcgsx`).

### 2.1 Blocking defect found and resolved (stale ignored dist)

The first run FAILED: the host-produced part had keys
`["type","toolCallId","toolName","output","isError"]` — no `policyRefusal` — even
though `sdk/packages/agents/src/alm05.policy-refusal.test.ts` passed 12/12 from
source. Cause established by direct inspection: the IGNORED built
`sdk/packages/agents/dist` contained **zero** occurrences of `policyRefusal`
(`grep -c` returned 0), so the extension resolved a stale build predating the ALM-05
host-gate stamping. Rebuilt through the normal package route
(`bun run build` in `sdk/packages/agents`), after which the part carried
`policyRefusal {status:"policy_refused", reason:"authority_not_established",
executed:false, recovery:"authorized_alternative_or_report_blocker"}` and the
witness passed. **No production source was changed to make this pass.** The
incumbent runtime host-gate roster also passes on this subject:
`sdk/packages/agents/src/alm05.policy-refusal.test.ts` — 12 tests passed
(job `cmd_myd6ioj6e81fetbn`).

## 3. Recovery / control-plane conservation (Q07 + Q10)

Three-step scripted model through the same real gate: (1) approval-gated
`run_commands` → host DENY, (2) the model chooses an INDEPENDENTLY AUTHORIZED
different action (`echo`, autoApproved), (3) finish.
Observed (job `cmd_myd6l3ish2udd4lq`): refused executor never called;
`requestToolApproval` invoked **exactly once** (no retry of the refused action, no
ask/card/escalation); the model called exactly 3 times (the refusal manufactured no
extra model call); the independently authorized alternative executed exactly once
(independent authorized work still delivers); and the refused occurrence still
presents as a trusted refusal on the command row.

## 4. Authority vocabulary correspondence (independent extraction)

`alm05c5.authority-vocabulary.test.ts` extracts the closed refusal vocabulary from
the AUTHORITATIVE Elm source `apps/vscode/elm/learn-decision-authority/src/Domain.elm`
(both the `type RefusalReason` constructors and the `refusalReasonTag` mapping) and
compares it bidirectionally with the TS projection `HOST_POLICY_REFUSAL_REASONS`.
Observed (job `cmd_myd6hg33iu4jta2c`): exactly 11 unique tags and 11 constructors with
a one-to-one constructor→tag mapping; the VALID NEIGHBOUR is accepted (the real TS
projection equals the Elm authority — zero missing/extra/duplicate/malformed); and
the comparator is shown to discriminate by rejecting a missing tag (`hard_deny`), an
extra tag (`not_a_real_reason`), a substitution (`stale_owner` → `stale_owners`), a
duplicate, and a malformed tag (`Bad Tag!`).

## 5. Structural applicability: occurrence / authority-generation binding

A targeted source scan for the model's occurrence/generation fields over the runtime
production code (`apps/vscode/src`, `sdk/packages/core/src`, `sdk/packages/agents/src`,
excluding tests) returned **no** `authorityGeneration` at all. The identifier exists
only in
- `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` (the closed
  formal model), and
- `tools/formal-verification/verification/aa01c3c4c1c2c7c3c2c1.scope-adapters.ts`,
  where it belongs to formal scope-adapter arithmetic (`AIO1_LOSS_GEN`,
  `AIO3_ABA_GEN`), not to the runtime approval/receiving path.

Consequence (recorded as scoped applicability, NOT as a passed witness): the runtime
host approval seam that produces the ALM-05 typed refusal has no authority-generation
identity to be stale or foreign, so a runtime Q05c-style stale-generation witness is
**structurally unavailable** at that seam and must not be fabricated (the ACT forbids
a new occurrence/provenance framework). Per the ACT, the fact stays UNKNOWN with the
real path named above rather than being replaced by a chronology heuristic. The
applicable negative is therefore the formal oracle row `Q05c_stale_generation`
(executed, see `w2/W2-FORMAL.md`) plus the absence of any runtime field that could
promote such a claim.

## 6. Still outstanding for this item's condition

- occurrence identity binding at the receiving seam with a valid current positive
  (runtime has toolCallId-based identification; a stale/foreign-occurrence witness has
  NOT been executed);
- duplicate-replay settling at most once;
- scoped mixed-batch sibling behaviour (no false global not-executed);
- fresh-authority conservation for a later occurrence (Q11);
- held Learn→OFF stale non-command/command await cases (Q13).

No attestation is claimed for this item.
