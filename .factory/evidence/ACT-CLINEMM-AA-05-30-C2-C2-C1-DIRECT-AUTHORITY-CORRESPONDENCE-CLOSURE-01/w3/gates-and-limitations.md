# W3 — FOCUSED GATES AND HONEST LIMITATIONS

## 1. Focused witness (fresh, on the frozen subject)

| suite | result |
| --- | --- |
| `src/sdk/aa0530c2c2c1.direct-authority-observed-rows.test.ts` | **5 passed / 0 failed** (17 DIRECT observed rows) |

Command actually executed:

```
PATH=<nix nodejs-24.19.0>/bin:$PATH \
  apps/vscode/node_modules/.bin/vitest run --root apps/vscode \
  --config vitest.config.ts src/sdk/aa0530c2c2c1.direct-authority-observed-rows.test.ts
```

## 2. Gates NOT executable in this environment (reported, not laundered)

| gate | status | precise prerequisite |
| --- | --- | --- |
| `bun run verify:repository-hygiene` | **NOT RUN** | `bun` is not on PATH in this execution environment; the script resolves a `.ts` module that Node cannot resolve extensionless (`ERR_MODULE_NOT_FOUND`). Requires the bun runtime. |
| canonical extension typecheck (`tsc --noEmit` on `apps/vscode`) | **NOT RUN** | no `typecheck` script in `apps/vscode/package.json`; the canonical driver is `bun --parallel -F '*' typecheck`. Requires the bun runtime. |

Both are **host-required executable-verification obligations** and remain the
operator's to satisfy. No gate result is claimed here. A refusal or an
unavailable tool is NOT reported as a passing gate.

## 3. What IS established

- Dafny 4.11.0 verify: 1 verified / 0 errors; audit: 0 findings (raw captured).
- Compiled oracle (`dafny run --target:py`) emitted 28 rows.
- Strict per-key-schema comparator baseline: 17/17 DIRECT cases, 17/17 measured
  fields, `BASELINE_MATCH True`, 22/22 negative controls rejected.
- Semantic mutant campaign: 19/19 KILLED, baseline digest restored.

## 4. Scoped diff vs ENTRY (production delta)

Added (ACT-owned qualification only):
- `tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy`
- `tools/formal-verification/verification/aa0530c2c2c1.comparator.py`
- `apps/vscode/src/sdk/aa0530c2c2c1.direct-authority-observed-rows.test.ts`
- `.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C2-C1-.../` (w0–w3 + SHA256SUMS)

Unchanged: every production file (incl. `apps/vscode/src/sdk/sandbox-policy.ts`,
guidance text, namespace predicates, profile policy, parked publisher),
public APIs, runtime routes, state machines, and all historical C2-C2 model /
harness / comparator / mutants / evidence bytes.
