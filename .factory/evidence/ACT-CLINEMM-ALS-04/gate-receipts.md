# ACT-CLINEMM-ALS-04 — Gate receipts (exact commands and exit codes)

All commands run from the repository root unless stated. `~/.bun/bin/bun` is bun
1.4.4 (the sandbox shell's `bun` on PATH is none; `node` is not installed).

## Subject identity

- ENTRY_HEAD `eee4798f64a89259807148d68f1ed5a1884c6788`
- ENTRY_TREE `f4635fb351026f0971b350aaedc9d178a40ae93d`
- SUBJECT_HEAD `ce1d08bd9431af359368147922bd6dc1110e761d`
- SUBJECT_TREE `d6b4173a7741eb3204a4dbc9406e20fac26a619e`
- Branch `main`; tracked status clean at entry and at subject; stash list empty.

## Executed gates

### 1. Focused code-intelligence vitest suites (S02, S03–S07)

```
cd apps/vscode
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/code-intelligence-tool.test.ts \
  src/sdk/code-intelligence-registration.test.ts
```
Result: `Test Files 2 passed (2)`, `Tests 26 passed (26)`, `EXIT=0`.
Raw log: `raw/vitest-code-intelligence.log`.

Per-file at first execution:
- `src/sdk/code-intelligence-tool.test.ts`: 22 passed (22) — after one bounded
  fixture correction in the deadline test (the deterministic double was creating
  a fresh never-settling promise for every dispatch; fixed to defer only the
  first dispatch so the post-settlement `ok` path is exercised).
- `src/sdk/code-intelligence-registration.test.ts`: 4 passed (4).

### 2. Repository hygiene (mandatory executable gate)

```
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```
Result: `repository-root hygiene gate PASS: 19237 tracked paths, 0 ephemeral root fixtures`, `EXIT=0`.
Raw log: `raw/repository-hygiene.log`.

### 3. Extension typecheck (mandatory executable gate)

```
cd apps/vscode
~/.bun/bin/bun x tsc --noEmit
```
Result: no output, `EXIT=0`. Raw log: `raw/extension-typecheck.log` (0 lines).

### 4. Dogfood feature conservation recurrence guard

```
~/.bun/bin/bun apps/vscode/scripts/check-dogfood-feature-conservation.ts
```
Result: `OK — 9 runtime capability switch(es) inventoried; every one is enabled in the dogfood profile or carries an explicit, justified exclusion.`, `EXIT=0`.
Raw log: `raw/dogfood-feature-conservation.log`.

## Evidence classification

- S02 registration witness: REAL_PRODUCTION_SEAM (real `createVscodeExtraTools`).
- S03–S07 tool witnesses: REAL_PRODUCTION_SEAM for the tool factory/route; the
  provider dispatch is a deterministic double → SYNTHETIC_REAL.
- S08: SYNTHETIC_REAL only. Actual built-in TS/JS provider witness is NOT
  established (no extension host / VSIX packaging / GUI dogfood authorized).
- LIVE is not claimed. No benchmark or economic claim is made. Illustrative
  request timing observed incidentally in vitest is process-level only (suite
  duration ~8 s, per-test assertions in the 0–6 ms range) and is not a benchmark.

## Redaction / non-leak controls exercised

- No absolute/denied target path appears in a successful result; filtered
  targets only increment `filteredOutLocationCount` (S04 test asserts the
  serialized result does not contain the denied path or the non-file scheme).
- Provider error payload is never serialized (`SECRET_PROVIDER_INTERNALS`
  absent from result, S07).
- Hover command URIs / markdown link actions / HTML are stripped; raw provider
  objects (`isTrusted`) are never emitted (S05).
- Refusals make ZERO provider calls (`host.calls` length assertions, S03, S06, S07).
