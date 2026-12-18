# Declared abstraction assumptions (A1–A7) and C3 scope

| A | Assumption | C3 status |
| --- | --- | --- |
| A1 | activeTask/activeEpoch are the live owner identity; a switch makes prior pending stale | model-proven; production non-reuse not re-established in C3 |
| A2 | task/epoch identities are not reused after a switch | NOT ESTABLISHED in C3 (model allows arbitrary SwitchIdentity; no non-reuse/invalidation witness executed in this session) |
| A3 | production coordinator serializes through one pending slot; model conservatively allows multiple pending | retained as model abstraction; no C3 serialization evidence executed |
| A4 | `eligible=false` abstracts unparseable/unknown input | model abstraction retained |
| A5 | allowRuleMatch is mode-dependent, NOT claimed conserved by Compose | unchanged |
| A6 | three ReplyKind classes exhaustive for coordinator response domain | unchanged |
| A7 | context flags are abstract identities (roots/cwd/operand/evidence binding) | NOT ESTABLISHED in C3 beyond C1 partial |

Abstract-only branches (explicit exclusion):
- `ESatisfy` / `BlockedAsk` / `separateGranted`: no production seam emits an ASK that an ordinary YES cannot satisfy; production encodes non-waivable classes as DENY. Positive separate-authority correspondence is NOT claimed. The model's separate-authority ingress is an abstract premise; the corrected model additionally forbids it from auto-granting unrelated missing ordinary conditions (residual revalidation).
- `modelRequiresApproval` hint escalation: production maps the advisory hint into the same decision lattice; the abstract hint is retained as a class not a grant.

Scope of this session's qualification:
- Formal: corrected model (sha 31a00ddc…) — 106 verified / 0 errors / 0 timeouts; audit 0; no-bypass CLEAN; proof mutants 22/22 killed; W0.2 RED/GREEN probes executed.
- Source gates: repository-hygiene PASS; extension typecheck PASS; AA vitest 14/14.
- NOT done: W1 full correspondence harness, W2 production-layer mutations, W3 canonical VTK registration/negative controls/composed gate.
