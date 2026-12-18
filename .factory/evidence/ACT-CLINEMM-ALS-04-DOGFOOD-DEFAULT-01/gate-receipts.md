# ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — Gate receipts (exact commands and exit codes)

All commands run from the repository root unless stated. `~/.bun/bin/bun` is the
toolchain bun (not on PATH). SUBJECT_HEAD `524c264cdb32aac03e511e8ae84d5818c019e3a0`,
SUBJECT_TREE `1f3c348b554a84aebd57c5a56259a825a476b0f8`.

## 1. Six semantic suites (tool + registration + C1/C2/C3 boundary + C3 lifecycle)

```
cd apps/vscode
~/.bun/bin/bun x vitest run src/sdk/code-intelligence-tool.test.ts \
  src/sdk/code-intelligence-registration.test.ts \
  src/sdk/code-intelligence-boundary-c1.test.ts \
  src/sdk/code-intelligence-boundary-c2.test.ts \
  src/sdk/code-intelligence-boundary-c3.test.ts \
  src/sdk/code-intelligence-boundary-c3-lifecycle.test.ts
```

Result: `Test Files 6 passed (6)`, `Tests 64 passed (64)`, EXIT=0.
Raw log: `raw/vitest-six-semantic-suites.log`. Per-file: tool 21, registration 9,
c1 17, c2 7, c3 7, c3-lifecycle 3. (C3 roster was 61; +3 = the new activation
matrix, unknown-profile/malformed-override and dogfood-default authority-
conservation witnesses; the former EXPLICIT_OPT_IN default-off witness was
replaced, and the disabled-dogfood omission witness added.)

## 2. Feature-default conservation suites (all other registry entries)

```
cd apps/vscode
~/.bun/bin/bun x vitest run src/sdk/__tests__/dogfood-feature-profile.test.ts \
  src/sdk/__tests__/dogfood-all-features01.daf01.test.ts \
  src/sdk/__tests__/twl-verified-execution-dogfood-defaults01.vedd01.test.ts \
  src/sdk/dogfood-autonomous-execution-resource-grant.aer02.test.ts \
  src/sdk/__tests__/structured-command-join01.bwa02c3.w3.test.ts \
  src/sdk/__tests__/structured-command-join01.bwa02c4.q06q07.test.ts \
  src/sdk/__tests__/structured-command-join01.bwa02c4.q13.test.ts \
  src/sdk/__tests__/structured-command-join01.bwa02c4.q15.test.ts
```

Result: `Test Files 8 passed (8)`, `Tests 43 passed (43)`, EXIT=0.
Raw log: `raw/vitest-feature-default-conservation.log`.

## 3. Extension typecheck (mandatory executable gate)

```
cd apps/vscode
~/.bun/bin/bun x tsc --noEmit
```

Result: no output (0 lines), EXIT=0. Raw log: `raw/extension-typecheck.log`.

## 4. Repository hygiene (mandatory executable gate)

```
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```

Result: `repository-root hygiene gate PASS: 19459 tracked paths, 0 ephemeral root fixtures`,
EXIT=0. Raw log: `raw/repository-hygiene.log`.

## 5. Dogfood feature conservation recurrence guard

```
~/.bun/bin/bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
```

Result: `[dogfood-feature-conservation] OK — 9 runtime capability switch(es) inventoried;
every one is enabled in the dogfood profile or carries an explicit, justified exclusion.`,
EXIT=0. Raw log: `raw/dogfood-feature-conservation.log`.

## 6. Canonical ledger validation

```
leamas ledger validate
```

Result: `ledger validation PASSED`, EXIT=0. Raw log: `raw/ledger-validate.log`.

## 7. Board projection drift check

```
sh factory/scripts/fwl/ledger-render-board.sh --check
```

Result: `OK: generated board matches the canonical ledger`, EXIT=0.
Raw log: `raw/board-check.log`.

## 8. Scoped diff and stash conservation

```
git diff --stat ea46ed11d45da86ee641fff1af31354064496181 524c264cdb32aac03e511e8ae84d5818c019e3a0
git stash list
```

- Scoped delta: 4 files, +233 / -39 (`raw/protected-delta.txt`) — 1 registry
  default (+ truthful comment/justification), 1 comment-only registration-seam
  documentation, 1 registration/activation matrix suite, 1 W9 conservation
  expectation.
- Stash list: `stash@{0}: On main: SEP01-baseline-vscode` — the protected stash
  conserved (`raw/protected-stashes.txt`).

## 9. Pre-existing unrelated failures (baseline reproduction, NOT caused by this ACT)

On the UNMODIFIED baseline (the four edited files restored with `git checkout --`
and the suite re-run), before any edit:

- `src/sdk/__tests__/task-work-ledger.dogfood-engineering-carrier-activation01.deca01.test.ts`
  → `Test Files 1 failed (1)`, `Tests 1 failed | 18 passed (19)` — deterministic
  pre-existing failure (asserts `executableQualification.source === "disabled_default"`
  while the incumbent tree resolves `dogfood_profile_default`).
- `src/sdk/__tests__/structured-command-join01.bwa02c4.q09.test.ts`
  → `Tests 4 failed (4)` — real-subprocess environment limitation in this sandbox
  (the joined command exits immediately, elapsed 12–20 ms).

Neither suite is in the selected gate set; both reproduce identically with and
without the ACT change and involve no `code-intelligence` code.

## Evidence classification

- Activation matrix + registration + authority conservation: REAL_PRODUCTION_SEAM
  (real registry, real activation resolver, real `createVscodeExtraTools` builder,
  real tool handler, real incumbent read policy) with doubled editor transport and
  provider payloads.
- S08 actual built-in TS/JS provider: NOT_EXECUTED (no isolated Extension
  Development Host was launched; VSIX packaging/installation is NOT_AUTHORIZED).
- No actual editor session is claimed on the basis of transport doubles.
