# ACT-CLINEMM-ALS-05 — Gate receipts (exact commands and exit codes)

All commands run from the repository root unless stated. `~/.bun/bin/bun` is the
toolchain bun (not on PATH). SUBJECT_HEAD `2874b7c57f241b08e148f616eada7ab079f1b6d6`,
SUBJECT_TREE `8d8bc321f9c6c26830cb05fd5d917b5ab06f51aa`.

## 1. Repository hygiene (mandatory)

```
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```

Result: `repository-root hygiene gate PASS: 19581 tracked paths, 0 ephemeral root fixtures`, EXIT=0.
Raw: `raw/repository-hygiene.log`.

## 2. Extension typecheck (mandatory)

```
cd apps/vscode
~/.bun/bin/bun x tsc --noEmit
```

Result: no output, EXIT=0. Raw: `raw/extension-typecheck.log`.

## 3. Six semantic suites (preserved predecessor contract)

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
Raw: `raw/vitest-six-semantic-suites.log`.

## 4. Dogfood feature conservation recurrence guard

```
~/.bun/bin/bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
```

Result: `OK — 9 runtime capability switch(es) inventoried; every one is enabled in
the dogfood profile or carries an explicit, justified exclusion.`, EXIT=0.
Raw: `raw/dogfood-feature-conservation.log`.

## 5. ACT-owned aggregation helper focused tests

```
~/.bun/bin/bun test scripts/__tests__/als05-pair-economics.test.ts
```

Result: `10 pass / 0 fail` (26 expect calls), EXIT=0.
Raw: `raw/vitest-als05-helper.log`.

CLI smoke on a zero-row input (`printf '[]' > /tmp/als05-empty.json`):

```
~/.bun/bin/bun scripts/als05-pair-economics.ts --input /tmp/als05-empty.json --format rows
```

Result: frozen header only, EXIT=0 (no fabricated rows).

## 6. Predecessor evidence manifest verification

```
cd .factory/evidence/ACT-CLINEMM-ALS-04-C3 && shasum -a 256 -c SHA-256SUMS
cd ../ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 && shasum -a 256 -c SHA-256SUMS
```

Result: all entries OK (C3 13/13 OK; D1 artifacts OK). Raw: `raw/predecessor-manifests.log`.

## 7. Reconciliation facts (commands observed)

```
git cat-file -t 4115644f522729241195afb960df380911e38cbd          # commit (present, NOT ancestor)
git cat-file -t 524c264cdb32aac03e511e8ae84d5818c019e3a0          # fatal: could not get object info
git cat-file -t f89fd3e749c0c1a9307d52f6909f99b8b5884184          # fatal: could not get object info
git rev-parse 4115644f:apps/vscode/src/sdk/<file> == git rev-parse HEAD:<file>   # 4 files identical
git rev-parse 28e5e7e68:apps/vscode/src/sdk/<file> == git rev-parse HEAD:<file>  # 4 files identical
```

Raw: `raw/reconciliation.log`, `raw/protected-stashes.txt`.

## 8. Canonical ledger validation and projection check

```
leamas ledger validate
sh factory/scripts/fwl/ledger-render-board.sh --check
```

Pre-settlement result: `ledger validation PASSED` (EXIT=0) and
`OK: generated board matches the canonical ledger` (EXIT=0) — both re-run after
the ledger settlement (evidence add, decision add, ACT close, board render):
`ledger validation PASSED` (EXIT=0) and `OK: generated board matches the
canonical ledger` (EXIT=0).
Raw: `raw/ledger-validate.log`, `raw/board-check.log`.

## 9. Post-settlement gate refresh

Re-run after the ledger settlement and board render on the same committed
production source (SUBJECT_HEAD `2874b7c5…`): repository hygiene PASS (EXIT=0),
extension typecheck EXIT=0 (no output), six semantic suites 6 files / 64 tests
passed (EXIT=0), dogfood feature conservation OK 9 switches (EXIT=0),
aggregation helper 10 pass / 0 fail (EXIT=0), `leamas ledger validate` PASSED
(EXIT=0), board projection `OK` (EXIT=0). Raw logs above are the post-settlement
copies.

## Evidence classification

- REAL_PRODUCTION_SEAM (source): gates above run on unmodified production source.
- SYNTHETIC (unit tests only): aggregation helper tests with constructed input.
- NOT_EXECUTED: S08 real provider witness; live paired campaign; VSIX packaging.
