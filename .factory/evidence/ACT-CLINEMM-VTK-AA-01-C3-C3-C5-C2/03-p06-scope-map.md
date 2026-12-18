# ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2 — P06 production scope or abstract-only exclusion

## Inventory method
Bounded source search over the current production tree
(`apps/vscode/src/`, `sdk/packages/*/src/`, `src/`) for the abstract model symbols
`BlockedAsk`, `ESatisfy`, `blocked_ask` and the model's satisfaction vocabulary.

## Result
No production ingress was found. The symbols occur ONLY in:
- the frozen Dafny model
  `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  (declarations of `BlockedAsk` / `ESatisfy` and their proof obligations); and
- the mutant script `tools/formal-verification/verification/aa01.mutants.ts`
  (mutants that mutate/drop the abstract blocked-ask satisfaction obligation).

There is therefore **no independently satisfiable production ingress** for an abstract
`BlockedAsk`/`ESatisfy` obligation on the current source, and no such obligation can be
reached from ordinary command-authority inputs.

## Disposition: `ABSTRACT_ONLY_EXCLUSION`
- `BlockedAsk`/`ESatisfy` remains an abstract, separate operator requirement represented
  only in the frozen formal model. It is NOT a product feature and is NOT claimed as one.
- No new public authority channel was added, and none is proposed.

## Adjacent real-source classes exercised instead (not a substitute for the abstract model)
| Authority class | Real exercised witness | Observed outcome |
| --- | --- | --- |
| Hard DENY absorbing under bound ALL with model hint | `S04a` (real coordinator + runtime, malformed `cancel_command` with model hint), inherited `X04-4` | deny; 0 admissions; ordinary YES inert (0 dispatch/cancel calls) |
| Genuine manual ASK | `S04c` (real coordinator + runtime + real tool/manager) and inherited `X04-3a/3b` | pending card; NO -> 0 admissions/0 supervisors; genuine manual YES -> 1 admission/1 prepare/1 supervisor, host obligation falsy and no create-only capability |
| Model-hint conservation | `MKT-2c-iii` (bare/unreviewed with hint under ALL), `S04a` | hint never broadens authority; unreviewed mktemp receives no create-only capability |
| Conditional Seatbelt obligation | `S01`, `S01b`, `S02`, `S03a`, `S03b`, `S04b`, `S04d`; inherited `X04-2` | host-issued `mandatorySeatbeltExecution` only from `host_mode_all_seatbelt_required`; fail-closed at manager when unavailable/no backend/prepare throw; per-command capability isolated to the reviewed mktemp |
| Untrusted model-metadata forgery | `S04b`, `X14-4d` | strict schema rejects forged authority fields before approval; competing model-supplied facts lose to host facts and never grant missing/outside operands |

## Carry-forward
This scope is carried into the consolidated P01–P16 correspondence: the abstract
BlockedAsk/ESatisfy requirement is not represented as a delivered product capability, and
its exclusion is source-derived rather than fabricated.
