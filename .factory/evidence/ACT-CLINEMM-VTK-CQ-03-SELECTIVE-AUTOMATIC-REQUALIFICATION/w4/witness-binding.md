# W4 — Genuine STALE → CURRENT witness: NOT AVAILABLE (D2)

## Required witness (D1)

From a fresh committed-subject inventory, one actually **STALE**, **supported**,
registered kernel selected after preflight; the workflow invokes the actual gate
once on the pinned subject; a genuine raw receipt + successor acceptance is
published; status recomputed on the committed candidate records
**STALE → CURRENT for that same exact declared scope**; a repeat run is
**REUSE with zero invocations**.

## What the committed subject actually offers

Inventory on committed subject `4ac1e19be7dc21bf18860984ab1ec78e3dedc0ff`
(tree `418ee478be861b8e0eb632bc1f030fcd9c97ff81`), command
`bun tools/formal-verification/status/freshness-status.ts --ref HEAD`
(raw: `inventory-head.json`): **21 subjects — CURRENT 1 / STALE 6 / UNKNOWN 13 /
NOT_QUALIFIED 1**.

| STALE subject (all 6) | Class | Supported? | Why |
| --- | --- | --- | --- |
| `vtk-target.vtk-rid-recovery-attribution` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |
| `vtk-target.vtk-toca-terminal-authority` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |
| `vtk-target.toca.committed-handoff-settlement` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |
| `vtk-target.vtk-08-completion-admission` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |
| `vtk-target.vtk-09-publication-fencing` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |
| `vtk-target.vtk-aa-01-auto-approval-authority` | `GATE_TARGET` | no | `UNSUPPORTED_GATE_TARGET_ROUTE` |

Every STALE subject's reasons include `TOOLCHAIN_IDENTITY_INCOMPLETE` alongside
`INPUT_CHANGED` and `LEGACY_UNRECORDED_REQUIRED_INPUTS`.
`parseGateTargetReceipt` never records solver / pinned-environment / node /
lemmascript identity, so a `GATE_TARGET` subject **cannot reach CURRENT** under
the status authority even after a successful rerun. Executing it would not create
the required transition, and publishing it would be an unearned CURRENT.

Among the 7 supported `GATE_KERNEL` routes: **1 CURRENT**
(`vtk-kernel.editor-auto-approval`) and **6 UNKNOWN** with `changed=[]`
(`LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE`). No
supported subject is STALE.

Therefore the D1 witness is **unavailable**, not skipped. Per the ACT contract,
UNKNOWN → CURRENT is not substituted for the required STALE → CURRENT witness, and
no synthetic or manufactured stale receipt was produced.

## What was therefore NOT done (honest NOT_EXECUTED)

- No live gate invocation was run: there is no eligible supported STALE subject to
  select, and a bounded `UNKNOWN → CURRENT` run on a pinned kernel would not
  satisfy D1 (optional, and not performed to avoid an unearned/misleading CURRENT).
- No successor receipt or accepted-index entry was published; the accepted index
  still contains exactly the C1 entry
  `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`, and no historical receipt was touched.
- The read-only plan (`w2/plan-head.json`) confirms the workflow itself refuses
  execution here: every subject carries `BLOCKED_NOT_EXPLICITLY_SELECTED` and
  `BLOCKED_DRY_RUN_ONLY`; the 6 STALE entries additionally carry
  `UNSUPPORTED_GATE_TARGET_ROUTE`.

## What IS established (so D1 is reachable later)

- The workflow selects, preflights and would execute a supported STALE subject
  correctly — proven by the bounded controls C05 (one correct supported
  invocation for a registered STALE+ready subject) and C10 (coherent successor
  publication, prior receipt untouched) in `w2/controls-selective-observed.txt`.
- The real seams are wired and observed healthy on the committed subject
  (`w2/seam-preflight-and-drift-observed.json`): drift `ok=true`, pinned
  environment `ok=true`.
- The W1 integrity boundary that had to be closed before any automated publication
  is closed (RED→GREEN, `w1/`).

## Exact reopen condition

Either of the following makes D1 earnable without changing this ACT's design:

1. A supported registered `GATE_KERNEL` subject becomes genuinely STALE (i.e. one
   of its registered required inputs changes while its acceptance is still
   supported and its route closure is complete) — then run
   `bun tools/formal-verification/status/selective-requalify.ts --execute
   --select <that vtk-kernel.subjectId> --receipt-dir <ACT-owned dir>` on the
   pinned subject and record the STALE → CURRENT transition; or
2. A `GATE_TARGET` receipt route is delivered (separate bounded ACT) that records
   the load-bearing toolchain identity so `parseGateTargetReceipt` can establish
   completeness, making the 6 STALE targets supported and CURRENT-reachable.

Reopen also requires the same preflight: pinned devShell runs offline
(`XDG_CACHE_HOME` writable) with dafny 4.11.0 / z3 4.16.0 / node major 22 / bun
present, and a clean tracked worktree at the executed subject commit.
