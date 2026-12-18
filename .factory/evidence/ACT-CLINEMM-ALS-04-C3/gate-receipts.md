# ACT-CLINEMM-ALS-04-C3 — Gate receipts (exact commands and exit codes)

All commands run from the repository root unless stated. `~/.bun/bin/bun` is the
toolchain bun (not on PATH).

## Subject identity

- ENTRY_HEAD `dffd1893f77ff7616f383c724c24557ac0649a63`
- ENTRY_TREE `453c364748df461022f375548e36b6c4dc715e98`
- SUBJECT_HEAD `4115644f522729241195afb960df380911e38cbd`
- SUBJECT_TREE `58ac85663880fe1e5db357017b4443d52b9c99d3`
- Branch `main`; tracked status clean at entry; stash list empty.

## Executed gates (run on SUBJECT)

### 1. Focused code-intelligence vitest suites

```
cd apps/vscode
~/.bun/bin/bun x vitest run src/sdk/code-intelligence-tool.test.ts \
  src/sdk/code-intelligence-registration.test.ts \
  src/sdk/code-intelligence-boundary-c1.test.ts \
  src/sdk/code-intelligence-boundary-c2.test.ts \
  src/sdk/code-intelligence-boundary-c3.test.ts \
  src/sdk/code-intelligence-boundary-c3-lifecycle.test.ts
```

Result: `Test Files 6 passed (6)`, `Tests 61 passed (61)`, `EXIT=0`.
Raw log: `raw/vitest-c3.log`. Per-file: tool 21, registration 6, c1 17, c2 7,
c3 7, c3-lifecycle 3.

### 2. Extension typecheck (mandatory executable gate)

```
cd apps/vscode
~/.bun/bin/bun x tsc --noEmit
```

Result: no output, `EXIT=0`. Raw log: `raw/extension-typecheck.log` (0 lines).

### 3. Repository hygiene (mandatory executable gate)

```
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```

Result: `repository-root hygiene gate PASS: 19374 tracked paths, 0 ephemeral root fixtures`, `EXIT=0`.
Raw log: `raw/repository-hygiene.log`.

### 4. Dogfood feature conservation recurrence guard

```
~/.bun/bin/bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
```

Result: `OK — 9 runtime capability switch(es) inventoried; every one is enabled in the dogfood profile or carries an explicit, justified exclusion.`, `EXIT=0`.
Raw log: `raw/dogfood-feature-conservation.log`.

### 5. Canonical ledger validation

```
leamas ledger validate
```

Result: `ledger validation PASSED`, `EXIT=0`. Raw log: `raw/ledger-validate.log`.

### 6. Scoped diff and stash conservation

```
git diff --stat dffd1893f77ff7616f383c724c24557ac0649a63 HEAD -- apps/vscode/src
git stash list
```

- Scoped delta: 9 files, +1214 / -96 (`raw/protected-delta.txt`) — 5 production,
  2 conserved tests, 2 new tests.
- Stash list: empty (`raw/protected-stashes.txt`).

### 7. Pre-fix RED on admitted ENTRY_HEAD

```
cd apps/vscode
~/.bun/bin/bun x vitest run src/sdk/code-intelligence-boundary-c3.test.ts \
  src/sdk/code-intelligence-boundary-c3-lifecycle.test.ts
```

Result on ENTTRY_HEAD production blobs (fixes removed): `Test Files 2 failed (2)`,
`Tests 8 failed | 2 passed (10)`, `EXIT=1`. Raw log: `raw/red-vitest-c3.log`.

## Evidence classification

- F13/F14/F15/F16 source closure: REAL_PRODUCTION_SEAM with doubled editor
  transport/provider.
- S08 actual built-in TS/JS provider: NOT_EXECUTED (see `provider-not-executed.md`).
