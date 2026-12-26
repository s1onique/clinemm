# W5 — committed subject, canonical gates and evidence seal

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01

## Committed source identity

- CONVERGENCE_BASE (canonical upstream variant): 8ec9d953e76e4eeb7052a883f66132af753d66ac
- W2 bounded correction: ce007dcff8200a26cc6c05d7710ab9e83b4b728e
- W4 formal/correspondence: **156b9acb4** ("AA-05-32-C3-C2 W4: actual-execution-context relation model,
  F1-F6 verify/audit, 18/18 semantic mutants, compiled oracle, strict comparator and 18/18 negative
  controls") — 11 files changed, 1233 insertions (+)
- Archive preserved: backup/aa0532-c3c1-alternative-6fe1e38a8 -> 6fe1e38a8 (untouched).
- W4 untracked generated `aa0532c3c2.correspondence-harness-py/` (from `dafny run`) was REMOVED
  before the commit; no generated/cached artifact is tracked.
- Working tree at seal time: clean except this evidence-only seal (committed next).

## Fresh gates on the EXACT committed subject (156b9acb4)

| gate | command | observed |
| --- | --- | --- |
| named regressions | vitest 4.1.10 under bun 1.4.4, 8 witness files, cwd apps/vscode | **8 files, 147/147 tests passed** (aa0524 20, aa0524c1 13, aa0524c2 17, aa0527c1 17, aa0531c1 29, aa0532c3 8, aa0532c2 33, aa0532c3c2 10) |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS**: 28524 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=28523, tree entries=32804) |
| extension-typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` (via w5-extension-typecheck.sh) | **TYPECHECK_EXIT=0**, no diagnostics |
| focused lint | `node_modules/.bin/biome lint --config-path ./biome.jsonc` on the 8 changed apps/vscode source/witness files | measured previously on the corrected subject: checked 8 files, exit 0 |

## Sealed evidence (this directory)

W0-convergence-custody.md, W1-real-route-discriminator.md, W1-rows-raw.txt,
W2-bounded-correction.md, W2-rows-raw.txt, W2-ablation1-rows.txt,
W3-named-suites-and-direct-families.md (+ addendum), W3-c1-c7-panel.md, W3-rows-raw.txt,
W4-formal-mutation.md, W4-mutation-rows.txt, W4-executable-correspondence.md,
W4-correspondence-rows.txt, W5-gates-and-seal.md, w5-extension-typecheck.sh, STATUS-disposition.md.
`SHA256SUMS` covers these committed bytes and is verified with `shasum -a 256 -c`.

## Disposition

**D1 AA05_32_C3_C2_CONVERGED_ACTUAL_CONTEXT_FORMAL_EXECUTABLE_SOURCE_QUALIFIED** — source-only
claim. Route limitation stated explicitly: the ordinary foreground terminal route has an
UNESTABLISHED effective context and is WITHHELD as UNKNOWN (never promoted to a positive), and
direct rows R02/R03/E1/C4 remain outside the abstract model scope.
Constants preserved: FROZEN_DENOMINATOR=98; W02=OPEN; AA0529_PUBLICATION=OPEN/PARKED;
MODEL_SELECTION=NOT_EXECUTED; LIVE=NOT_OBSERVED; LIVE_READINESS=UNKNOWN; ARTIFACT=UNBOUND;
NATIVE_ENFORCEMENT=NOT_EXECUTED; UX_IMPROVEMENT=UNMEASURED; PACKAGING=OPERATOR_OWNED_NOT_EXECUTED.
No push performed; operator handoff only.
