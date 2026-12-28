# AAR-01-C3 W4 — gates on the committed subject

Subject: `1a85d3e21` (W2b HEAD). All receipts below are FRESH on that subject
except where explicitly marked.

## Focused tests

Command: `bun --cwd apps/vscode node_modules/vitest/vitest.mjs run --config
vitest.config.ts src/sdk/aar01c1.exact-parsed-operand-authority.witness.test.ts
src/sdk/aar01c2.measured-receiving.witness.test.ts --reporter=json`

Observed (see `w4-focused-tests.json`): exit 0, 13 total / 13 passed / 0 failed
— the FROZEN C1 witness (10/10) plus the C3-corrected receiving witness (3/3:
P01 pair, five-key rows with zero-start negatives + neutral P03, and the two
supporting failure controls). Selection is non-empty and no test was skipped.

## Extension typecheck

Command: `bun x tsc --noEmit -p apps/vscode/tsconfig.json` → exit 0, no output.

## Repository hygiene

Command: `bun factory/scripts/check-repository-hygiene.ts` → exit 0.
Observed: "repository-root hygiene gate PASS: 29854 tracked paths, 0 ephemeral
root fixtures, 0 non-portable tracked paths (committed tree blobs=29853,
tree entries=34396)". Receipt in `w4-repository-hygiene.json`.

## Scoped lint (changed ACT-owned files only)

See `w4-scoped-lint.json`: both changed files lint clean on their proper
configuration route (witness via the app's own `biome.jsonc`, tools/ checker
via the repo-root config). No unrelated file was formatted.

## Formal (fresh)

See `w3-formal-verify-audit.json`:
- frozen C1 model: `dafny verify` → 32 verified, 0 errors; `dafny audit` → 0 findings.
- C3 harness: `dafny verify` → 5 verified, 0 errors; `dafny audit` → 0 findings;
  `dafny run --target:py` → exit 0, ten rows.
- C1 11/11 semantic-mutant kills are cited as INHERITED (frozen model blob
  byte-identical to C1), not as a fresh receipt.

## Frozen invariants (verified)

`git diff --stat 4bf409c39c054c015e333ac281d61f63213d1679..HEAD` shows ONLY:
- `.factory/evidence/ACT-…-C3-…/` (this ACT's evidence),
- `apps/vscode/src/sdk/aar01c2.measured-receiving.witness.test.ts` (admitted witness),
- `tools/formal-verification/verification/aar01c3.correspondence-check.ts`,
- `tools/formal-verification/verification/aar01c3.correspondence-harness.dfy`.

No production file, no frozen C1 model/harness/checker/test, no corpus, no
generated path was touched: PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE,
CORPUS_DELTA=NONE, HARNESS_DELTA=CONCRETE_INPUT_EMISSION_ONLY.
