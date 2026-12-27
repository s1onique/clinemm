# W5 — focused gates on the ACT-owned subject

ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
PRODUCTION_DELTA=NONE. All ACT-owned deltas are ADDITIVE new files; no predecessor, production,
config, gate or corpus byte was edited.

## 1. Focused Biome lint (incumbent VS Code package route, raw exit captured)

Route (exact): run from `apps/vscode` with the incumbent package executable

```
./node_modules/.bin/biome lint --config-path ./biome.jsonc \
  --no-errors-on-unmatched --files-ignore-unknown=true --diagnostic-level=error \
  src/sdk/aa0532c4c3.w02-manager-projection.witness.test.ts \
  src/sdk/aa0532c4c3.w02-approval-receiving.witness.test.ts
```

- First attempt: exit 1 — `lint/correctness/noUnusedImports` for `afterEach` in
  `aa0532c4c3.w02-approval-receiving.witness.test.ts`. The unused import was removed.
- Re-run after the fix: exit 0 — `Checked 2 files in 58ms. No fixes applied.`
- Frozen C4-C2 regression lint (unchanged bytes):
  exit 0 — `Checked 2 files in 56ms. No fixes applied.`

No configuration file was edited; no suppression flag was added. The runner `node` is not on the
shell PATH, so the lint subprocess used the approved provider `/opt/homebrew/bin/node` via a
PATH-scoped subprocess (cwd `apps/vscode`).

## 2. Targeted Vitest suites (incumbent route, raw exit 0)

```
/opt/homebrew/bin/node apps/vscode/node_modules/vitest/dist/cli.js run --root apps/vscode \
  src/sdk/aa0532c4c3.w02-manager-projection.witness.test.ts \
  src/sdk/aa0532c4c3.w02-approval-receiving.witness.test.ts \
  src/sdk/aa0532c4c2.w02-manager-integrity.witness.test.ts \
  src/sdk/aa0532c4c2.w02-approval-composition.witness.test.ts \
  src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts \
  src/sdk/aa0532c4.w02.admission.witness.test.ts
```

| Witness | Tests |
| --- | --- |
| `aa0532c4c3.w02-manager-projection.witness.test.ts` (new, W1) | 10 passed |
| `aa0532c4c3.w02-approval-receiving.witness.test.ts` (new, W2) | 6 passed |
| `aa0532c4c2.w02-manager-integrity.witness.test.ts` (frozen regression) | 9 passed |
| `aa0532c4c2.w02-approval-composition.witness.test.ts` (frozen regression) | 3 passed |
| `aa0532c4c1.w02-residual-manager.witness.test.ts` (frozen regression) | 2 passed |
| `aa0532c4.w02.admission.witness.test.ts` (frozen regression) | 5 passed |

`Test Files 6 passed (6)` / `Tests 35 passed (35)`. No selector was empty, no mandatory row skipped.

## 3. Formal gates (fresh on this subject, dafny 4.11.0)

See `W3/verify-audit-receipts.json` and `W3/mutation-rows.txt`:

- refinement `aa0532c4c3.w02-receiving-projection.dfy`: verify exit 0 `24 verified, 0 errors`, audit 0 findings
- harness `aa0532c4c3.correspondence-harness.dfy`: verify exit 0 `1 verified, 0 errors`, audit 0 findings
- frozen residual model: audit 0 findings, bytes unchanged (`45b97119…`)
- compiled oracle `dafny run --target:py`: exit 0, 14 rows (`W4/oracle-fresh.txt`)
- one-site Dafny semantic mutants: 5/5 KILLED; executable projection mutants: 7/7 REJECTED_AT_INTENDED
- inherited C4-C2 K01..K17 receipt (17/17 killed) inherited by digest identity over unchanged bytes

## 4. Strict correspondence (W4)

| Scope | Verdict | expected | directPresent | matchedFields | missing | mismatch | invariantFailures | excluded | in-scope controls rejected |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| manager | PASS | 7 | 7 | 31 | 0 | 0 | 0 | 1 | 16/16 |
| approval | PASS | 6 | 6 | 23 | 0 | 0 | 0 | 1 | 14/14 |
| full (combined) | PASS | 13 | 13 | 54 | 0 | 0 | 0 | 1 | 25/25 |

All three runs restored the baseline identically after the control campaign
(`BASELINE_RESTORED`, `identical_to_initial_baseline=true`). The single excluded key is
`A05_NATIVE_COMPOSED_ARTIFACT` (MODEL_ONLY) and it is validated as excluded rather than counted
as direct coverage.

## 5. Runtime deviations recorded (not substituted)

| Tool | Declared by repository | Measured here |
| --- | --- | --- |
| Bun | 1.4.2 | not resolvable on this shell PATH (`zsh:1: command not found: bun`) |
| Node | >= 22 | `/opt/homebrew/bin/node` v26.0.0 (deviation from declared 22; approval provider path) |
| Dafny | 4.11.0 (pinned) | 4.11.0 |
| Python | n/a | 3.12.14 |

`bun run verify:repository-hygiene` and `bun run` typecheck scripts cannot be invoked from this
shell because `bun` is not available; the host-verification items `repository-hygiene` and
`extension-typecheck` remain HOST-executed obligations on the committed subject and are NOT
self-attested here.

## 6. Host verification items

`repository-hygiene` and `extension-typecheck` are `executable_verification` obligations owned by
the host on the committed final subject. They were not fabricated and not self-attested in this
ACT.
