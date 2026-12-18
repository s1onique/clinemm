# Producer and gate hardening + negative controls

## Producer defects corrected (prior C3-C4 producer)

1. It wrote production mutation bytes into the AUTHORITATIVE checkout.
   → New producer runs in a fresh detached git worktree of the frozen clean
   subject. Authoritative checkout never mutated (source sha conserved).
2. It overwrote baseline/restored report filenames across suites (shared
   `.pm-<tag>.json`).
   → Unique artifact names by variant, phase and suite, bound by alias + SHA-256
   + run id, with pre-existing/reused-name refusal.
3. It accepted any non-empty failure message as a kill.
   → A kill now requires: readable JSON, exit 1 (semantic test failure, not
   compile/setup), no timeout/signal, designated case present exactly once,
   status `failed` (never `skipped`), and the REASON contains every registered
   semantic token for the variant.

## Gate validator hardening (aa01VerifyProductionDetail)

- Recomputes the expected mutant from the FROZEN original + registered unique
  edit (unique anchor == 1), compares ORIGINAL_SHA256 and MUTANT_SHA256 —
  no bare 64-hex presence check.
- Validates WITNESS_SHA256 against the current witness suite file.
- Requires the registered semantic discriminator tokens in REASON.
- Requires a single RUN identity; binds raw ARTIFACT alias→file→digest with
  exact alias set, exact file names (derived from RUN/suite/variant), file
  existence in the run directory, digest equality, and one-alias-per-file.
- Synthetic fixture (`aa01SyntheticReceipt`) and the incumbent positive test
  now materialise consistent synthetic artifacts and recomputed hashes.

## Added negative controls (all REJECTED at AA01_DETAIL_INTEGRITY)

- PRODUCTION_WRONG_MUTANT_HASH — valid-looking 64-hex but not the recomputed hash
- PRODUCTION_MISSING_ARTIFACT — bound artifact file deleted
- PRODUCTION_ARTIFACT_TAMPERED — bound artifact bytes altered
- PRODUCTION_WRONG_RUN_ID — RUN id changed so artifact filenames no longer match
- PRODUCTION_SKIPPED_CASE — EXIT=0 (not a semantic test failure)
- PRODUCTION_MISSING_SEMANTIC_TOKEN — REASON stripped of registered tokens

## Executed results

- `gate-full-tests.log`: full gate regression file 106 pass / 0 fail
  (495 expect() calls).
- `gate-aa-tests.log`: targeted AA gate subset 4 pass (incumbent AA01 controls)
  plus the 5 W0 required-coverage tests (separate run, both green).
- All 6 new production negative controls are exercised inside
  AA01-NEGATIVE-CONTROLS and reject at AA01_DETAIL_INTEGRITY.
