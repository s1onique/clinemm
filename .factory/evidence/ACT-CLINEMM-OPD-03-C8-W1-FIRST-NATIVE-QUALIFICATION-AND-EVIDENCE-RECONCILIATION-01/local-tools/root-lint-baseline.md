# OPD-03-C8 — R3 local toolchain repair and frozen root-lint baseline (LOCAL-TOOLS)

Qualification-only. No production, TWL, config, lock, gate or package change.

## R3 — narrow local toolchain repair (RED → GREEN)

Environment: `HOME=/Volumes/UserData/Users/chistyakov`; pinned executable
`$HOME/.bun/bin/bun` (v1.4.4, sha256
`0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc`).
`$HOME/.bun/bin/bunx` is a local shim whose body is
`exec "$(dirname "$0")/bun" x "$@"`.

### RED (reproduced, not inferred)

```
cd <repo root>
./node_modules/.bin/bunx --version
```

exit **127**, stderr:

```
./node_modules/.bin/bunx: line 4: .../clinemm-review/node_modules/.bin/bun: No such file or directory
```

The repository `node_modules/.bin/bunx` symlinks to the absolute shim, which
resolves its sibling `bun` relative to *itself*; that sibling did not exist.
This is a **resolution failure**, not a lint failure.

### GREEN probes (before repair)

```
"$HOME/.bun/bin/bunx" --version                          -> 1.4.4
"$HOME/.bun/bin/bun" x --no-install --bun @biomejs/biome --version -> Version: 2.4.5
```

`--no-install` was confirmed against the installed pinned Biome; no network, no
install, no dependency change.

### Preconditions verified before writing

| Check | Result |
| --- | --- |
| `git check-ignore -q node_modules/.bin/bun` | IGNORED_YES |
| `test ! -e node_modules/.bin/bun` | ABSENT |
| `test ! -L node_modules/.bin/bun` | not a dangling link |
| `test -x "$HOME/.bun/bin/bun"` | PINNED_EXECUTABLE_OK |

### Authorized repair (one non-overwriting command, no `-f`, no `rm`)

```
ln -s /Volumes/UserData/Users/chistyakov/.bun/bin/bun node_modules/.bin/bun
```

### GREEN after repair (canonical local path)

```
./node_modules/.bin/bunx --version   -> 1.4.4   (exit 0)
```

Post-repair `git status --porcelain=v1` is **EMPTY** — the link is an ignored
local artifact, so there is **no tracked delta**. `apps/vscode/node_modules/.bin/bun`
was already correct and was not touched. The shared `~/.bun/bin/bunx`, the
pinned install, `package.json`, `bun.lock`, permissions and PATH were not
modified.

## Root-lint baseline (canonical, untruncated)

Canonical script (from `package.json`):

```
"lint": "bun biome lint sdk/ apps/cli/ apps/cline-hub/ apps/examples/"
```

Executed as `"$HOME/.bun/bin/bun" run lint` from the repository root on the
clean tree (HEAD `72bad909f00205756683d2c2f406211237fdedb1`). Raw outcome:

```
Checked 3183 files in 4s. No fixes applied.
Found 5 errors.
Found 203 warnings.
Found 1131 infos.
script "biome" exited with code 1
script "lint" exited with code 1
```

**RAW EXIT = 1.** This is a **BASELINE_LINT_CONSERVED** candidate shape under
operator ruling R4 — it is **NOT** a root-lint PASS and the repository is not
lint-clean.

### Structured, untruncated error baseline

```
"$HOME/.bun/bin/bun" x --no-install --bun @biomejs/biome lint \
  sdk/ apps/cli/ apps/cline-hub/ apps/examples/ \
  --diagnostic-level=error --reporter=json --max-diagnostics=none
```

exit **1**; complete JSON retained beside this file as
`root-lint-errors.json`. Summary: `errors: 5`, `warnings: 0`, `infos: 0`,
`unchanged: 3183`, **`diagnosticsNotPrinted: 0`** (untruncated).

### Frozen error identities (verified equal to the R4-authorized set)

| # | Path | Rule | Location | Committed file SHA-256 (verified) |
| --- | --- | --- | --- | --- |
| 1 | `sdk/packages/agents/src/agent-runtime.scaffold-ablation01.test.ts` | `lint/style/noRestrictedImports` | 40:8 | `ebc02fd140e943e5166b5169540748d18c84771439acbfe13cec5916844360bd` |
| 2 | `sdk/packages/agents/src/agent-runtime.w-trace-built-artifact.test.ts` | `lint/suspicious/noControlCharactersInRegex` | 158:38 | `01ccf82cf7e15c9474b3322644b7bd9be0f16bff7f3d26d7f3c42205e3417d09` |
| 3 | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts` | `lint/suspicious/noImplicitAnyLet` | 506:9 | `d3c6d5100e597dd0f5925097a0ee3b4078ad4f8df2d7cef2cb69b7090d949806` |
| 4 | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts` | `lint/suspicious/noImplicitAnyLet` | 617:10 | `d3c6d5100e597dd0f5925097a0ee3b4078ad4f8df2d7cef2cb69b7090d949806` |
| 5 | `sdk/packages/policy-host/scripts/run-isolation-witnesses.ts` | `lint/suspicious/useIterableCallbackReturn` | 147:39 | `24ec609c1db258ad5eddcbad33b73c45b742f2cc11793c4add3d077b261cc280` |

All four committed file digests were recomputed with `shasum -a 256` and match
the operator-authorized values exactly. The five identities match
`OPD03_C8_AUTHORIZED_ROOT_LINT_ERRORS` in
`tools/formal-verification/verification/opd03c8.composed.roster.ts`.

## Honest limitations

- The 203 warnings and 1131 infos were observed in the canonical run but are
  **not** part of the frozen per-identity error baseline recorded here; R4
  additionally requires non-error diagnostics to be conserved separately, which
  is not yet captured as a normalized set.
- This baseline is a **capture**, not an accepted conservation comparison: no
  candidate run has yet been compared against it, and no independent acceptor
  has adjudicated `BASELINE_LINT_CONSERVED`.
- Denominator unchanged (`unchanged: 3183`), but the candidate lint closure has
  not yet been proven identical to this entry-equivalent closure.
