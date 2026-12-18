# ACT-CLINEMM-ALS-04-C2 — Gate receipts (exact commands and exit codes)

All commands run from the repository root unless stated. `~/.bun/bin/bun` is the
toolchain bun (not on PATH).

## Subject identity

- ENTRY_HEAD `ae0d01ab539385e1326cd3ea7362ea3768e592aa`
- ENTRY_TREE `5e2a3d338c2452e696ddcc59ba8c7025acc65b85`
- SUBJECT_HEAD `b090afbd2f4f3eefafc19b679e1fa7d28ea5793c`
- SUBJECT_TREE `92f064a28065645429be82d9f4b9cc5fd581d9b4`
- Branch `main`; tracked status clean at entry; stash list empty.

## Executed gates

### 1. Focused code-intelligence vitest suites (Q01–Q06, Q08)

```
cd apps/vscode
~/.bun/bin/bun x vitest run src/sdk/code-intelligence-tool.test.ts \
  src/sdk/code-intelligence-registration.test.ts \
  src/sdk/code-intelligence-boundary-c1.test.ts \
  src/sdk/code-intelligence-boundary-c2.test.ts
```

Result: `Test Files 4 passed (4)`, `Tests 52 passed (52)`, `EXIT=0`.
Raw log: `raw/vitest-c2.log`.

Per-file:
- `code-intelligence-tool.test.ts`: 22 passed (conserved)
- `code-intelligence-registration.test.ts`: 6 passed (conserved)
- `code-intelligence-boundary-c1.test.ts`: 17 passed (conserved)
- `code-intelligence-boundary-c2.test.ts`: 7 passed (NEW)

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

Result: `repository-root hygiene gate PASS: 19323 tracked paths, 0 ephemeral root fixtures`, `EXIT=0`.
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
git diff --stat ae0d01ab5 HEAD -- apps/vscode/src
git stash list
```

- Scoped delta: 5 files, +844 / -71 (`raw/protected-delta.txt`)
- Stash list: empty (`raw/protected-stashes.txt`)

## Evidence classification

- F08 real session read authority: REAL_PRODUCTION_SEAM (real `ClineIgnoreController`).
- F09/F10/F11 tool authority, temporal continuity, deadline/lane: REAL_PRODUCTION_SEAM with doubled editor transport/provider.
- S08 / Q07 actual built-in TS/JS provider: NOT_EXECUTED (see summary §6).
