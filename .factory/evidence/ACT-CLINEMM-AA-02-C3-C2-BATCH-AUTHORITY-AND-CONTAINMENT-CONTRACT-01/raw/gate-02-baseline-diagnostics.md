# gate-02-core-command-policy — pre-existing baseline diagnostics (UNRELATED to this ACT)

Command: `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/command-policy`
Result: 32 passed / 2 failed suites, 1052 tests passed, 65 skipped.

Both failing suites are PRE-EXISTING baseline defects in committed fixtures that this
ACT's delta does not touch (neither file is modified by this ACT):

1. `src/runtime/command-policy/structured-command-risk.phase2-provenance.test.ts`
   `Error: V3 helper binary missing for supported platform darwin-arm64; run bash parser-helper-src/cross-compile.sh to build it.`
   Cause: environment prerequisite (uncompiled Go parser-helper v3 dist). Not a
   regression: `sdk/packages/core/parser-helper-src/dist/parser-helper/darwin-arm64/`
   does not exist in this checkout.

2. `src/runtime/command-policy/path-authority.temporary-external.test.ts`
   `ReferenceError: mkdirSync is not defined` (line 56) — the committed test file
   imports `existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync`
   from `node:fs` but NOT `mkdirSync`. Introduced by commit ad8f3094c
   (TEMPORARY-EXTERNAL-PATH-AUTHORITY01) and reproducible without this ACT's delta.

Neither suite is in this ACT's subject; no fix is attempted (out of scope).
Every other command-policy / command-risk / structured-command-risk / path-authority
/ parser-provenance suite PASSED on the corrected source.
