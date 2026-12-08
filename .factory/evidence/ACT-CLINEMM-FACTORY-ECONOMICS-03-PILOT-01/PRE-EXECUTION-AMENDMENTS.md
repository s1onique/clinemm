# Pre-Execution Amendments to the Frozen Paired Experiment

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Item: execution continuation (operator-authorized)
Recorded: 2026-12-08, **before** either arm was executed.

The frozen specification `EXPERIMENT-SPEC.md` is preserved **unchanged**. These six
bounded amendments constrain how it is executed; where an amendment is more restrictive
than the frozen text, the amendment governs. None of them widens the treatment, the
measured endpoints, the acceptance criteria or the resource envelope.

---

## A1 — Treatment label and invariant preservation

The treatment is `INSTRUCTION_SURFACE_ABLATION`: the arms differ in the **instruction
surface content delivered to the model**, not in a procedural-governance mechanism.
Arm B (`FACTORY-LEAN.md`) is a shortened instruction surface, not an isolated
governance ablation, and it is not described as one.

All applicable repository trust, security and operator-authority constraints are
preserved identically in both arms. The treatment changes instruction content only:
no feature flag, no tool policy, no sandbox, no stop authority, no approval lifecycle
and no checkpoint configuration differs between arms.

## A2 — Scope of the smoke scenario

The capitalize scenario is executed as **execution-path and economic-accounting smoke
qualification**. Its outcome qualifies (a) that the headless path delivers the intended
instruction surface and (b) that attempts, tokens, cost and wall time can be accounted
per arm. It is **not** generalized to production engineering quality, to Factory's
engineering value, or to any statement about real tasks.

## A3 — Oracle containment

The independent acceptance oracle (`.factory/evidence/.../oracle/accept.ts`) runs
**outside** both arm workspaces, with a finite timeout, under the same containment for
both arms. It never receives or reads provider credentials: it imports only the arm's
delivered `utils.ts` and asserts behaviour. Evaluated code therefore never runs with
provider credentials in its environment.

## A4 — Delivered-surface verification

Marker presence alone does not establish the treatment. Per arm, the **resolved**
instruction surface is captured before inference (`cline … config --json`, the
incumbent `UserInstructionConfigService` resolution), and the **delivered** instruction
surface is captured from that arm's own full provider-request capture
(`CLINE_CAPTURE_PROVIDER_REQUEST=full`). Both must agree with the arm's intended
condition, and each arm must be free of the other arm's unique markers.

## A5 — Pinned identity and isolation

Pinned identically in both arms: provider `minimax`, model `MiniMax-M3`, reasoning
`--thinking medium`, tool policy preset (`-y`), task timeout `-t 180`, the incumbent
runtime feature profile (unchanged), and the acceptance oracle. Isolation is by
**separate arm configuration/data directories** (`--config <arm>/cline-home`, giving
`<arm>/cline-home/data/{sessions,logs,db,settings}`), plus separate workspaces and
separate capture directories.

## A6 — Finite ceilings and attempt conservation

Per arm: exactly one execution, one task iteration loop bounded by the scenario's
`180` s timeout, and an outer wall-clock ceiling of `420` s enforced by `timeout`.
All incurred attempts are counted, including failed, retried or cancelled ones; no
attempt is suppressed or discarded from the accounting. No second pair is authorized.
