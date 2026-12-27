# AA-05-34-C8 — W3 gates, tests and lint receipts

ACT: `ACT-CLINEMM-AA-05-34-C8-E08-ORACLE-HARNESS-AND-EXACT-SUBJECT-QUALIFICATION-01`
QUALIFICATION-ONLY. `PRODUCTION_DELTA=NONE`, `CORPUS_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`.
Evidence class: SYNTHETIC_REAL (actual production seams, simulated terminal outcome). NOT LIVE.

## Qualifying subject

| Fact | Value |
| --- | --- |
| ENTRY HEAD | `78f461992e039a68bc02e62a4b45a96db19e027c` / tree `4b19dcf3dbc0c0a816672fb2372489594eb51919` |
| QUALIFYING_HEAD | `21d4e0497de87839e22951f365698cc67adc4543` / tree `1d10d59242c4078fceae2c9abcc276a4c016d13e` |
| Branch | `main` |
| Status at qualification | clean except the C8 evidence root (this directory) |

The QUALIFYING_HEAD commit contains exactly three paths:

- `tools/formal-verification/verification/aa0534c8.correspondence-harness.dfy` (new, `HARNESS_DELTA=E08_ONLY`)
- `apps/vscode/src/sdk/aa0534c8.e08-native-receiving-exit.discriminator.test.ts` (new, test-only E08 witness)
- `apps/vscode/src/sdk/aa0534c5.runtime-panel-capture.test.ts` (E08 fixture exit made explicit: `createInertTerminalManager(1)`)

## 1. Focused required suites — GREEN (fresh, on QUALIFYING_HEAD)

Command (cwd repo root, incumbent runner/config, no capture env set):

```
~/.bun/bin/bun apps/vscode/node_modules/vitest/vitest.mjs run \
  --config apps/vscode/vitest.config.ts --root apps/vscode \
  src/sdk/aa0534c8.e08-native-receiving-exit.discriminator.test.ts \
  src/sdk/aa0534c7.w1a-observer-discriminator.test.ts \
  src/sdk/aa0534c5.runtime-panel-capture.test.ts \
  src/sdk/aa0534c3.effective-context-projection.witness.test.ts \
  src/sdk/aa0534c4.paired-effectiveness-panel.test.ts \
  src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts \
  src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts
```

Job `cmd_my6i26u3ulo721zi` — exit 0. **Test Files 7 passed (7); Tests 38 passed (38)**; 0 failures, 0 skipped.

| Selected path | Tests | Result |
| --- | --- | --- |
| `aa0534c8.e08-native-receiving-exit.discriminator.test.ts` | 2 | pass (EXIT_1 UNKNOWN/EFFECTIVE_CONTEXT_UNESTABLISHED + EXIT_0 ABSENT/ABSENT) |
| `aa0534c7.w1a-observer-discriminator.test.ts` | 4 | pass (authorized 1/1; forged 0/0; passive 0/0; proposed 0/0) |
| `aa0534c5.runtime-panel-capture.test.ts` | 1 | pass (47-key D/N/E capture, no capture env → writes nothing) |
| `aa0534c3.effective-context-projection.witness.test.ts` | 10 | pass (incl. E08 native consumer stays UNKNOWN) |
| `aa0534c4.paired-effectiveness-panel.test.ts` | 4 | pass (F01, F02, F03, F07 native receiving regression) |
| `aa0534c1.dafny-toolchain-readiness.witness.test.ts` | 16 | pass |
| `aa0534c2.early-readiness-delivery.witness.test.ts` | 1 | pass |

## 2. Scoped lint/format — zero ACT-owned findings

Command (cwd `apps/vscode`, apps/vscode `biome.jsonc`, ACT-owned changed test paths only):

```
<repo>/node_modules/.bun/@biomejs+cli-darwin-arm64@2.4.5/node_modules/@biomejs/cli-darwin-arm64/biome check \
  --semicolons=as-needed \
  src/sdk/aa0534c8.e08-native-receiving-exit.discriminator.test.ts \
  src/sdk/aa0534c5.runtime-panel-capture.test.ts
```

Job `cmd_my6i237ib9ta3xh4` — `Checked 2 files in 83ms. No fixes applied.`, exit 0.

The one ACT-owned formatting finding found earlier (the new test file's import block and
`writeFileSync` call) was repaired with a scoped `biome check --write` on that single
ACT-owned file before the qualifying commit; the pre-commit hook (`biome check --write
--staged`) re-applied no further change. No broad formatting was performed. The `.dfy`
harness is not a biome lint target; its diff vs the frozen C5 harness is header + E08 only.

## 3. repository-hygiene — host-verified executable gate, PASS

Command (cwd repo root):

```
~/.bun/bin/bun factory/scripts/check-repository-hygiene.ts
```

Job `cmd_my6hzwgipaa71oy3` — exit 0:

```
repository-root hygiene gate PASS: 29441 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29440, tree entries=33927)
```

## 4. extension-typecheck — host-verified executable gate, PASS

Command (cwd `apps/vscode`, the exact `bunx tsc --noEmit` step of `check-types`):

```
PATH=~/.bun/bin:$PATH bunx tsc --noEmit
```

Job `cmd_my6i2zol24qw51m0` — exit 0, no diagnostics on stdout or stderr.
(An earlier equivalent run via `~/.bun/bin/bun node_modules/typescript/lib/tsc.js --noEmit`,
job `cmd_my6i01ook1qqh7kf`, also exited 0 with empty output.)

## 5. Notes and limitations

- The gate wrappers are invoked directly with the admitted bun route; no gate, skip or
  configuration was changed.
- The Dafny verify child emitted a wrapper `CONTAINMENT_UNAVAILABLE` diagnostic; that is
  recorded as a separate wrapper observation in the W2 receipts and is NOT claimed as
  established containment.
- No VSIX, no packaging, no installation, no GUI, no live/dogfood run, no push.
