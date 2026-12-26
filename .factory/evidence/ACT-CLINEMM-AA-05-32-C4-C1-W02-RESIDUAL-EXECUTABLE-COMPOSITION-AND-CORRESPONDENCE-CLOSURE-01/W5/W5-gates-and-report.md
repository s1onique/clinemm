# W5 — gates, seal and terminal disposition

ACT: ACT-CLINEMM-AA-05-32-C4-C1-W02-RESIDUAL-EXECUTABLE-COMPOSITION-AND-CORRESPONDENCE-CLOSURE-01

## Gates (measured on the working tree, then re-measured on the committed subject)

| Gate | Command | Observation |
| --- | --- | --- |
| repository-hygiene | `~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | `repository-root hygiene gate PASS: 28591 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| extension-typecheck | `/opt/homebrew/bin/node apps/vscode/node_modules/typescript/bin/tsc --noEmit -p apps/vscode/tsconfig.json` | exit 0, no diagnostics |
| W1 strict comparator | `python3 …/W1/strict-comparator.py` | baseline PASS, 39 controls / 39 intended failures, restore PASS, verdict PASS |
| W2 manager witness | `/opt/homebrew/bin/node apps/vscode/node_modules/vitest/dist/cli.js run --root apps/vscode src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts` | `Test Files 1 passed (1) / Tests 2 passed (2)` |
| parent manifest | `shasum -a 256 -c <parent>/W5/SHA256SUMS` | 31/31 OK |

Biome focused lint was NOT run on the new witness (no gate blocked it); recorded as an honest gap.

## PRODUCTION_DELTA

**NONE.** The only tracked additions are:
- `apps/vscode/src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts` (new additive witness)
- `.factory/evidence/ACT-CLINEMM-AA-05-32-C4-C1-…/**` (this ACT's evidence)

No production source file, no `.dfy` model, no parent evidence, no manifest and no comparator of the
parent was modified: the parent manifest re-verified 31/31 after the additions.

## Scoreboard

| Dimension | Observation |
| --- | --- |
| FROZEN_DENOMINATOR | 98 (unchanged) |
| W01 | C3-C2_BOUNDED_SOURCE_QUALIFIED (unchanged) |
| AA0529_PUBLICATION | OPEN / PARKED (unchanged) |
| MODEL_SELECTION | NOT_EXECUTED |
| LIVE | NOT_OBSERVED |
| ARTIFACT | UNBOUND (installed/VSIX — separate from fixture bytes) |
| LIVE_READINESS | UNKNOWN |
| NATIVE_ENFORCEMENT | NOT_EXECUTED |
| UX_IMPROVEMENT | UNMEASURED |
| PACKAGING | OPERATOR_OWNED_NOT_EXECUTED |
| W1 comparator repair | EXECUTED — RED reproduced, strict successor GREEN |
| B09 / B10 manager-level | EXECUTED — SYNTHETIC_REAL (genuine manager, fixture supervisor) |
| W3 approval→dispatch→artifact | NOT_EXECUTED |
| W4 residual formal/mutation | NOT_EXECUTED |

## Terminal disposition

**D2 — AA05_32_C4_C1_PARTIAL_EXACT_REOPEN_REQUIRED.**

Reason: the ACT's load-bearing D1 conditions include "an actual same-occurrence approved lawful route
dispatch and independently verified artifact" (W3) and "new formal/audit/mutants/executable
correspondence" (W4). Both are NOT_EXECUTED in this bounded continuation; the exact missing
prerequisites are recorded in `W3/W3-approval-composition-disposition.md` and
`W4/W4-formal-disposition.md`.

Delivered and evidence-backed in this ACT (preserved, not weakened):
- the four reproduced comparator defects (Q1–Q4) are closed by an additive strict successor
  comparator with 39 controls (W1);
- the two unexecuted manager observations B09/B10 are closed at SOURCE level through the incumbent
  manager/consumer seams (W2), labelled SYNTHETIC_REAL — no native/live/operator-approval claim.

No production RED was observed; no production correction was authorized or made. Prior parent
findings (C4 D2, its D01 facility observation, its 28/0 formal verify and 17/17 semantic mutants)
are conserved and are not rewritten.

Stop after bounded delivery; no automatic successor.
