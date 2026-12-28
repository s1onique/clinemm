# AAR-01 — W4 terminal report

## Disposition

**D2 — `AAR01_BOUNDED_IMPLEMENTATION_OR_EFFECTIVENESS_QUALIFICATION_RESIDUAL`**
with the specific finding **NOT_REPRODUCED / already covered**.

The ACT's own stop condition was reached:

> "If no independently authorized recoverable opacity-only gap exists, record
> NOT_REPRODUCED / already covered and stop implementation (D2 or D3 as
> applicable). User still benefits from the finding."

## What was actually established (executable evidence)

Real-production-seam probes (`w1-recovery/probe/aar01.seam-probe.ts`,
vitest exit 0, 4 tests) under task-scoped ALL, with and without
`applySeatbeltAuthorityEnvelope(auth, "seatbelt-experimental")`:

1. Every no-additional-effect custody/inventory composite is **already
   auto-approved** under task ALL via AA-02-C3 V2 structured promotion
   (`risk_v2_structured_promotion`), with `mandatorySeatbeltExecution: true`
   conserved when the Seatbelt envelope is stamped. Covers `&&`, `|`, `;`,
   `||`, absolute `cd &&`, `find`, `head`/`tail`/`cat`.
2. Residual ASK shapes each have a genuinely **non-neutral premise**
   (redirect leaf, subshell, `;`-cwd transition, or `path-authority-unbound`
   from the operand-tokenisation handoff) — never opacity alone.
3. The AA-05-15 reformulation path already removes the approval card for the
   avoidable `composition-leaf-refusal` / `cwd-composition-ineligible` classes
   (observed live in this session as prose refusals).

## What was NOT delivered (and why)

| Arm | Status | Reason |
| --- | --- | --- |
| W1b operator switch `CLINEMM_AA_RECOVERY_MODE` | NOT IMPLEMENTED | no eligible subject to recover; a permissive switch with no reproduced gap would violate the ACT's "do not implement a permissive approximation" |
| W1c ablation/restore, P01–P04/N01–N10 panel | NOT EXECUTED | conditional on a reproduced RED |
| W2 paired measured approval reduction | NOT EXECUTED | no baseline pending episode in the eligible class |
| W3 Dafny successor + mutants + correspondence | NOT EXECUTED | conditional on changed contract; Dafny 4.11.0 was confirmed available (`/run/current-system/sw/bin/dafny`) but no contract changed |
| W4 production commit | NO PRODUCTION DELTA | zero production bytes touched; this is an evidence-only commit |

## Conservation

- Default policy byte-identical (no source edit).
- No blanket bypass, no new ALLOW, no R5 change, no approval-lifecycle change.
- `CORPUS_DELTA=NONE`. Frozen ledger and predecessor formal/evidence untouched.
- Foreign untracked files (`apps/vscode/src/sdk/__tests__/opd01c9c2c16.*`,
  `apps/vscode/vitest.config.opd01c9c2c16.ts`) preserved, not staged.
- No push, no VSIX/packaging, no dependency/PATH change.

## Evidence class

**REAL_PRODUCTION_SEAM / SYNTHETIC_REAL** (real canonical policy + real V2
parser helper + real host authorization assembly, inert fixtures).
`LIVE=NOT_OBSERVED`, installed artifact UNBOUND, `WAIT_REDUCTION=NOT_MEASURED`.

## Nearest lawful prerequisite for a D1 successor

A reproduced task-ALL subject where the opacity gate is the *sole* avoidable
refusal AND every operand/effect is independently bound by host evidence.
Candidate direction: the `;`-separated operand-tokenisation handoff
(`apps/cli;` vs `apps/cli`) — but `path-authority-unbound` is deliberately the
required-consent class, so that route belongs to ACE/AA, not to AAR's bounded
opt-in recovery.
