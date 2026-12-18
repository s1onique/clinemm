# AA01 required-coverage map (actual state at this checkpoint)

Independent contract: tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts

## Required proof-family ownership (23 families) vs executed protection

Required families: M01–M20, M20b, M21, M-CAUSAL (23).
Independent proof runner has 22 variants (no M-CAUSAL) — ownership separated from
production applicability.

Executed protection evidence TODAY covers only:
- RP-01-CONTEXT-LOSS (M01, M-CAUSAL): PM-M01 KILLED in isolated worktree, run
  q2mcausalrun1, named tokens UNEXPECTED_MANUAL_PENDING +
  host_workspace_realpath_authority.
- RP-02, RP-06, RP-07 carry prior declared KILLED_CONCRETE_MUTANT status from
  C3-C4 (NOT re-executed under the new isolated producer in this checkpoint).

Families NOT discharged by any executed protection (=> NOT_ESTABLISHED):
M03, M05, M08, M09, M10, M13, M15, M16, M18, M19, M20b, M21.

## Required protections (19) — actual dispositions

KILLED_CONCRETE_MUTANT (declared, 4): RP-01, RP-02, RP-06, RP-07.
NOT_ESTABLISHED (15): RP-03..RP-05, RP-08..RP-19.

Only RP-01 has fresh isolated-execution evidence in this checkpoint (PM-M01).
The coverage guard remains fail-closed (diagnoseAa01RequiredCoverage.ok=false).

## Required scope subproperties (6) — executed evidence

SP-X14-3D-REAL-PARSER (P14)         : NO executed receipt (parent-row-only)
SP-S02-BARRIER (C-SEATBELT)         : NO executed receipt (parent-row-only)
SP-MKT-ROOT-DOWNSTREAM (C-MKTEMP…)  : NO executed receipt (parent-row-only)
SP-AUTO-IDENTITY-ORDER (P09)        : NO executed receipt (parent-row-only)
SP-QUEUE-PROJECTION-JOIN (P15)      : NO executed receipt (parent-row-only)
SP-P06-A2-A7-SCOPE (P06)            : NO executed receipt (parent-row-only)

The coverage guard currently checks these only by parent row membership in
rosterRowIds (a known weakness); binding each to exact fresh executed
case/artifact evidence is still outstanding.

## Correspondence rows

Required rows P01–P16 and controls (8) are registered on VTK_AA_01_TARGET; no
fresh correspondence producer run was executed for this checkpoint.
